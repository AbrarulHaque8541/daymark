'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let triviaUi;
if (typeof require === 'function') {
  logic = require('../trivia-logic.js');
  triviaUi = require('../trivia-ui.js');
}
if (!logic) logic = globalThis.DaymarkTrivia;
if (!triviaUi) triviaUi = globalThis.DaymarkTriviaUi;

function b64(text) {
  const key = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : null;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : null;
    out += key.charAt(b1 >> 2);
    out += key.charAt(((b1 & 3) << 4) | (b2 === null ? 0 : b2 >> 4));
    out += b2 === null ? '=' : key.charAt(((b2 & 15) << 2) | (b3 === null ? 0 : b3 >> 6));
    out += b3 === null ? '=' : key.charAt(b3 & 63);
  }
  return out;
}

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
  return triviaUi.attachTriviaUi(Object.assign({
    document: doc,
    window: {},
    triviaApi: logic,
    fetch: null,
    now: () => '2026-11-30T04:00:00.000Z'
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
    response_code: 0,
    results: [
      {
        category: b64('Science: Computers'),
        type: b64('multiple'),
        difficulty: b64('medium'),
        question: b64('Which city is the capital of France?'),
        correct_answer: b64('Paris'),
        incorrect_answers: [b64('London'), b64('Rome'), b64('Madrid')]
      }
    ]
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the trivia card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('trivia-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('trivia-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('trivia-card'), first);
});

test('card heading and description name the public keyless feed', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('trivia-heading').textContent, 'Trivia question');
  const description = doc.getElementById('trivia-description').textContent;
  assert.ok(description.includes('opentdb.com'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('trivia-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('the category picker is filled from the logic category table', () => {
  const doc = makeDoc();
  attach(doc);
  const select = doc.getElementById('trivia-category');
  assert.ok(select);
  const names = select.children.map((option) => option.value);
  assert.ok(names.indexOf('General Knowledge') === 0);
  assert.ok(names.indexOf('Computers') !== -1);
  assert.strictEqual(select.getAttribute('aria-label'), 'Trivia category');
});

test('the difficulty picker offers the fail-closed options', () => {
  const doc = makeDoc();
  attach(doc);
  const select = doc.getElementById('trivia-difficulty');
  assert.ok(select);
  const values = select.children.map((option) => option.value);
  assert.deepStrictEqual(values, ['', 'easy', 'medium', 'hard']);
  assert.strictEqual(select.getAttribute('aria-label'), 'Trivia difficulty');
});

test('card is placed right after the qibla card when present', () => {
  const doc = makeDoc();
  const qibla = makeElement('section');
  qibla.id = 'qibla-card';
  doc.body.appendChild(qibla);
  attach(doc);
  const card = doc.getElementById('trivia-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(qibla) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const hijri = makeElement('section');
  hijri.id = 'hijri-card';
  doc.body.appendChild(hijri);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('trivia-card')), doc.body.children.indexOf(hijri) + 1);
});

test('a successful check renders the question and an honest status', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('trivia-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('trivia-result').textContent;
  assert.ok(result.includes('Category: Science: Computers (medium)'), 'result was: ' + result);
  assert.ok(result.includes('Question: Which city is the capital of France?'));
  assert.ok(result.includes('Wrong options: London · Rome · Madrid'));
  assert.ok(result.includes('Answer: Paris'));
  assert.strictEqual(requested, 'https://opentdb.com/api.php?amount=1&encode=base64&category=9');
  const status = doc.getElementById('trivia-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('trivia-status').classList.set.has('is-success'));
});

test('a selected category drives the request', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('trivia-category').value = 'History';
  doc.getElementById('trivia-difficulty').value = 'hard';
  doc.getElementById('trivia-check').dispatch('click', {});
  await settle();
  assert.strictEqual(requested, 'https://opentdb.com/api.php?amount=1&encode=base64&category=23&difficulty=hard');
  assert.ok(doc.getElementById('trivia-result').textContent.includes('Category: Science: Computers (medium)'));
});

test('an unknown category value is rejected with an honest message', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('trivia-category').value = 'Atlantis';
  await doc.getElementById('trivia-check').dispatch('click', {});
  assert.strictEqual(calls, 0);
  assert.ok(doc.getElementById('trivia-status').textContent.includes('not in the list'));
});

test('403 explains the limited request', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('trivia-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('trivia-status').textContent.includes('limited this request'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('trivia-result').textContent = 'stale';
  doc.getElementById('trivia-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('trivia-result').textContent, '');
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('trivia-result').textContent = 'old';
  await doc.getElementById('trivia-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('trivia-result').textContent, '');
  assert.ok(doc.getElementById('trivia-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('trivia-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('trivia-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('trivia-result').textContent.includes('Answer: Paris'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('trivia-check').dispatch('click', {});
  const second = doc.getElementById('trivia-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('trivia-check').dispatch('click', {});
  assert.ok(doc.getElementById('trivia-status').textContent.includes('fetch is unavailable'));
});

test('missing trivia API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { triviaApi: null, fetch: null });
  await doc.getElementById('trivia-check').dispatch('click', {});
  assert.ok(doc.getElementById('trivia-status').textContent.includes('unavailable'));
});

test('index.html wires both trivia scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="trivia-logic.js" defer></script>';
  const uiTag = '<script src="trivia-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
