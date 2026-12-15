'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../means-like-ui.js');
}
if (!ui) ui = globalThis.DaymarkMeansLikeUi;

let logic;
if (typeof require === 'function') {
  logic = require('../means-like-logic.js');
}
if (!logic) logic = globalThis.DaymarkMeansLike;

// The default fixture renders: count line, two word lines, the Datamuse
// source link = 4 result children.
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

const PARSED = {
  word: 'happy',
  words: [
    { word: 'blessed', score: 51426, tags: ['syn', 'adj'] },
    { word: 'blissful', score: 51426, tags: ['syn', 'adj'] }
  ],
  count: 2,
  shown: 2,
  anyWordTruncated: false
};

function stubApi() {
  return {
    normalizesWord: logic.normalizesWord,
    // The real logic pipeline (build url, fetch, bounded read, parse) so the
    // injected fetch in makeEnv is actually exercised end to end.
    fetchesMeansLike: (fetch, word) => logic.fetchesMeansLike(fetch, word),
    classifiesError: logic.classifiesError,
    endpoint: logic.endpoint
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
    meansLikeApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-15T12:00:00.000Z'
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
              const payload = opts.payload || '[{"word":"blessed","score":51426,"tags":["syn","adj"]},{"word":"blissful","score":51426,"tags":["syn","adj"]}]';
              const bytes = new TextEncoder().encode(payload);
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

test('ensureCard: creates the stateless word explorer card with input and buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'means-like-card');
  assert.strictEqual(made.byId['means-like-card'], card);
  assert.ok(made.byId['means-like-word'], 'the word input must exist');
  assert.strictEqual(made.byId['means-like-word'].getAttribute('maxlength'), '40');
  assert.ok(made.byId['means-like-find'], 'the find button must exist');
  assert.strictEqual(made.byId['means-like-find'].getAttribute('type'), 'submit');
  assert.ok(made.byId['means-like-clear'], 'the clear button must exist');
  const heading = made.byId['means-like-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
});

test('ensureCard: inserts after the rhyme finder card anchor when present', () => {
  const made = makeDoc([]);
  const rhyme = made.doc.createElement('aside');
  rhyme.id = 'rhyme-card';
  made.doc.body.appendChild(rhyme);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const meansLikeIndex = siblings.findIndex((c) => c.id === 'means-like-card');
  assert.strictEqual(meansLikeIndex, 1);
});

test('onFind: renders the similar-word list and the honest status line', async () => {
  const made = makeDoc([]);
  const handle = ui.attachMeansLikeUi(makeEnv(made.doc));
  made.byId['means-like-word'].value = 'happy';
  await handle.onFind();
  const texts = made.byId['means-like-result'].children.map((c) => c.textContent);
  assert.strictEqual(made.byId['means-like-result'].children.length, HAPPY_CHILDREN);
  assert.ok(texts.some((t) => t.indexOf('Words like happy: 2 matches found.') === 0));
  assert.ok(texts.some((t) => t.indexOf('blessed (relevance score 51426') === 0));
  assert.ok(texts.some((t) => t.indexOf('Datamuse API') !== -1));
  assert.match(made.byId['means-like-status'].textContent, /nothing saved/);
});

test('onFind: refuses a dirty word without calling fetch', async () => {
  const made = makeDoc([]);
  let fetchCalls = 0;
  const env = makeEnv(made.doc);
  env.fetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  const handle = ui.attachMeansLikeUi(env);
  made.byId['means-like-word'].value = 'bad word!';
  await handle.onFind();
  assert.strictEqual(fetchCalls, 0);
  assert.match(made.byId['means-like-status'].textContent, /single word/);
});

test('onFind: reports an empty word list honestly', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: '[]' });
  const handle = ui.attachMeansLikeUi(env);
  made.byId['means-like-word'].value = 'zzz';
  await handle.onFind();
  const texts = made.byId['means-like-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Words like zzz: 0 matches found.') === 0));
  assert.ok(texts.some((t) => t.indexOf('No similar words were listed') !== -1));
});

test('onFind: surfaces the friendly error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachMeansLikeUi(env);
  made.byId['means-like-word'].value = 'happy';
  await handle.onFind();
  assert.match(made.byId['means-like-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['means-like-result'].children.length, 0);
});

test('onFind: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachMeansLikeUi(env);
  made.byId['means-like-word'].value = 'happy';
  await handle.onFind();
  assert.match(made.byId['means-like-status'].textContent, /fetch is unavailable/);
});

test('onFind: guards against concurrent submissions', async () => {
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
  const handle = ui.attachMeansLikeUi(env);
  made.byId['means-like-word'].value = 'happy';
  const first = handle.onFind();
  const second = handle.onFind();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachMeansLikeUi(makeEnv(made.doc));
  made.byId['means-like-word'].value = 'happy';
  await handle.onFind();
  await handle.onClear();
  assert.strictEqual(made.byId['means-like-result'].children.length, 0);
  assert.match(made.byId['means-like-status'].textContent, /Cleared/);
});
