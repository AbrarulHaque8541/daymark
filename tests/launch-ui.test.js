'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../launch-ui.js');
}
if (!ui) ui = globalThis.DaymarkLaunchUi;

const GOOD_RECORD = {
  name: 'Falcon 9 Block 5 | OneWeb 21',
  nameTruncated: false,
  status: 'Go for Launch',
  statusTruncated: false,
  lsp: 'SpaceX',
  lspTruncated: false,
  mission: 'OneWeb 21',
  missionTruncated: false,
  pad: 'Space Launch Complex 4E',
  padTruncated: false,
  location: 'Vandenberg SFB, CA, USA',
  locationTruncated: false,
  net: '2026-12-10T15:50:00Z',
  netMs: Date.UTC(2026, 11, 10, 15, 50, 0),
  image: 'https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg',
  imageTruncated: false,
  siteUrl: 'https://thespacedevs.com/llapi/'
};

function makeNode(tag) {
  const node = {
    tagName: tag,
    children: [],
    attributes: {},
    listeners: {},
    textContent: '',
    disabled: false,
    className: '',
    classList: {
      toggle(name, force) {
        const classes = String(node.className || '').split(' ').filter(Boolean);
        const has = classes.indexOf(name) !== -1;
        const want = force === undefined ? !has : force;
        if (want && !has) classes.push(name);
        if (!want && has) classes.splice(classes.indexOf(name), 1);
        node.className = classes.join(' ');
        return want;
      }
    },
    appendChild(child) {
      node.children.push(child);
      return child;
    },
    setAttribute(name, value) { node.attributes[name] = String(value); },
    getAttribute(name) { return node.attributes[name]; },
    addEventListener(kind, fn) { node.listeners[kind] = fn; },
    removeChild(child) {
      const i = node.children.indexOf(child);
      if (i !== -1) node.children.splice(i, 1);
    },
    insertBefore(newNode, reference) {
      const i = reference ? node.children.indexOf(reference) : -1;
      if (i === -1) node.children.push(newNode);
      else node.children.splice(i, 0, newNode);
      return newNode;
    }
  };
  Object.defineProperty(node, 'firstChild', {
    get() { return node.children.length ? node.children[0] : null; }
  });
  return node;
}

function fakeDoc(existingIds) {
  const byId = {};
  Object.keys(existingIds || {}).forEach((id) => { byId[id] = existingIds[id]; });
  return {
    body: makeNode('body'),
    createElement(tag) {
      const node = makeNode(tag);
      Object.defineProperty(node, 'id', {
        get() { return node.attributes.id || ''; },
        set(value) { node.attributes.id = String(value); byId[String(value)] = node; }
      });
      if (node.tagName === 'img') {
        node.setAttribute = (name, value) => {
          node.attributes[name] = String(value);
          if (name === 'id') byId[String(value)] = node;
        };
      }
      return node;
    },
    getElementById(id) { return byId[id] || null; },
    register(node) { byId[node.id] = node; return node; },
    _byId: byId
  };
}

function stubApi() {
  return {
    fetchesLaunch: async () => GOOD_RECORD,
    classifiesError: () => null,
    describesCountdown: (netMs, nowMs) => (netMs > nowMs ? 'T-minus 2 days 0 hours' : 'underway or complete')
  };
}

function baseDoc() {
  return fakeDoc({});
}

test('ensureCard builds the launch card with heading, description, actions, status and result', () => {
  const doc = baseDoc();
  const card = ui.ensureCard(doc);
  assert.strictEqual(card.id, 'launch-card');
  assert.strictEqual(card.getAttribute('aria-labelledby'), 'launch-heading');
  assert.strictEqual(card.getAttribute('aria-describedby'), 'launch-description');
  const texts = [];
  (function walk(n) { (n.children || []).forEach((c) => { texts.push(c.textContent); walk(c); }); })(card);
  assert.ok(texts.indexOf('Next rocket launch') !== -1);
  assert.ok(texts.some((t) => t.indexOf('thespacedevs.com') !== -1));
});

test('ensureCard is idempotent: a second call returns the same card', () => {
  const doc = baseDoc();
  const first = ui.ensureCard(doc);
  const second = ui.ensureCard(doc);
  assert.strictEqual(first, second);
});

test('ensureCard appends to body when no anchor card exists', () => {
  const doc = baseDoc();
  const card = ui.ensureCard(doc);
  assert.strictEqual(doc.body.children.indexOf(card), 0);
});

test('ensureCard inserts after the newest anchor card when present', () => {
  const anchor = makeNode('aside');
  anchor.id = 'card-draw-card';
  const parent = makeNode('div');
  parent.appendChild(anchor);
  const doc = fakeDoc({});
  doc.getElementById = (id) => (id === 'card-draw-card' ? anchor : null);
  doc.getElementById('card-draw-card').parentNode = parent;
  const card = ui.ensureCard(doc);
  assert.strictEqual(parent.children[1], card);
});

test('attachLaunchUi requires a document', () => {
  assert.throws(() => ui.attachLaunchUi({ document: null }), /requires a document/);
});

test('attachLaunchUi reports the unavailable module path honestly', async () => {
  const doc = baseDoc();
  const handle = ui.attachLaunchUi({ document: doc, launchApi: null, fetch: async () => { throw new Error('should not be called'); } });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('launch-status').textContent, 'The launch glance is unavailable in this environment.');
});

test('attachLaunchUi reports an unavailable fetch honestly', async () => {
  const doc = baseDoc();
  const handle = ui.attachLaunchUi({ document: doc, window: {}, launchApi: stubApi(), fetch: null });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('launch-status').textContent, 'Could not check: fetch is unavailable in this browser.');
});

test('onCheck renders the countdown, the launch facts and the credit link', async () => {
  const doc = baseDoc();
  const handle = ui.attachLaunchUi({
    document: doc,
    launchApi: stubApi(),
    fetch: async () => { throw new Error('unused'); },
    now: () => Date.UTC(2026, 11, 8, 15, 50, 0)
  });
  await handle.onCheck();
  const result = doc.getElementById('launch-result');
  assert.strictEqual(String(doc.getElementById('launch-status').className).indexOf('is-success') !== -1, true);
  assert.ok(doc.getElementById('launch-status').textContent.indexOf('nothing saved on this device') !== -1);
  const texts = [];
  (function walk(n) { (n.children || []).forEach((c) => { texts.push(c.textContent); walk(c); }); })(result);
  assert.ok(texts.some((t) => t === 'Falcon 9 Block 5 | OneWeb 21'));
  assert.ok(texts.some((t) => t.indexOf('T-minus 2 days 0 hours') !== -1 && t.indexOf('launches 2026-12-10T15:50:00Z UTC') !== -1));
  assert.ok(texts.some((t) => t.indexOf('SpaceX · OneWeb 21 · Space Launch Complex 4E · Vandenberg SFB, CA, USA · status: Go for Launch') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Data provided by thespacedevs.com') !== -1));
  const images = [];
  (function walk(n) { (n.children || []).forEach((c) => { if (c.tagName === 'img') images.push(c); walk(c); }); })(result);
  assert.strictEqual(images.length, 1);
  assert.strictEqual(images[0].attributes.src, 'https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg');
  assert.strictEqual(images[0].attributes.loading, 'lazy');
  assert.strictEqual(images[0].attributes.referrerpolicy, 'no-referrer');
  assert.strictEqual(images[0].attributes.alt, 'Falcon 9 Block 5 | OneWeb 21 launch photo');
});

test('onCheck omits the image line when the record has no pinned image', async () => {
  const doc = baseDoc();
  const bareApi = {
    fetchesLaunch: async () => Object.assign({}, GOOD_RECORD, { image: '', imageTruncated: false }),
    classifiesError: () => null,
    describesCountdown: () => 'T-minus 5 hours 0 minutes'
  };
  const handle = ui.attachLaunchUi({ document: doc, launchApi: bareApi, fetch: async () => ({}) });
  await handle.onCheck();
  const images = [];
  (function walk(n) { (n.children || []).forEach((c) => { if (c.tagName === 'img') images.push(c); walk(c); }); })(doc.getElementById('launch-result'));
  assert.strictEqual(images.length, 0);
});

test('onCheck shows a friendly classified error and clears the result', async () => {
  const doc = baseDoc();
  const failingApi = {
    fetchesLaunch: async () => { throw new Error('HTTP 503'); },
    classifiesError: (error) => 'The launch library had a server problem. Try again in a moment.'
  };
  const handle = ui.attachLaunchUi({ document: doc, launchApi: failingApi, fetch: async () => ({}) });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('launch-status').textContent, 'The launch library had a server problem. Try again in a moment.');
  assert.strictEqual(doc.getElementById('launch-result').children.length, 0);
});

test('onCheck falls back to the raw error message when classification declines', async () => {
  const doc = baseDoc();
  const failingApi = {
    fetchesLaunch: async () => { throw new Error('mystery failure'); },
    classifiesError: () => null
  };
  const handle = ui.attachLaunchUi({ document: doc, launchApi: failingApi, fetch: async () => ({}) });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('launch-status').textContent, 'Could not check: mystery failure');
});

test('the busy guard blocks re-entrant checks and restores the button', async () => {
  const doc = baseDoc();
  let release = null;
  const slowApi = { fetchesLaunch: () => new Promise((resolve) => { release = resolve; }), classifiesError: () => null };
  const handle = ui.attachLaunchUi({ document: doc, launchApi: slowApi, fetch: async () => ({}) });
  const first = handle.onCheck();
  const check = doc.getElementById('launch-check');
  assert.strictEqual(check.disabled, true);
  assert.strictEqual(check.getAttribute('aria-busy'), 'true');
  const second = handle.onCheck();
  release(GOOD_RECORD);
  await Promise.all([first, second]);
  assert.strictEqual(check.disabled, false);
  assert.strictEqual(check.getAttribute('aria-busy'), 'false');
});

test('truncation notes are disclosed in the status line', async () => {
  const doc = baseDoc();
  const truncatedApi = {
    fetchesLaunch: async () => Object.assign({}, GOOD_RECORD, {
      nameTruncated: true,
      missionTruncated: true,
      imageTruncated: true
    }),
    classifiesError: () => null
  };
  const handle = ui.attachLaunchUi({ document: doc, launchApi: truncatedApi, fetch: async () => ({}) });
  await handle.onCheck();
  const text = doc.getElementById('launch-status').textContent;
  assert.ok(text.indexOf('shortened to 120 characters') !== -1);
  assert.ok(text.indexOf('shortened to 200 characters') !== -1);
  assert.ok(text.indexOf('shortened to 300 characters') !== -1);
});

test('onClear empties the result and asks for a new check', async () => {
  const doc = baseDoc();
  const handle = ui.attachLaunchUi({ document: doc, launchApi: stubApi(), fetch: async () => ({}) });
  await handle.onCheck();
  handle.onClear();
  assert.strictEqual(doc.getElementById('launch-result').children.length, 0);
  assert.ok(doc.getElementById('launch-status').textContent.indexOf('Cleared') === 0);
});

test('check and clear buttons are wired to click listeners with preventDefault', async () => {
  const doc = baseDoc();
  ui.attachLaunchUi({ document: doc, launchApi: stubApi(), fetch: async () => ({}) });
  const check = doc.getElementById('launch-check');
  const clear = doc.getElementById('launch-clear');
  assert.strictEqual(typeof check.listeners.click, 'function');
  assert.strictEqual(typeof clear.listeners.click, 'function');
  let prevented = 0;
  await check.listeners.click({ preventDefault: () => { prevented += 1; } });
  assert.strictEqual(prevented, 1);
  clear.listeners.click({ preventDefault: () => { prevented += 1; } });
  assert.strictEqual(prevented, 2);
});

test('detach resets the busy state', async () => {
  const doc = baseDoc();
  let release = null;
  const slowApi = { fetchesLaunch: () => new Promise((resolve) => { release = resolve; }), classifiesError: () => null };
  const handle = ui.attachLaunchUi({ document: doc, launchApi: slowApi, fetch: async () => ({}) });
  const pending = handle.onCheck();
  handle.detach();
  release(GOOD_RECORD);
  await pending;
  assert.strictEqual(doc.getElementById('launch-check').disabled, false);
});

test('the card exposes its id for the style-coverage and contract checks', () => {
  assert.strictEqual(ui.CARD_ID, 'launch-card');
});
