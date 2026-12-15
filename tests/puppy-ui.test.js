'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let ui;
let logic;
if (typeof require === 'function') {
  ui = require('../puppy-ui.js');
  logic = require('../puppy-logic.js');
}
if (!ui) ui = globalThis.DaymarkPuppyUi;
if (!logic) logic = globalThis.DaymarkPuppy;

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
    message: 'https://images.dog.ceo/breeds/african-wild/n02116738_2675.jpg',
    status: 'success'
  };
}

test('attachPuppyUi requires a document', () => {
  assert.throws(() => ui.attachPuppyUi({}), /requires a document/);
});

test('ensureCard builds the full puppy card structure', () => {
  const doc = makeDoc();
  const card = ui.ensureCard(doc);
  assert.strictEqual(card.id, 'puppy-card');
  assert.strictEqual(card.className, 'briefing-card');
  const ids = card.children.map((c) => c.id);
  assert.ok(ids.indexOf('puppy-heading') !== -1, 'heading exists');
  assert.ok(ids.indexOf('puppy-description') !== -1, 'description exists');
  assert.ok(ids.indexOf('puppy-actions') !== -1, 'actions exist');
  assert.ok(ids.indexOf('puppy-status') !== -1, 'status exists');
  assert.ok(ids.indexOf('puppy-result') !== -1, 'result exists');
});

test('ensureCard is idempotent: an existing card is returned unchanged', () => {
  const doc = makeDoc();
  const first = ui.ensureCard(doc);
  const second = ui.ensureCard(doc);
  assert.strictEqual(first, second);
});

test('ensureCard injects the card right after the bored card when present', () => {
  const inserted = [];
  const anchor = anchorCard('bored-card');
  const doc = makeDoc({ 'bored-card': anchor });
  anchor.parentNode.insertBefore = (child, ref) => inserted.push(child.id);
  ui.ensureCard(doc);
  assert.strictEqual(inserted.length, 1);
  assert.strictEqual(inserted[0], 'puppy-card');
});

test('ensureCard falls back through the glance-card anchors', () => {
  const inserted = [];
  const anchor = anchorCard('weather-card');
  const doc = makeDoc({ 'weather-card': anchor });
  anchor.parentNode.insertBefore = (child) => inserted.push(child.id);
  ui.ensureCard(doc);
  assert.strictEqual(inserted[0], 'puppy-card');
});

test('attachPuppyUi wires the check and clear controls', () => {
  const doc = makeDoc();
  const handle = ui.attachPuppyUi({ document: doc, fetch: () => Promise.resolve({}) });
  assert.ok(handle && typeof handle.onCheck === 'function');
  assert.ok(typeof handle.onClear === 'function');
  assert.ok(typeof handle.detach === 'function');
});

test('a successful check renders the photo and an honest success status', async () => {
  const calls = [];
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async (url) => { calls.push(url); return { ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText }; };
  const handle = ui.attachPuppyUi({ document: doc, fetch: fetchImpl, now: () => '2026-11-29T12:00:00Z', puppyApi: logic });
  let caught = null;
  try { await handle.onCheck(); } catch (error) { caught = error && error.message; }
  const status = doc.getElementById('puppy-status');
  const result = doc.getElementById('puppy-result');
  assert.ok(status.textContent.indexOf('Updated · 2026-11-29 12:00 UTC') !== -1, 'status was: ' + status.textContent + ' caught: ' + caught);
  assert.ok(status.textContent.indexOf('nothing saved on this device') !== -1, 'status was: ' + status.textContent);
  assert.ok(JSON.stringify(result.children).includes('https://images.dog.ceo/breeds/african-wild/n02116738_2675.jpg'), 'image rendered');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0], 'https://dog.ceo/api/breeds/image/random');
});

test('a successful render loads the image lazily without a referrer', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachPuppyUi({ document: doc, fetch: fetchImpl, puppyApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('puppy-result');
  const flat = JSON.stringify(result.children);
  assert.ok(flat.includes('loading'), 'lazy loading attribute present');
  assert.ok(flat.includes('no-referrer'), 'no-referrer policy present');
});

test('a successful render credits dog.ceo', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachPuppyUi({ document: doc, fetch: fetchImpl, puppyApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('puppy-result');
  assert.ok(JSON.stringify(result.children).includes('dog.ceo'));
});

test('a foreign-origin photo link never renders', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify({ status: 'success', message: 'http://insecure.example/dog.jpg' });
  const failing = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachPuppyUi({ document: doc, fetch: failing, puppyApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('puppy-result');
  assert.ok(!JSON.stringify(result.children).includes('insecure.example'));
  const status = doc.getElementById('puppy-status');
  assert.ok(status.textContent.includes('could not be read'), 'status was: ' + status.textContent);
});

test('a failed check shows a friendly message and clears the result', async () => {
  const doc = makeDoc();
  const failing = async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) });
  const handle = ui.attachPuppyUi({ document: doc, fetch: failing, puppyApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('puppy-status');
  const result = doc.getElementById('puppy-result');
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
  const handle = ui.attachPuppyUi({ document: doc, fetch: slow, puppyApi: logic });
  const first = handle.onCheck();
  await handle.onCheck();
  release();
  await first;
  assert.strictEqual(calls, 1);
});

test('a check with fetch unavailable reports honestly', async () => {
  const doc = makeDoc();
  const handle = ui.attachPuppyUi({ document: doc, window: {}, fetch: null, puppyApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('puppy-status');
  assert.ok(status.textContent.includes('fetch is unavailable'));
});

test('a check with the logic module unavailable reports honestly', async () => {
  const doc = makeDoc();
  const handle = ui.attachPuppyUi({ document: doc, fetch: () => Promise.resolve({}), puppyApi: null });
  await handle.onCheck();
  const status = doc.getElementById('puppy-status');
  assert.ok(status.textContent.includes('unavailable in this environment'));
});

test('onClear empties the result and resets the status', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleImage());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachPuppyUi({ document: doc, fetch: fetchImpl, puppyApi: logic });
  await handle.onCheck();
  handle.onClear();
  const status = doc.getElementById('puppy-status');
  const result = doc.getElementById('puppy-result');
  assert.ok(status.textContent.includes('Cleared. Tap Check'));
  assert.strictEqual(result.children.length, 0);
});

test('attachPuppyUi does not touch localStorage at boot', () => {
  const doc = makeDoc();
  let storageTouched = false;
  const env = {
    document: doc,
    fetch: () => Promise.resolve({}),
    puppyApi: logic
  };
  Object.defineProperty(env, 'localStorage', {
    get() { storageTouched = true; return {}; },
    configurable: true
  });
  ui.attachPuppyUi(env);
  assert.strictEqual(storageTouched, false);
});

test('the module boots against a real window and document (vm-safe, no timers required)', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'puppy-ui.js'), 'utf8');
  const doc = makeDoc();
  const windowShim = {};
  const factory = new Function('document', 'window', 'globalThis', source);
  factory(doc, windowShim, undefined);
  const card = doc.getElementById('puppy-card');
  assert.ok(card, 'puppy-card was injected at boot');
});

test('index.html wires puppy-logic.js and puppy-ui.js as defer scripts after the bored card', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const logicTag = '<script src="puppy-logic.js" defer></script>';
  const uiTag = '<script src="puppy-ui.js" defer></script>';
  const boredUiTag = '<script src="bored-ui.js" defer></script>';
  assert.ok(indexHtml.includes(logicTag), 'puppy-logic.js defer tag present');
  assert.ok(indexHtml.includes(uiTag), 'puppy-ui.js defer tag present');
  assert.ok(indexHtml.indexOf(logicTag) < indexHtml.indexOf(uiTag), 'logic loads before ui');
  assert.ok(indexHtml.indexOf(boredUiTag) !== -1 && indexHtml.indexOf(boredUiTag) < indexHtml.indexOf(logicTag), 'puppy scripts come after the bored card scripts');
});
