'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../epic-ui.js');
}
if (!ui) ui = globalThis.DaymarkEpicUi;

let logic;
if (typeof require === 'function') {
  logic = require('../epic-logic.js');
}
if (!logic) logic = globalThis.DaymarkEpic;

// The default fixture renders: title + caption + camera position + image
// + source link = 5 result children.
const HAPPY_CHILDREN = 5;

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

const HAPPY_IDENTIFIER = '20261218002713';
const DEFAULT_PAYLOAD = JSON.stringify([
  {
    identifier: HAPPY_IDENTIFIER,
    caption: 'This image was taken by NASA EPIC onboard the NOAA DSCOVR spacecraft',
    image: 'epic_1b_' + HAPPY_IDENTIFIER,
    version: '04',
    centroid_coordinates: { lat: -28.54248, lon: 175.209961 },
    date: '2026-12-18 00:22:24'
  }
]);

function stubApi(options) {
  const opts = options || {};
  return {
    // The real logic pipeline (pinned url, bounded read, parse) so the
    // injected fetch in makeEnv is actually exercised end to end.
    fetchesEpic: (fetch) => logic.fetchesEpic(fetch),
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
    epicApi: opts.api || stubApi({}),
    fetch: opts.fetch,
    now: () => '2026-12-21T08:00:00.000Z'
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

test('ensureCard: creates the stateless Earth card with show and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'epic-card');
  assert.equal(made.byId['epic-heading'].textContent, 'Earth spotlight');
  assert.equal(made.byId['epic-refresh'].textContent, 'Show Earth');
  assert.equal(made.byId['epic-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the Fruit card when present', () => {
  const made = makeDoc([]);
  const fruitCard = made.doc.createElement('aside');
  fruitCard.id = 'fruit-card';
  made.doc.body.appendChild(fruitCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the epic card follows the fruit card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders the latest observation honestly with image and source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachEpicUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['epic-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['epic-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('2026-12-18 00:22') !== -1), 'the observation time is rendered');
  assert.ok(texts.some((t) => t.indexOf('DSCOVR') !== -1), 'the caption is rendered');
  assert.ok(texts.some((t) => t.indexOf('28.5\u00b0S') !== -1), 'the southern latitude is rendered');
  assert.ok(texts.some((t) => t.indexOf('175.2\u00b0E') !== -1), 'the eastern longitude is rendered');
  const link = made.byId['epic-result'].children.filter((c) => c.tagName === 'A')[0];
  assert.ok(link, 'the source link is rendered');
  assert.equal(link.getAttribute('href'), 'https://epic.gsfc.nasa.gov/');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  const image = made.byId['epic-image'];
  assert.ok(image, 'the Earth image is rendered');
  assert.equal(image.getAttribute('loading'), 'lazy');
  assert.equal(image.getAttribute('referrerpolicy'), 'no-referrer');
  assert.ok(typeof image.listeners.error === 'function', 'the image failure path is wired');
  assert.match(made.byId['epic-status'].textContent, /nothing saved/);
});

test('onRefresh: hits only the pinned keyless NASA EPIC metadata endpoint', async () => {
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
  const handle = ui.attachEpicUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://epic.gsfc.nasa.gov/api/natural');
});

test('onRefresh: pins the rendered image to the NASA EPIC archive host', async () => {
  const made = makeDoc([]);
  const handle = ui.attachEpicUi(makeEnv(made.doc));
  await handle.onRefresh();
  const image = made.byId['epic-image'];
  const src = image.getAttribute('src');
  assert.ok(src.indexOf('https://epic.gsfc.nasa.gov/archive/natural/') === 0,
    'the image src is pinned to the NASA EPIC archive host');
  assert.ok(/\/natural\/2026\/12\/18\/jpg\/epic_1b_20261218002713\.jpg$/.test(src),
    'the image src follows the official NASA EPIC archive schema');
  assert.ok(src.length <= logic.maxImageLinkChars, 'the image src stays bounded');
});

test('onRefresh: reports missing optional data honestly', async () => {
  const made = makeDoc([]);
  const payload = JSON.stringify([
    {
      identifier: HAPPY_IDENTIFIER,
      image: 'epic_1b_' + HAPPY_IDENTIFIER,
      date: '2026-12-18 00:22:24'
    }
  ]);
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachEpicUi(env);
  await handle.onRefresh();
  const texts = made.byId['epic-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Caption not reported') !== -1), 'a missing caption is honest');
  assert.ok(texts.some((t) => t.indexOf('Camera position not reported') !== -1), 'a missing camera position is honest');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachEpicUi(env);
  await handle.onRefresh();
  assert.match(made.byId['epic-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['epic-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachEpicUi(env);
  await handle.onRefresh();
  assert.match(made.byId['epic-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachEpicUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachEpicUi(makeEnv(made.doc));
  await handle.onRefresh();
  await handle.onClear();
  assert.strictEqual(made.byId['epic-result'].children.length, 0);
  assert.match(made.byId['epic-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachEpicUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'epic-card');
});
