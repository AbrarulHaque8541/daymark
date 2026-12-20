'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../fruit-ui.js');
}
if (!ui) ui = globalThis.DaymarkFruitUi;

let logic;
if (typeof require === 'function') {
  logic = require('../fruit-logic.js');
}
if (!logic) logic = globalThis.DaymarkFruit;

// The default fixture renders: name + taxonomy + nutrition + source
// link = 4 result children.
const HAPPY_CHILDREN = 4;

function makeDoc(bodyChildren) {
  const byId = Object.create(null);
  function makeNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      parentNode: null,
      _text: '',
      className: '',
      attributes: Object.create(null),
      listeners: Object.create(null),
      disabled: false,
      value: '',
      classList: {
        toggle(name, force) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          const index = classes.indexOf(name);
          const shouldHave = force === undefined ? index === -1 : !!force;
          if (shouldHave && index === -1) classes.push(name);
          if (!shouldHave && index !== -1) classes.splice(index, 1);
          node.className = classes.join(' ');
        },
        remove(name) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          const index = classes.indexOf(name);
          if (index !== -1) classes.splice(index, 1);
          node.className = classes.join(' ');
        },
        add(name) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          if (classes.indexOf(name) === -1) classes.push(name);
          node.className = classes.join(' ');
        }
      },
      appendChild(child) {
        child.parentNode = node;
        node.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        child.parentNode = node;
        if (!ref) {
          node.children.push(child);
          return child;
        }
        const index = node.children.indexOf(ref);
        if (index === -1) {
          node.children.push(child);
        } else {
          node.children.splice(index, 0, child);
        }
        return child;
      },
      setAttribute(name, value) { node.attributes[name] = String(value); },
      getAttribute(name) { return node.attributes[name] === undefined ? null : node.attributes[name]; },
      addEventListener(type, handler) { node.listeners[type] = handler; },
      removeChild(child) {
        const index = node.children.indexOf(child);
        if (index !== -1) node.children.splice(index, 1);
      },
      get firstChild() { return node.children[0] || null; }
    };
    return node;
  }
  const doc = {
    getElementById(id) { return byId[id] || null; },
    createElement(tag) {
      const node = makeNode(tag);
      let currentId = '';
      Object.defineProperty(node, 'id', {
        get() { return currentId; },
        set(value) {
          currentId = value;
          if (value) byId[value] = node;
        },
        configurable: true
      });
      Object.defineProperty(node, 'textContent', {
        get() { return node._text || ''; },
        set(value) {
          node._text = String(value);
          node.children.length = 0;
        },
        configurable: true
      });
      return node;
    },
    addEventListener() {},
    body: makeNode('body')
  };
  (bodyChildren || []).forEach((child) => doc.body.appendChild(child));
  return { doc: doc, byId: byId };
}

const DEFAULT_PAYLOAD = JSON.stringify({
  name: 'Banana',
  id: 2,
  family: 'Musaceae',
  order: 'Zingiberales',
  genus: 'Musa',
  nutritions: {
    calories: 96,
    fat: 0.2,
    sugar: 17.2,
    carbohydrates: 22.0,
    protein: 1.0
  }
});

function stubApi(options) {
  const opts = options || {};
  return {
    // The real logic pipeline (pinned url, draw, bounded read, parse) so
    // the injected fetch in makeEnv is actually exercised end to end.
    fetchesFruit: (fetch) => logic.fetchesFruit(fetch, opts.rng || (() => 1 / logic.fruits.length)),
    classifiesError: logic.classifiesError
  };
}

function makeEnv(doc, options) {
  const opts = options || {};
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so
    // the card must never fall through to it in tests. An explicit empty
    // window makes "fetch is unavailable" deterministic in CI and in
    // browsers.
    window: {},
    fruitApi: opts.api || stubApi({ rng: opts.rng }),
    fetch: opts.fetch,
    now: () => '2026-12-20T08:00:00.000Z'
  };
  if (opts.fetch === undefined) {
    env.fetch = () => Promise.resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          let served = false;
          return {
            read() {
              if (served) return Promise.resolve({ done: true, value: undefined });
              served = true;
              const bytes = new TextEncoder().encode(opts.payload || DEFAULT_PAYLOAD);
              return Promise.resolve({ done: false, value: bytes });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  }
  return env;
}

test('ensureCard: creates the stateless Fruit card with draw and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'fruit-card');
  assert.equal(made.byId['fruit-heading'].textContent, 'Fruit spotlight');
  assert.equal(made.byId['fruit-refresh'].textContent, 'Draw a fruit');
  assert.equal(made.byId['fruit-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the Westeros card when present', () => {
  const made = makeDoc([]);
  const westerosCard = made.doc.createElement('aside');
  westerosCard.id = 'westeros-card';
  made.doc.body.appendChild(westerosCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the fruit card follows the westeros card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders a drawn fruit honestly with the source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachFruitUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['fruit-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['fruit-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Banana') !== -1), 'the fruit name is rendered');
  assert.ok(texts.some((t) => t.indexOf('Musaceae') !== -1), 'the family is rendered');
  assert.ok(texts.some((t) => t.indexOf('Musa') !== -1), 'the genus is rendered');
  assert.ok(texts.some((t) => t.indexOf('96 kcal') !== -1), 'calories are rendered');
  assert.ok(texts.some((t) => t.indexOf('17.2 g sugar') !== -1), 'sugar is rendered');
  assert.ok(texts.some((t) => t.indexOf('22 g carbs') !== -1), 'carbs are rendered');
  const link = made.byId['fruit-result'].children.filter((c) => c.tagName === 'A')[0];
  assert.ok(link, 'the source record link is rendered');
  assert.equal(link.getAttribute('href'), 'https://www.fruityvice.com/api/fruit/banana');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.match(made.byId['fruit-status'].textContent, /nothing saved/);
});

test('onRefresh: hits only pinned fruityvice.com urls', async () => {
  const made = makeDoc([]);
  const seenUrls = [];
  const env = makeEnv(made.doc);
  env.fetch = (url) => {
    seenUrls.push(url);
    return Promise.resolve({
      ok: true,
      status: 200,
      body: {
        getReader() { return { read: () => Promise.resolve({ done: true, value: undefined }) }; },
        cancel: () => Promise.resolve()
      }
    });
  };
  const handle = ui.attachFruitUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrls.length, 1);
  assert.ok(seenUrls[0].indexOf('https://www.fruityvice.com/api/fruit/') === 0,
    'the request url is pinned to the fruityvice host');
  const tail = seenUrls[0].slice('https://www.fruityvice.com/api/fruit/'.length);
  assert.ok(logic.fruits.indexOf(tail) !== -1, 'only a whitelisted fruit name follows the pinned path');
});

test('onRefresh: reports missing optional data honestly', async () => {
  const made = makeDoc([]);
  const payload = JSON.stringify({
    name: 'Apple',
    id: 6,
    family: '',
    order: '',
    genus: ''
  });
  const env = makeEnv(made.doc, { payload: payload, rng: () => 0 });
  const handle = ui.attachFruitUi(env);
  await handle.onRefresh();
  const texts = made.byId['fruit-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Family, order and genus not reported') !== -1), 'missing taxonomy is honest');
  assert.ok(texts.some((t) => t.indexOf('Nutrition numbers not reported') !== -1), 'missing nutrition is honest');
  assert.ok(!texts.some((t) => t.indexOf('Per 100 g') !== -1), 'no nutrition line when none is reported');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachFruitUi(env);
  await handle.onRefresh();
  assert.match(made.byId['fruit-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['fruit-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachFruitUi(env);
  await handle.onRefresh();
  assert.match(made.byId['fruit-status'].textContent, /fetch is unavailable/);
});

test('onRefresh: guards against concurrent submissions', async () => {
  const made = makeDoc([]);
  let fetchCalls = 0;
  const env = makeEnv(made.doc);
  env.fetch = () => new Promise((resolve) => {
    fetchCalls += 1;
    resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          return { read: () => Promise.resolve({ done: true, value: undefined }) };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  });
  const handle = ui.attachFruitUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachFruitUi(makeEnv(made.doc));
  await handle.onRefresh();
  await handle.onClear();
  assert.strictEqual(made.byId['fruit-result'].children.length, 0);
  assert.match(made.byId['fruit-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachFruitUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'fruit-card');
});
