'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let ui;
let logic;
if (typeof require === 'function') {
  ui = require('../word-ui.js');
  logic = require('../word-logic.js');
}
if (!ui) ui = globalThis.DaymarkWordUi;
if (!logic) logic = globalThis.DaymarkWord;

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

function sampleEntry() {
  return [{
    word: 'serendipity',
    phonetic: '/ˌsɛɹənˈdɪpɪti/',
    phonetics: [{ text: '/ˌsɛɹənˈdɪpɪti/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/serendipity-au.mp3' }],
    meanings: [{
      partOfSpeech: 'noun',
      definitions: [{
        definition: 'The occurrence of events by chance in a happy or beneficial way.',
        example: 'A fortunate stroke of serendipity brought the two friends together.'
      }]
    }],
    sourceUrls: ['https://commons.wikimedia.org/w/index.php?curid=75857831']
  }];
}

test('attachWordUi requires a document', () => {
  assert.throws(() => ui.attachWordUi({}), /requires a document/);
});

test('ensureCard builds the full word card structure', () => {
  const doc = makeDoc();
  const card = ui.ensureCard(doc);
  assert.strictEqual(card.id, 'word-card');
  assert.strictEqual(card.className, 'briefing-card');
  const ids = card.children.map((c) => c.id);
  assert.ok(ids.indexOf('word-heading') !== -1, 'heading exists');
  assert.ok(ids.indexOf('word-description') !== -1, 'description exists');
  assert.ok(ids.indexOf('word-form') !== -1, 'form exists');
  assert.ok(ids.indexOf('word-status') !== -1, 'status exists');
  assert.ok(ids.indexOf('word-result') !== -1, 'result exists');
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
  assert.strictEqual(inserted[0], 'word-card');
});

test('ensureCard falls back through the glance-card anchors', () => {
  const inserted = [];
  const anchor = anchorCard('weather-card');
  const doc = makeDoc({ 'weather-card': anchor });
  anchor.parentNode.insertBefore = (child) => inserted.push(child.id);
  ui.ensureCard(doc);
  assert.strictEqual(inserted[0], 'word-card');
});

test('attachWordUi wires the form, check and clear controls', () => {
  const doc = makeDoc();
  const handle = ui.attachWordUi({ document: doc, fetch: () => Promise.resolve({}) });
  assert.ok(handle && typeof handle.onCheck === 'function');
  assert.ok(typeof handle.onClear === 'function');
  assert.ok(typeof handle.detach === 'function');
});

test('a successful check renders the word of the day and an honest success status', async () => {
  const calls = [];
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleEntry());
  const fetchImpl = async (url) => { calls.push(url); return { ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText }; };
  const handle = ui.attachWordUi({ document: doc, fetch: fetchImpl, now: () => '2026-11-29T12:00:00Z', wordApi: logic });
  let caught = null;
  try { await handle.onCheck(); } catch (error) { caught = error && error.message; }
  const status = doc.getElementById('word-status');
  const result = doc.getElementById('word-result');
  assert.ok(status.textContent.indexOf('Updated · 2026-11-29 12:00 UTC') !== -1, 'status was: ' + status.textContent + ' caught: ' + caught);
  assert.ok(status.textContent.indexOf('nothing saved on this device') !== -1, 'status was: ' + status.textContent);
  assert.ok(result.textContent.indexOf('serendipity') !== -1, 'result was: ' + result.textContent + ' caught: ' + caught);
  assert.ok(result.textContent.indexOf('The occurrence of events by chance') !== -1, 'definition rendered');
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].indexOf('https://api.dictionaryapi.dev/api/v2/entries/en/') === 0, 'endpoint was: ' + calls[0]);
});

test('a typed lookup requests the typed word', async () => {
  const doc = makeDoc();
  const calls = [];
  const payloadText = JSON.stringify(sampleEntry());
  const fetchImpl = async (url) => { calls.push(url); return { ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText }; };
  const handle = ui.attachWordUi({ document: doc, fetch: fetchImpl, wordApi: logic });
  const input = doc.getElementById('word-lookup');
  input.value = 'Serendipity';
  await handle.onCheck();
  assert.strictEqual(calls[0], 'https://api.dictionaryapi.dev/api/v2/entries/en/serendipity');
  const result = doc.getElementById('word-result');
  assert.ok(result.textContent.includes('serendipity'));
});

test('a successful render credits dictionaryapi.dev', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleEntry());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachWordUi({ document: doc, fetch: fetchImpl, wordApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('word-result');
  assert.ok(JSON.stringify(result.children).includes('dictionaryapi.dev'));
});

test('a successful render surfaces only HTTPS source links', async () => {
  const doc = makeDoc();
  const payload = sampleEntry();
  payload[0].sourceUrls = ['http://insecure.example/entry'];
  const payloadText = JSON.stringify(payload);
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachWordUi({ document: doc, fetch: fetchImpl, wordApi: logic });
  await handle.onCheck();
  const result = doc.getElementById('word-result');
  assert.ok(!JSON.stringify(result.children).includes('insecure.example'));
  assert.ok(JSON.stringify(result.children).includes('dictionaryapi.dev'));
});

test('a truncated definition discloses the truncation in the status', async () => {
  const doc = makeDoc();
  const payload = sampleEntry();
  payload[0].meanings[0].definitions[0].definition = 'd'.repeat(500);
  const payloadText = JSON.stringify(payload);
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachWordUi({ document: doc, fetch: fetchImpl, wordApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('word-status');
  assert.ok(status.textContent.includes('the definition was shortened to 400 characters'), 'status was: ' + status.textContent);
});

test('a failed check shows a friendly message and clears the result', async () => {
  const doc = makeDoc();
  const failing = async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) });
  const handle = ui.attachWordUi({ document: doc, fetch: failing, wordApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('word-status');
  const result = doc.getElementById('word-result');
  assert.ok(status.textContent.includes('server problem'));
  assert.strictEqual(result.children.length, 0);
});

test('a busy check is a no-op until the first one settles', async () => {
  const doc = makeDoc();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const payloadText = JSON.stringify(sampleEntry());
  const slow = async () => { calls += 1; await gate; return { ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText }; };
  const handle = ui.attachWordUi({ document: doc, fetch: slow, wordApi: logic });
  const first = handle.onCheck();
  await handle.onCheck();
  release();
  await first;
  assert.strictEqual(calls, 1);
});

test('a check with fetch unavailable reports honestly', async () => {
  const doc = makeDoc();
  const handle = ui.attachWordUi({ document: doc, window: {}, fetch: null, wordApi: logic });
  await handle.onCheck();
  const status = doc.getElementById('word-status');
  assert.ok(status.textContent.includes('fetch is unavailable'));
});

test('a check with the logic module unavailable reports honestly', async () => {
  const doc = makeDoc();
  const handle = ui.attachWordUi({ document: doc, fetch: () => Promise.resolve({}), wordApi: null });
  await handle.onCheck();
  const status = doc.getElementById('word-status');
  assert.ok(status.textContent.includes('unavailable in this environment'));
});

test('a check with an invalid lookup word reports the input guidance', async () => {
  const doc = makeDoc();
  const calls = [];
  const fetchImpl = async (url) => { calls.push(url); return { ok: true, status: 200, headers: { get: () => null }, body: streamOf(['[]']), text: async () => '[]' }; };
  const handle = ui.attachWordUi({ document: doc, fetch: fetchImpl, wordApi: logic });
  const input = doc.getElementById('word-lookup');
  input.value = 'two words';
  await handle.onCheck();
  const status = doc.getElementById('word-status');
  assert.ok(status.textContent.includes('2 to 40 letters'), 'status was: ' + status.textContent);
  assert.strictEqual(calls.length, 0, 'no network call is made for an invalid word');
});

test('onClear empties the result and resets the status', async () => {
  const doc = makeDoc();
  const payloadText = JSON.stringify(sampleEntry());
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: streamOf([payloadText]), text: async () => payloadText });
  const handle = ui.attachWordUi({ document: doc, fetch: fetchImpl, wordApi: logic });
  await handle.onCheck();
  handle.onClear();
  const status = doc.getElementById('word-status');
  const result = doc.getElementById('word-result');
  assert.ok(status.textContent.includes('Cleared. Tap Check'));
  assert.strictEqual(result.children.length, 0);
});

test('attachWordUi does not touch localStorage at boot', () => {
  const doc = makeDoc();
  let storageTouched = false;
  const env = {
    document: doc,
    fetch: () => Promise.resolve({}),
    wordApi: logic
  };
  Object.defineProperty(env, 'localStorage', {
    get() { storageTouched = true; return {}; },
    configurable: true
  });
  ui.attachWordUi(env);
  assert.strictEqual(storageTouched, false);
});

test('the module boots against a real window and document (vm-safe, no timers required)', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'word-ui.js'), 'utf8');
  const doc = makeDoc();
  const windowShim = {};
  const factory = new Function('document', 'window', 'globalThis', source);
  factory(doc, windowShim, undefined);
  const card = doc.getElementById('word-card');
  assert.ok(card, 'word-card was injected at boot');
});

test('index.html wires word-logic.js and word-ui.js as defer scripts after the bored card', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const logicTag = '<script src="word-logic.js" defer></script>';
  const uiTag = '<script src="word-ui.js" defer></script>';
  const boredUiTag = '<script src="bored-ui.js" defer></script>';
  assert.ok(indexHtml.includes(logicTag), 'word-logic.js defer tag present');
  assert.ok(indexHtml.includes(uiTag), 'word-ui.js defer tag present');
  assert.ok(indexHtml.indexOf(logicTag) < indexHtml.indexOf(uiTag), 'logic loads before ui');
  assert.ok(indexHtml.indexOf(boredUiTag) !== -1 && indexHtml.indexOf(boredUiTag) < indexHtml.indexOf(logicTag), 'word scripts come after the bored card scripts');
});
