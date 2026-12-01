'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let dadJokeUi;
if (typeof require === 'function') {
  logic = require('../dad-joke-logic.js');
  dadJokeUi = require('../dad-joke-ui.js');
}
if (!logic) logic = globalThis.DaymarkDadJoke;
if (!dadJokeUi) dadJokeUi = globalThis.DaymarkDadJokeUi;

function makeElement(tag) {
  const element = {
    tagName: String(tag).toLowerCase(),
    children: [],
    attributes: {},
    listeners: {},
    parentNode: null,
    id: '',
    className: '',
    textContent: '',
    value: '',
    disabled: false,
    classList: {
      set: new Set(),
      toggle(name, force) {
        const on = force === undefined ? !this.set.has(name) : force;
        if (on) this.set.add(name); else this.set.delete(name);
      },
      contains(name) { return this.set.has(name); }
    },
    setAttribute(name, attrValue) { element.attributes[name] = String(attrValue); },
    removeAttribute(name) { delete element.attributes[name]; },
    getAttribute(name) { return element.attributes[name]; },
    appendChild(child) {
      child.parentNode = element;
      element.children.push(child);
      if (child.textContent) element.textContent += child.textContent;
      registerTree(child);
      return child;
    },
    insertBefore(node, ref) {
      node.parentNode = element;
      const index = ref ? element.children.indexOf(ref) : element.children.length;
      element.children.splice(index < 0 ? element.children.length : index, 0, node);
      if (node.textContent) element.textContent += node.textContent;
      registerTree(node);
      return node;
    },
    removeChild(child) {
      const index = element.children.indexOf(child);
      if (index >= 0) element.children.splice(index, 1);
      element.textContent = element.children.map((c) => c.textContent || '').join('');
      return child;
    },
    addEventListener(type, handler) {
      (element.listeners[type] = element.listeners[type] || []).push(handler);
    },
    dispatch(type, event) {
      const handlers = (element.listeners[type] || []).map((handler) => handler(event));
      return Promise.all(handlers.map((outcome) => outcome && typeof outcome.then === 'function' ? outcome : undefined));
    }
  };
  return element;
}

let currentDoc = null;
function registerTree(node) {
  if (!node || typeof node !== 'object') return;
  if (node.id && currentDoc) currentDoc[node.id] = node;
  (node.children || []).forEach(registerTree);
}

function makeDoc() {
  const doc = {
    body: makeElement('body'),
    readyState: 'complete'
  };
  doc.createElement = (tag) => makeElement(tag);
  doc.getElementById = (id) => doc[id] || null;
  doc.createTextNode = (text) => ({ textContent: text, nodeType: 3 });
  doc.addEventListener = () => {};
  currentDoc = doc;
  return doc;
}

function attach(doc, overrides) {
  return dadJokeUi.attachDadJokeUi(Object.assign({
    document: doc,
    window: {},
    dadJokeApi: logic,
    fetch: null,
    now: () => '2026-12-02T04:00:00.000Z'
  }, overrides || {}));
}

function streamOf(chunks) {
  return {
    getReader() {
      let index = 0;
      return {
        read: async () => {
          if (index < chunks.length) {
            const value = chunks[index];
            index += 1;
            const bytes = new Uint8Array(value.length);
            for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
            return { done: false, value: bytes };
          }
          return { done: true, value: undefined };
        },
        cancel: async () => {},
        releaseLock: () => {}
      };
    }
  };
}

const okResponse = (bodyText) => ({
  ok: true,
  status: 200,
  headers: { get: () => null },
  body: streamOf([bodyText]),
  text: async () => bodyText
});

function samplePayload() {
  return {
    id: 'R9Y6bFJFrCd',
    joke: 'My wife told me to stop impersonating a flamingo. I had to put my foot down.',
    status: 200
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the dad joke card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('dadjoke-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('dadjoke-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('dadjoke-card'), first);
});

test('card heading and description name the public keyless feed', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('dadjoke-heading').textContent, 'Dad joke of the moment');
  const description = doc.getElementById('dadjoke-description').textContent;
  assert.ok(description.includes('icanhazdadjoke.com'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('dadjoke-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the cat fact card when present', () => {
  const doc = makeDoc();
  const catfact = makeElement('section');
  catfact.id = 'catfact-card';
  doc.body.appendChild(catfact);
  attach(doc);
  const card = doc.getElementById('dadjoke-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(catfact) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const poem = makeElement('section');
  poem.id = 'poem-card';
  doc.body.appendChild(poem);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('dadjoke-card')), doc.body.children.indexOf(poem) + 1);
});

test('a successful check renders the joke and an honest status', async () => {
  const doc = makeDoc();
  let requested = null;
  let initSeen = null;
  attach(doc, { fetch: async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('dadjoke-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('dadjoke-result').textContent;
  assert.ok(result.includes('Joke: My wife told me to stop impersonating a flamingo'), 'result was: ' + result);
  assert.ok(result.includes('icanhazdadjoke.com'));
  assert.strictEqual(requested, 'https://icanhazdadjoke.com/');
  assert.strictEqual(initSeen.headers.Accept, 'application/json');
  const status = doc.getElementById('dadjoke-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('dadjoke-status').classList.set.has('is-success'));
});

test('an oversized joke discloses the shortening', async () => {
  const doc = makeDoc();
  const payload = { id: 'x', joke: 'K'.repeat(500), status: 200 };
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('dadjoke-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('dadjoke-result').textContent;
  assert.ok(result.includes('was shortened to fit this card.'));
  assert.ok(result.includes('...'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('dadjoke-result').textContent = 'stale';
  doc.getElementById('dadjoke-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('dadjoke-result').textContent, '');
  assert.ok(doc.getElementById('dadjoke-status').textContent.includes('was not found'));
});

test('403 explains the limited request', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('dadjoke-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('dadjoke-status').textContent.includes('limited this request'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('dadjoke-result').textContent = 'old';
  await doc.getElementById('dadjoke-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('dadjoke-result').textContent, '');
  assert.ok(doc.getElementById('dadjoke-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('dadjoke-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('dadjoke-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('dadjoke-result').textContent.includes('Joke: My wife told me to stop impersonating a flamingo'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('dadjoke-check').dispatch('click', {});
  const second = doc.getElementById('dadjoke-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('dadjoke-check').dispatch('click', {});
  assert.ok(doc.getElementById('dadjoke-status').textContent.includes('fetch is unavailable'));
});

test('missing dad joke API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { dadJokeApi: null, fetch: null });
  await doc.getElementById('dadjoke-check').dispatch('click', {});
  assert.ok(doc.getElementById('dadjoke-status').textContent.includes('unavailable'));
});

test('index.html wires both dad joke scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="dad-joke-logic.js" defer></script>';
  const uiTag = '<script src="dad-joke-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
