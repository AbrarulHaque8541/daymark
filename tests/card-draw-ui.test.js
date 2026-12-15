'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../card-draw-ui.js');
}
if (!ui) ui = globalThis.DaymarkCardDrawUi;

const GOOD_RECORD = {
  value: '5',
  suit: 'CLUBS',
  label: '5 of Clubs',
  code: '5C',
  image: 'https://deckofcardsapi.com/static/img/5C.png',
  imageTruncated: false,
  remaining: 51,
  siteUrl: 'https://deckofcardsapi.com/'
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
    fetchesCardDraw: async () => GOOD_RECORD,
    classifiesError: () => null
  };
}

function baseDoc() {
  return fakeDoc({});
}

test('ensureCard builds the card-draw card with heading, description, actions, status and result', () => {
  const doc = baseDoc();
  const card = ui.ensureCard(doc);
  assert.strictEqual(card.id, 'card-draw-card');
  assert.strictEqual(card.getAttribute('aria-labelledby'), 'card-draw-heading');
  assert.strictEqual(card.getAttribute('aria-describedby'), 'card-draw-description');
  const texts = [];
  (function walk(n) { (n.children || []).forEach((c) => { texts.push(c.textContent); walk(c); }); })(card);
  assert.ok(texts.indexOf('Card draw') !== -1);
  assert.ok(texts.some((t) => t.indexOf('deckofcardsapi.com') !== -1));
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
  anchor.id = 'name-stats-card';
  const parent = makeNode('div');
  parent.appendChild(anchor);
  const doc = fakeDoc({});
  doc.getElementById = (id) => (id === 'name-stats-card' ? anchor : null);
  doc.getElementById('name-stats-card').parentNode = parent;
  const card = ui.ensureCard(doc);
  assert.strictEqual(parent.children[1], card);
});

test('attachCardDrawUi requires a document', () => {
  assert.throws(() => ui.attachCardDrawUi({ document: null }), /requires a document/);
});

test('attachCardDrawUi reports the unavailable module path honestly', async () => {
  const doc = baseDoc();
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: null, fetch: async () => { throw new Error('should not be called'); } });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('card-draw-status').textContent, 'The card draw glance is unavailable in this environment.');
});

test('attachCardDrawUi reports an unavailable fetch honestly', async () => {
  const doc = baseDoc();
  const handle = ui.attachCardDrawUi({ document: doc, window: {}, cardDrawApi: stubApi(), fetch: null });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('card-draw-status').textContent, 'Could not check: fetch is unavailable in this browser.');
});

test('onCheck renders the drawn card, the remaining count and the credit link', async () => {
  const doc = baseDoc();
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: stubApi(), fetch: async () => { throw new Error('unused'); }, now: () => '2026-12-07T06:00:00Z' });
  await handle.onCheck();
  const result = doc.getElementById('card-draw-result');
  assert.strictEqual(String(doc.getElementById('card-draw-status').className).indexOf('is-success') !== -1, true);
  assert.ok(doc.getElementById('card-draw-status').textContent.indexOf('2026-12-07 06:00') !== -1);
  assert.ok(doc.getElementById('card-draw-status').textContent.indexOf('nothing saved on this device') !== -1);
  const texts = [];
  (function walk(n) { (n.children || []).forEach((c) => { texts.push(c.textContent); walk(c); }); })(result);
  assert.ok(texts.some((t) => t.indexOf('5 of Clubs · deck remaining: 51') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Cards provided by deckofcardsapi.com') !== -1));
  const images = [];
  (function walk(n) { (n.children || []).forEach((c) => { if (c.tagName === 'img') images.push(c); walk(c); }); })(result);
  assert.strictEqual(images.length, 1);
  assert.strictEqual(images[0].attributes.src, 'https://deckofcardsapi.com/static/img/5C.png');
  assert.strictEqual(images[0].attributes.loading, 'lazy');
  assert.strictEqual(images[0].attributes.referrerpolicy, 'no-referrer');
  assert.strictEqual(images[0].attributes.alt, '5 of Clubs drawn from a fresh deck');
});

test('onCheck shows a friendly classified error and clears the result', async () => {
  const doc = baseDoc();
  const failingApi = {
    fetchesCardDraw: async () => { throw new Error('HTTP 503'); },
    classifiesError: (error) => 'The deckofcardsapi endpoint had a server problem. Try again in a moment.'
  };
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: failingApi, fetch: async () => ({}) });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('card-draw-status').textContent, 'The deckofcardsapi endpoint had a server problem. Try again in a moment.');
  assert.strictEqual(doc.getElementById('card-draw-result').children.length, 0);
});

test('onCheck falls back to the raw error message when classification declines', async () => {
  const doc = baseDoc();
  const failingApi = {
    fetchesCardDraw: async () => { throw new Error('mystery failure'); },
    classifiesError: () => null
  };
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: failingApi, fetch: async () => ({}) });
  await handle.onCheck();
  assert.strictEqual(doc.getElementById('card-draw-status').textContent, 'Could not check: mystery failure');
});

test('the busy guard blocks re-entrant checks and restores the button', async () => {
  const doc = baseDoc();
  let release = null;
  const slowApi = { fetchesCardDraw: () => new Promise((resolve) => { release = resolve; }), classifiesError: () => null };
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: slowApi, fetch: async () => ({}) });
  const first = handle.onCheck();
  const check = doc.getElementById('card-draw-check');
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
    fetchesCardDraw: async () => Object.assign({}, GOOD_RECORD, { imageTruncated: true }),
    classifiesError: () => null
  };
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: truncatedApi, fetch: async () => ({}) });
  await handle.onCheck();
  assert.ok(doc.getElementById('card-draw-status').textContent.indexOf('shortened to 300 characters') !== -1);
});

test('onClear empties the result and asks for a new draw', async () => {
  const doc = baseDoc();
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: stubApi(), fetch: async () => ({}) });
  await handle.onCheck();
  handle.onClear();
  assert.strictEqual(doc.getElementById('card-draw-result').children.length, 0);
  assert.ok(doc.getElementById('card-draw-status').textContent.indexOf('Cleared') === 0);
});

test('check and clear buttons are wired to click listeners with preventDefault', async () => {
  const doc = baseDoc();
  ui.attachCardDrawUi({ document: doc, cardDrawApi: stubApi(), fetch: async () => ({}) });
  const check = doc.getElementById('card-draw-check');
  const clear = doc.getElementById('card-draw-clear');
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
  const slowApi = { fetchesCardDraw: () => new Promise((resolve) => { release = resolve; }), classifiesError: () => null };
  const handle = ui.attachCardDrawUi({ document: doc, cardDrawApi: slowApi, fetch: async () => ({}) });
  const pending = handle.onCheck();
  handle.detach();
  release(GOOD_RECORD);
  await pending;
  assert.strictEqual(doc.getElementById('card-draw-check').disabled, false);
});

test('the card exposes its id for the style-coverage and contract checks', () => {
  assert.strictEqual(ui.CARD_ID, 'card-draw-card');
});
