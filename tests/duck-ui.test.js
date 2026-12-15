'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let ui;
let logic;
if (typeof require === 'function') {
  ui = require('../duck-ui.js');
  logic = require('../duck-logic.js');
}
if (!ui) ui = globalThis.DaymarkDuckUi;
if (!logic) logic = globalThis.DaymarkDuck;

function makeDoc(seedIds) {
  const byId = Object.assign({}, seedIds || {});
  const doc = {
    body: { appendChild() {} },
    readyState: 'complete',
    getElementById(id) { return byId[id] || null; },
    createElement(tag) {
      const node = {
        tagName: tag,
        children: [],
        attributes: {},
        className: '',
        _ownText: '',
        get textContent() {
          let aggregated = node._ownText;
          for (const child of node.children) aggregated += child.textContent;
          return aggregated;
        },
        set textContent(value) { node._ownText = String(value); node.children = []; },
        appendChild(child) { node.children.push(child); },
        addEventListener() {},
        setAttribute(name, value) { node.attributes[name] = value; },
        removeAttribute(name) { delete node.attributes[name]; }
      };
      return node;
    },
    addEventListener() {},
    __register(node) { byId[node.id] = node; }
  };
  // Register nodes with ids as they are created so getElementById finds them,
  // mirroring how a real DOM works for these hand-built trees.
  const originalCreate = doc.createElement;
  doc.createElement = function (tag) {
    const node = originalCreate(tag);
    if (node && typeof node !== 'undefined') {
      const originalSet = node.setAttribute;
      node.setAttribute = function (name, value) {
        originalSet(name, value);
        if (name === 'id' && value) byId[value] = node;
      };
      Object.defineProperty(node, 'id', {
        set(value) { node.attributes.id = value; byId[value] = node; },
        get() { return node.attributes && node.attributes.id ? node.attributes.id : undefined; },
        configurable: true
      });
      Object.defineProperty(node, 'firstChild', {
        get() { return node.children.length ? node.children[0] : null; },
        configurable: true
      });
      node.removeChild = function (child) {
        const idx = node.children.indexOf(child);
        if (idx !== -1) node.children.splice(idx, 1);
      };
    }
    return node;
  };
  return doc;
}

function anchorCard(id) {
  const node = {
    id: id,
    parentNode: {
      insertBefore(child, ref) { anchorCard.inserted.push({ child: child, ref: ref }); }
    }
  };
  return node;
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

function sampleImage() {
  return {
    message: 'Powered by random-d.uk',
    url: 'https://random-d.uk/api/320.jpg'
  };
}

test('attachDuckUi requires a document', () => {
  assert.throws(() => ui.attachDuckUi({}), /requires a document/);
});

test('ensureCard builds the full duck card structure', () => {
  const doc = makeDoc();
  const card = ui.ensureCard(doc);
  assert.strictEqual(card.id, 'duck-card');
  assert.strictEqual(card.className, 'briefing-card');
  const ids = card.children.map((c) => c.id);
  assert.ok(ids.indexOf('duck-heading') !== -1, 'heading exists');
  assert.ok(ids.indexOf('duck-description') !== -1, 'description exists');
  assert.ok(ids.indexOf('duck-actions') !== -1, 'actions exist');
  assert.ok(ids.indexOf('duck-status') !== -1, 'status exists');
  assert.ok(ids.indexOf('duck-result') !== -1, 'result exists');
});

test('ensureCard is idempotent: an existing card is returned unchanged', () => {
  const doc = makeDoc();
  const first = ui.ensureCard(doc);
  const second = ui.ensureCard(doc);
  assert.strictEqual(first, second);
});

test('ensureCard injects the card right after the bookshelf card when present', () => {
  const inserted = [];
  const anchor = anchorCard('book-card');
  const doc = makeDoc({ 'book-card': anchor });
  anchor.parentNode.insertBefore = (child, ref) => inserted.push(child.id);
  ui.ensureCard(doc);
  assert.strictEqual(inserted.length, 1);
  assert.strictEqual(inserted[0], 'duck-card');
});

test('ensureCard falls back through the glance-card anchors', () => {
  const inserted = [];
  const anchor = anchorCard('weather-card');
  const doc = makeDoc({ 'weather-card': anchor });
  anchor.parentNode.insertBefore = (child) => inserted.push(child.id);
  ui.ensureCard(doc);
  assert.strictEqual(inserted[0], 'duck-card');
});

test('attachDuckUi wires the check and clear controls', () => {
  const doc = makeDoc();
  const handle = ui.attachDuckUi({ document: doc, fetch: () => Promise.resolve({}) });
  assert.ok(handle && typeof handle.onCheck === 'function');
  assert.ok(typeof handle.onClear === 'function');
  assert.ok(typeof handle.detach === 'function');
});

test('a successful check renders the photo and an honest success status', async () => {
  const calls = [];
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async (url) => { calls.push(url); return { ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText }; };
  const handle = ui.attachDuckUi({ document: doc, fetch: fetchImpl, now: () => '2026-12-05T16:00:00Z', duckApi: logic });
  let caught = null;
  try { await handle.onCheck(); } catch (error) { caught = error && error.message; }
  const status = doc.getElementById('duck-status');
  const result = doc.getElementById('duck-result');
  assert.ok(status.textContent.indexOf('Updated · 2026-12-05 16:00 UTC') !== -1, 'status was: ' + status.textContent + ' caught: ' + caught);
  assert.ok(status.textContent.indexOf('nothing saved on this device') !== -1, 'status was: ' + status.textContent);
  assert.ok(JSON.stringify(result.children).includes('https://random-d.uk/api/320.jpg'), 'image rendered');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0], 'https://random-d.uk/api/random');
});

test('an http photo link renders over https with a disclosed upgrade note', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify({ message: 'Powered by random-d.uk', url: 'http://random-d.uk/api/50.jpg' });
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachDuckUi({ document: doc, fetch: fetchImpl, duckApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('duck-status');
  const result = doc.getElementById('duck-result');
  const flat = JSON.stringify(result.children);
  assert.ok(flat.includes('https://random-d.uk/api/50.jpg'), 'upgraded https link rendered');
  assert.ok(!flat.includes('http://random-d.uk'), 'no plain-http link rendered');
  assert.ok(status.textContent.includes('upgraded from http to https'), 'status was: ' + status.textContent);
});

test('a successful render loads the image lazily without a referrer', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachDuckUi({ document: doc, fetch: fetchImpl, duckApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('duck-result');
  const flat = JSON.stringify(result.children);
  assert.ok(flat.includes('loading'), 'lazy loading attribute present');
  assert.ok(flat.includes('no-referrer'), 'no-referrer policy present');
});

test('a successful render credits random-d.uk', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachDuckUi({ document: doc, fetch: fetchImpl, duckApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('duck-result');
  assert.ok(JSON.stringify(result.children).includes('random-d.uk'));
});

test('a foreign-origin photo link never renders', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify({ message: 'Powered by random-d.uk', url: 'http://insecure.example/duck.jpg' });
  const failing = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachDuckUi({ document: doc, fetch: failing, duckApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('duck-result');
  assert.ok(!JSON.stringify(result.children).includes('insecure.example'));
  const status = doc.getElementById('duck-status');
  assert.ok(status.textContent.includes('could not be read'), 'status was: ' + status.textContent);
});

test('a failed check shows a friendly message and clears the result', async () => {
  const doc = makeDoc();
  const failing = async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) });
  const handle = ui.attachDuckUi({ document: doc, fetch: failing, duckApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('duck-status');
  const result = doc.getElementById('duck-result');
  assert.ok(status.textContent.includes('server problem'));
  assert.strictEqual(result.children.length, 0);
});

test('a busy check is a no-op until the first one settles', async () => {
  const doc = makeDoc();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const payloadText = JSON.stringify(sampleImage());
  const slow = async () => { calls += 1; await gate; return { ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText }; };
  const handle = ui.attachDuckUi({ document: doc, fetch: slow, duckApi: logic });
  const first = handle.onCheck();
  await handle.onCheck();
  release();
  await first;
  assert.strictEqual(calls, 1);
});

test('a check with fetch unavailable reports honestly', async () => {
  const doc = makeDoc();
  const handle = ui.attachDuckUi({ document: doc, window: {}, fetch: null, duckApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('duck-status');
  assert.ok(status.textContent.includes('fetch is unavailable'));
});

test('a check with the logic module unavailable reports honestly', async () => {
  const doc = makeDoc();
  const handle = ui.attachDuckUi({ document: doc, fetch: () => Promise.resolve({}), duckApi: null });
  await handle.onCheck();
  const status = doc.getElementById('duck-status');
  assert.ok(status.textContent.includes('unavailable in this environment'));
});

test('onClear empties the result and resets the status', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachDuckUi({ document: doc, fetch: fetchImpl, duckApi: logic });
  await handle.onCheck();
  handle.onClear();
  const status = doc.getElementById('duck-status');
  const result = doc.getElementById('duck-result');
  assert.ok(status.textContent.includes('Cleared. Tap Check'));
  assert.strictEqual(result.children.length, 0);
});

test('attachDuckUi does not touch localStorage at boot', () => {
  const doc = makeDoc();
  let storageTouched = false;
  const env = {
    document: doc,
    fetch: () => Promise.resolve({}),
    duckApi: logic
  };
  Object.defineProperty(env, 'localStorage', {
    get() { storageTouched = true; return {}; },
    configurable: true
  });
  ui.attachDuckUi(env);
  assert.strictEqual(storageTouched, false);
});

test('the module boots against a real window and document (vm-safe, no timers required)', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'duck-ui.js'), 'utf8');
  const doc = makeDoc();
  const windowShim = {};
  const factory = new Function('document', 'window', 'globalThis', source);
  factory(doc, windowShim, undefined);
  const card = doc.getElementById('duck-card');
  assert.ok(card, 'duck-card was injected at boot');
});

test('index.html wires duck-logic.js and duck-ui.js as defer scripts after the bookshelf card', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const logicTag = '<script src="duck-logic.js" defer></script>';
  const uiTag = '<script src="duck-ui.js" defer></script>';
  const bookshelfUiTag = '<script src="bookshelf-ui.js" defer></script>';
  assert.ok(indexHtml.includes(logicTag), 'duck-logic.js defer tag present');
  assert.ok(indexHtml.includes(uiTag), 'duck-ui.js defer tag present');
  assert.ok(indexHtml.indexOf(logicTag) < indexHtml.indexOf(uiTag), 'logic loads before ui');
  assert.ok(indexHtml.indexOf(bookshelfUiTag) !== -1 && indexHtml.indexOf(bookshelfUiTag) < indexHtml.indexOf(logicTag), 'duck scripts come after the bookshelf card scripts');
});
