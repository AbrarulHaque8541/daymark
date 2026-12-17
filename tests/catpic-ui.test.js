'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../catpic-ui.js');
}
if (!ui) ui = globalThis.DaymarkCatPicUi;

let logic;
if (typeof require === 'function') {
  logic = require('../catpic-logic.js');
}
if (!logic) logic = globalThis.DaymarkCatPic;

// The default fixture renders: the photo, the caption line, the source
// link = 3 result children.
const HAPPY_CHILDREN = 3;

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

const DEFAULT_PAYLOAD = JSON.stringify([{ id: 'eh3', url: 'https://cdn2.thecatapi.com/images/eh3.jpg', width: 500, height: 333 }]);
const DIRTY_DIMS_PAYLOAD = JSON.stringify([{ id: 'eh3', url: 'https://cdn2.thecatapi.com/images/eh3.jpg', width: 'big', height: null }]);

function stubApi() {
  return {
    // The real logic pipeline (build url, fetch, bounded read, parse) so the
    // injected fetch in makeEnv is actually exercised end to end.
    fetchesCatPicture: (fetch) => logic.fetchesCatPicture(fetch),
    classifiesError: logic.classifiesError,
    sourcePageUrl: logic.sourcePageUrl
  };
}

function makeEnv(doc, options) {
  const opts = options || {};
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so the
    // card must never fall through to it in tests. An explicit empty window
    // makes "fetch is unavailable" deterministic in CI and in browsers.
    window: {},
    catpicApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-17T12:00:00.000Z'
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

test('ensureCard: creates the stateless cat picture card with buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'catpic-card');
  assert.strictEqual(made.byId['catpic-card'], card);
  assert.ok(made.byId['catpic-show'], 'the show button must exist');
  assert.strictEqual(made.byId['catpic-show'].getAttribute('type'), 'submit');
  assert.strictEqual(made.byId['catpic-show'].textContent, 'Show me a cat');
  assert.ok(made.byId['catpic-clear'], 'the clear button must exist');
  assert.strictEqual(made.byId['catpic-show'].getAttribute('type'), 'submit');
  const heading = made.byId['catpic-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
  const status = made.byId['catpic-status'];
  assert.ok(status, 'the status line must exist');
  assert.match(status.textContent, /Nothing is saved/);
});

test('ensureCard: inserts after the museum art card anchor when present', () => {
  const made = makeDoc([]);
  const cma = made.doc.createElement('aside');
  cma.id = 'cma-card';
  made.doc.body.appendChild(cma);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const catpicIndex = siblings.findIndex((c) => c.id === 'catpic-card');
  assert.strictEqual(catpicIndex, 1);
});

test('onShow: renders the photo, the caption and the source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachCatPicUi(makeEnv(made.doc));
  await handle.onShow();
  const result = made.byId['catpic-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const img = result.children[0];
  assert.strictEqual(img.tagName, 'IMG');
  assert.strictEqual(img.getAttribute('src'), 'https://cdn2.thecatapi.com/images/eh3.jpg');
  assert.match(img.getAttribute('alt'), /random cat photo/);
  assert.strictEqual(img.getAttribute('loading'), 'lazy');
  assert.strictEqual(img.getAttribute('referrerpolicy'), 'no-referrer');
  assert.strictEqual(img.getAttribute('width'), '500');
  assert.strictEqual(img.getAttribute('height'), '333');
  const texts = result.children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Photo eh3') === 0 && t.indexOf('500x333 px') !== -1));
  const links = result.children.filter((c) => c.getAttribute && c.getAttribute('href'));
  assert.ok(links.some((l) => l.getAttribute('href') === 'https://thecatapi.com/'));
  assert.ok(texts.some((t) => t.indexOf('TheCatAPI (no account, no API key)') !== -1));
  assert.match(made.byId['catpic-status'].textContent, /nothing saved/);
});

test('onShow: degrades honestly when the API omits valid dimensions', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: DIRTY_DIMS_PAYLOAD });
  const handle = ui.attachCatPicUi(env);
  await handle.onShow();
  const result = made.byId['catpic-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const img = result.children[0];
  assert.strictEqual(img.getAttribute('width'), null, 'no width attribute when dimensions are dirty');
  assert.strictEqual(img.getAttribute('height'), null);
  const texts = result.children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('dimensions not reported by the API') !== -1));
});

test('onShow: surfaces the friendly error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachCatPicUi(env);
  await handle.onShow();
  assert.match(made.byId['catpic-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['catpic-result'].children.length, 0);
});

test('onShow: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachCatPicUi(env);
  await handle.onShow();
  assert.match(made.byId['catpic-status'].textContent, /fetch is unavailable/);
});

test('onShow: guards against concurrent submissions', async () => {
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
  const handle = ui.attachCatPicUi(env);
  const first = handle.onShow();
  const second = handle.onShow();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachCatPicUi(makeEnv(made.doc));
  await handle.onShow();
  await handle.onClear();
  assert.strictEqual(made.byId['catpic-result'].children.length, 0);
  assert.match(made.byId['catpic-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachCatPicUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'catpic-card');
});
