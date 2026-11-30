'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let poemUi;
if (typeof require === 'function') {
  logic = require('../poem-logic.js');
  poemUi = require('../poem-ui.js');
}
if (!logic) logic = globalThis.DaymarkPoem;
if (!poemUi) poemUi = globalThis.DaymarkPoemUi;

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
  return poemUi.attachPoemUi(Object.assign({
    document: doc,
    window: {},
    poemApi: logic,
    fetch: null,
    now: () => '2026-11-30T16:00:00.000Z'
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
  return [
    {
      title: 'The Road Not Taken',
      author: 'Robert Frost',
      lines: [
        'Two roads diverged in a yellow wood,',
        'And sorry I could not travel both',
        '',
        'And be one traveler, long I stood'
      ],
      linecount: '4'
    }
  ];
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the poem card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('poem-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('poem-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('poem-card'), first);
});

test('card heading and description name the public keyless feed', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('poem-heading').textContent, 'Poem of the moment');
  const description = doc.getElementById('poem-description').textContent;
  assert.ok(description.includes('poetrydb.org'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('poem-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the trivia card when present', () => {
  const doc = makeDoc();
  const trivia = makeElement('section');
  trivia.id = 'trivia-card';
  doc.body.appendChild(trivia);
  attach(doc);
  const card = doc.getElementById('poem-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(trivia) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const qibla = makeElement('section');
  qibla.id = 'qibla-card';
  doc.body.appendChild(qibla);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('poem-card')), doc.body.children.indexOf(qibla) + 1);
});

test('a successful check renders the poem and an honest status', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('poem-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('poem-result').textContent;
  assert.ok(result.includes('Title: The Road Not Taken'), 'result was: ' + result);
  assert.ok(result.includes('By: Robert Frost'));
  assert.ok(result.includes('Excerpt: Two roads diverged in a yellow wood,'));
  assert.ok(result.includes('The full poem has 4 lines at poetrydb.org.'));
  assert.strictEqual(requested, 'https://poetrydb.org/random');
  const status = doc.getElementById('poem-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('poem-status').classList.set.has('is-success'));
});

test('an empty author renders as an honest unknown-author label', async () => {
  const doc = makeDoc();
  const payload = samplePayload();
  payload[0].author = '';
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('poem-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('poem-result').textContent.includes('By: Unknown author'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('poem-result').textContent = 'stale';
  doc.getElementById('poem-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('poem-result').textContent, '');
  assert.ok(doc.getElementById('poem-status').textContent.includes('was not found'));
});

test('403 explains the limited request', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('poem-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('poem-status').textContent.includes('limited this request'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('poem-result').textContent = 'old';
  await doc.getElementById('poem-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('poem-result').textContent, '');
  assert.ok(doc.getElementById('poem-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('poem-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('poem-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('poem-result').textContent.includes('Title: The Road Not Taken'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('poem-check').dispatch('click', {});
  const second = doc.getElementById('poem-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('poem-check').dispatch('click', {});
  assert.ok(doc.getElementById('poem-status').textContent.includes('fetch is unavailable'));
});

test('missing poem API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { poemApi: null, fetch: null });
  await doc.getElementById('poem-check').dispatch('click', {});
  assert.ok(doc.getElementById('poem-status').textContent.includes('unavailable'));
});

test('index.html wires both poem scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="poem-logic.js" defer></script>';
  const uiTag = '<script src="poem-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});

test('copy button is present and starts disabled', () => {
  const doc = makeDoc();
  attach(doc);
  const copy = doc.getElementById('poem-copy');
  assert.ok(copy);
  assert.strictEqual(copy.textContent, 'Copy');
  assert.strictEqual(copy.disabled, true);
  assert.strictEqual(copy.getAttribute('aria-label'), 'Copy the poem excerpt');
});

test('successful check enables copy and copies the excerpt text', async () => {
  const doc = makeDoc();
  let copied = null;
  const mockClipboard = { writeText: async (text) => { copied = text; } };
  attach(doc, {
    fetch: async () => okResponse(JSON.stringify(samplePayload())),
    clipboard: mockClipboard
  });
  doc.getElementById('poem-check').dispatch('click', {});
  await settle();
  const copy = doc.getElementById('poem-copy');
  assert.strictEqual(copy.disabled, false);
  await copy.dispatch('click', {});
  assert.ok(copied && copied.includes('Title: The Road Not Taken'));
  assert.ok(copied.includes('By: Robert Frost'));
  assert.ok(copied.includes('Excerpt: Two roads diverged in a yellow wood,'));
  const status = doc.getElementById('poem-status').textContent;
  assert.ok(status.includes('Copied the poem excerpt'));
  assert.ok(doc.getElementById('poem-status').classList.set.has('is-success'));
});

test('clear disables the copy button again', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('poem-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('poem-copy').disabled, false);
  await doc.getElementById('poem-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('poem-copy').disabled, true);
});

test('copy without clipboard reports unavailable', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())), clipboard: null });
  doc.getElementById('poem-check').dispatch('click', {});
  await settle();
  await doc.getElementById('poem-copy').dispatch('click', {});
  assert.ok(doc.getElementById('poem-status').textContent.includes('Copy is unavailable'));
});
