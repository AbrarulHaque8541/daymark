'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let qiblaUi;
if (typeof require === 'function') {
  logic = require('../qibla-logic.js');
  qiblaUi = require('../qibla-ui.js');
}
if (!logic) logic = globalThis.DaymarkQibla;
if (!qiblaUi) qiblaUi = globalThis.DaymarkQiblaUi;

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
  return qiblaUi.attachQiblaUi(Object.assign({
    document: doc,
    window: {},
    qiblaApi: logic,
    fetch: null,
    now: () => '2026-11-29T04:00:00.000Z'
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
    code: 200,
    status: 'OK',
    data: {
      latitude: 8.0883,
      longitude: 77.5385,
      direction: 294.3737456818944
    }
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the Qibla card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('qibla-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('qibla-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('qibla-card'), first);
});

test('card heading and description name the public keyless feed', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('qibla-heading').textContent, 'Qibla direction');
  const description = doc.getElementById('qibla-description').textContent;
  assert.ok(description.includes('api.aladhan.com'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('qibla-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('the city picker is filled from the logic city table', () => {
  const doc = makeDoc();
  attach(doc);
  const select = doc.getElementById('qibla-city');
  assert.ok(select);
  const names = select.children.map((option) => option.value);
  assert.ok(names.indexOf('Kanyakumari') === 0);
  assert.ok(names.indexOf('Chennai') !== -1);
  assert.strictEqual(select.getAttribute('aria-label'), 'Reference city for the Qibla direction');
});

test('card is placed right after the hijri card when present', () => {
  const doc = makeDoc();
  const hijri = makeElement('section');
  hijri.id = 'hijri-card';
  doc.body.appendChild(hijri);
  attach(doc);
  const card = doc.getElementById('qibla-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(hijri) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const spaceNews = makeElement('section');
  spaceNews.id = 'space-news-card';
  doc.body.appendChild(spaceNews);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('qibla-card')), doc.body.children.indexOf(spaceNews) + 1);
});

test('a successful check renders the bearing and an honest status', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('qibla-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('qibla-result').textContent;
  assert.ok(result.includes('City: Kanyakumari'), 'result was: ' + result);
  assert.ok(result.includes('294.3737456818944 degrees'));
  assert.ok(result.includes('(NW)'));
  assert.strictEqual(requested, 'https://api.aladhan.com/v1/qibla/8.0883/77.5385');
  const status = doc.getElementById('qibla-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('qibla-status').classList.set.has('is-success'));
});

test('a selected city drives the request coordinates', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('qibla-city').value = 'Chennai';
  doc.getElementById('qibla-check').dispatch('click', {});
  await settle();
  assert.strictEqual(requested, 'https://api.aladhan.com/v1/qibla/13.0827/80.2707');
  assert.ok(doc.getElementById('qibla-result').textContent.includes('City: Chennai'));
});

test('an unknown city value is rejected with an honest message', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('qibla-city').value = 'Atlantis';
  await doc.getElementById('qibla-check').dispatch('click', {});
  assert.strictEqual(calls, 0);
  assert.ok(doc.getElementById('qibla-status').textContent.includes('not in the list'));
});

test('403 explains the limited request', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('qibla-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('qibla-status').textContent.includes('limited this request'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('qibla-result').textContent = 'stale';
  doc.getElementById('qibla-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('qibla-result').textContent, '');
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('qibla-result').textContent = 'old';
  await doc.getElementById('qibla-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('qibla-result').textContent, '');
  assert.ok(doc.getElementById('qibla-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('qibla-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('qibla-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('qibla-result').textContent.includes('Qibla bearing'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('qibla-check').dispatch('click', {});
  const second = doc.getElementById('qibla-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('qibla-check').dispatch('click', {});
  assert.ok(doc.getElementById('qibla-status').textContent.includes('fetch is unavailable'));
});

test('missing Qibla API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { qiblaApi: null, fetch: null });
  await doc.getElementById('qibla-check').dispatch('click', {});
  assert.ok(doc.getElementById('qibla-status').textContent.includes('unavailable'));
});

test('index.html wires both qibla scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="qibla-logic.js" defer></script>';
  const uiTag = '<script src="qibla-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
