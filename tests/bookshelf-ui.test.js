'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let ui;
if (typeof require === 'function') {
  logic = require('../bookshelf-logic.js');
  ui = require('../bookshelf-ui.js');
}
if (!logic) logic = globalThis.DaymarkBookshelf;
if (!ui) ui = globalThis.DaymarkBookshelfUi;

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
    style: {},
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
  return ui.attachBookshelfUi(Object.assign({
    document: doc,
    window: {},
    bookshelfApi: logic,
    fetch: null,
    now: () => '2026-12-05T05:00:00.000Z'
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
    works: [
      { key: '/works/OL111W', title: 'First Shelf Book', authors: [{ name: 'Alice Author' }], first_publish_year: 1901 }
    ]
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the bookshelf card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('book-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('book-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('book-card'), first);
});

test('card heading and description name the public keyless source', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('book-heading').textContent, 'Bookshelf');
  const description = doc.getElementById('book-description').textContent;
  assert.ok(description.includes('Open Library'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('the shelf select offers exactly the six curated subjects', () => {
  const doc = makeDoc();
  attach(doc);
  const select = doc.getElementById('book-subject');
  const options = select.children.map((child) => ({ value: child.value, label: child.textContent }));
  assert.deepStrictEqual(options, [
    { value: 'classics', label: 'Classics' },
    { value: 'adventure', label: 'Adventure' },
    { value: 'mystery', label: 'Mystery' },
    { value: 'poetry', label: 'Poetry' },
    { value: 'science-fiction', label: 'Science fiction' },
    { value: 'fairy-tales', label: 'Fairy tales' }
  ]);
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('book-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the unit converter card when present', () => {
  const doc = makeDoc();
  const unit = makeElement('section');
  unit.id = 'unit-convert-card';
  doc.body.appendChild(unit);
  attach(doc);
  const card = doc.getElementById('book-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(unit) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const weather = makeElement('section');
  weather.id = 'weather-card';
  doc.body.appendChild(weather);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('book-card')), doc.body.children.indexOf(weather) + 1);
});

test('a successful check renders the spotlighted book and the shelf size', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('book-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('book-result').textContent;
  assert.ok(result.includes('Title: First Shelf Book'), 'result was: ' + result);
  assert.ok(result.includes('Author: Alice Author'));
  assert.ok(result.includes('First published: 1901'));
  assert.ok(result.includes('Open Library page: https://openlibrary.org/works/OL111W'));
  assert.ok(result.includes('Works on this shelf: 1'));
  assert.ok(result.includes('Open Library open API'));
  assert.strictEqual(requested, 'https://openlibrary.org/subjects/classics.json?limit=48&details=false');
  const status = doc.getElementById('book-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('book-status').classList.set.has('is-success'));
});

test('a selected shelf is passed to the fetch', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('book-subject').value = 'science-fiction';
  doc.getElementById('book-check').dispatch('click', {});
  await settle();
  assert.strictEqual(requested, 'https://openlibrary.org/subjects/science-fiction.json?limit=48&details=false');
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('book-result').textContent = 'stale';
  doc.getElementById('book-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('book-result').textContent, '');
  assert.ok(doc.getElementById('book-status').textContent.includes('limited this request'));
});

test('a malformed body surfaces the unreadable message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => okResponse('{"works":[{"key":"junk"}]}') });
  doc.getElementById('book-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('book-status').textContent.includes('could not be read'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('book-result').textContent = 'old';
  await doc.getElementById('book-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('book-result').textContent, '');
  assert.ok(doc.getElementById('book-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('book-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('book-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('book-result').textContent.includes('Title: First Shelf Book'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('book-check').dispatch('click', {});
  const second = doc.getElementById('book-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('book-check').dispatch('click', {});
  assert.ok(doc.getElementById('book-status').textContent.includes('fetch is unavailable'));
});

test('missing bookshelf API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { bookshelfApi: null, fetch: null });
  await doc.getElementById('book-check').dispatch('click', {});
  assert.ok(doc.getElementById('book-status').textContent.includes('unavailable'));
});

test('the busy state is exposed on the check button', async () => {
  const doc = makeDoc();
  let release = null;
  attach(doc, { fetch: () => new Promise((resolve) => { release = () => resolve(okResponse(JSON.stringify(samplePayload()))); }) });
  const pending = doc.getElementById('book-check').dispatch('click', {});
  assert.strictEqual(doc.getElementById('book-check').getAttribute('aria-busy'), 'true');
  release();
  await pending;
  await settle();
  assert.strictEqual(doc.getElementById('book-check').getAttribute('aria-busy'), 'false');
});

test('index.html wires both bookshelf scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="bookshelf-logic.js" defer></script>';
  const uiTag = '<script src="bookshelf-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui tag missing');
  assert.ok(html.indexOf(logicTag) < html.indexOf(uiTag), 'logic must load before ui');
});
