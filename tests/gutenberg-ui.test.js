'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../gutenberg-ui.js');
}
if (!ui) ui = globalThis.DaymarkGutenbergUi;

let logic;
if (typeof require === 'function') {
  logic = require('../gutenberg-logic.js');
}
if (!logic) logic = globalThis.DaymarkGutenberg;

// The default fixture renders: title/total line, two book lines, one cover img,
// two book links, the Project Gutenberg source link = 7 result children.
const HAPPY_CHILDREN = 7;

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
  count: 209,
  next: 'https://gutendex.com/books/?search=sherlock&page=2&languages=en&sort=popular',
  previous: null,
  results: [
    {
      id: 1661,
      title: 'The Adventures of Sherlock Holmes',
      authors: [{ name: 'Doyle, Arthur Conan', birth_year: 1859, death_year: 1930 }],
      subjects: ['Mystery fiction'],
      bookshelves: ['Detective Fiction'],
      languages: ['en'],
      copyright: false,
      media_type: 'Text',
      formats: {
        'image/jpeg': 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg',
        'text/plain; charset=utf-8': 'https://www.gutenberg.org/ebooks/1661.txt.utf-8'
      },
      download_count: 91000
    },
    {
      id: 108,
      title: 'A Modest Proposal',
      authors: [{ name: 'Swift, Jonathan', birth_year: 1667, death_year: 1745 }],
      subjects: ['Political satire, English'],
      bookshelves: ['Harvard Classics'],
      languages: ['en'],
      copyright: false,
      media_type: 'Text',
      formats: {
        'text/plain; charset=utf-8': 'https://www.gutenberg.org/ebooks/108.txt.utf-8'
      },
      download_count: 12000
    }
  ]
});

function stubApi() {
  return {
    normalizesQuery: logic.normalizesQuery,
    formatsCount: logic.formatsCount,
    // The real logic pipeline (build url, fetch, bounded read, parse) so the
    // injected fetch in makeEnv is actually exercised end to end.
    fetchesBooks: (fetch, query) => logic.fetchesBooks(fetch, query),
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
    gutenbergApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-16T12:00:00.000Z'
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

test('ensureCard: creates the stateless free classics card with input and buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'gutenberg-card');
  assert.strictEqual(made.byId['gutenberg-card'], card);
  assert.ok(made.byId['gutenberg-query'], 'the search input must exist');
  assert.strictEqual(made.byId['gutenberg-query'].getAttribute('type'), 'text');
  assert.strictEqual(made.byId['gutenberg-query'].getAttribute('maxlength'), '80');
  assert.ok(made.byId['gutenberg-show'], 'the show button must exist');
  assert.strictEqual(made.byId['gutenberg-show'].getAttribute('type'), 'submit');
  assert.ok(made.byId['gutenberg-clear'], 'the clear button must exist');
  const heading = made.byId['gutenberg-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
  const status = made.byId['gutenberg-status'];
  assert.ok(status, 'the status line must exist');
  assert.match(status.textContent, /Nothing is saved/);
});

test('ensureCard: inserts after the World Bank card anchor when present', () => {
  const made = makeDoc([]);
  const worldbank = made.doc.createElement('aside');
  worldbank.id = 'worldbank-card';
  made.doc.body.appendChild(worldbank);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const gutenbergIndex = siblings.findIndex((c) => c.id === 'gutenberg-card');
  assert.strictEqual(gutenbergIndex, 1);
});

test('onShow: renders the matching books and the honest status line', async () => {
  const made = makeDoc([]);
  const handle = ui.attachGutenbergUi(makeEnv(made.doc));
  made.byId['gutenberg-query'].value = 'sherlock';
  await handle.onShow();
  const texts = made.byId['gutenberg-result'].children.map((c) => c.textContent);
  assert.strictEqual(made.byId['gutenberg-result'].children.length, HAPPY_CHILDREN);
  assert.ok(texts.some((t) => t.indexOf('"sherlock" · 209 matching books') === 0));
  assert.ok(texts.some((t) => t.indexOf('The Adventures of Sherlock Holmes') === 0
    && t.indexOf('Doyle, Arthur Conan (1859-1930)') !== -1
    && t.indexOf('91,000 downloads') !== -1));
  assert.ok(texts.some((t) => t.indexOf('A Modest Proposal') === 0));
  const links = made.byId['gutenberg-result'].children
    .filter((c) => c.getAttribute && c.getAttribute('href'));
  assert.ok(links.some((l) => l.getAttribute('href') === 'https://www.gutenberg.org/ebooks/1661'));
  const covers = made.byId['gutenberg-result'].children
    .filter((c) => c.tagName === 'IMG' && c.getAttribute('src'));
  assert.ok(covers.some((img) => img.getAttribute('src') === 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg'), 'pinned cover thumbnail is rendered');
  assert.ok(texts.some((t) => t.indexOf('Gutendex catalog') !== -1));
  assert.match(made.byId['gutenberg-status'].textContent, /nothing saved/);
});

test('onShow: refuses dirty search words without calling fetch', async () => {
  const made = makeDoc([]);
  let fetchCalls = 0;
  const env = makeEnv(made.doc);
  env.fetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  const handle = ui.attachGutenbergUi(env);
  made.byId['gutenberg-query'].value = 'War & Peace';
  await handle.onShow();
  assert.strictEqual(fetchCalls, 0);
  assert.match(made.byId['gutenberg-status'].textContent, /1-60 letters/);
});

test('onShow: reports a no-matches search honestly', async () => {
  const made = makeDoc([]);
  const emptyPayload = JSON.stringify({ count: 0, next: null, previous: null, results: [] });
  const env = makeEnv(made.doc, { payload: emptyPayload });
  const handle = ui.attachGutenbergUi(env);
  made.byId['gutenberg-query'].value = 'zzzqqq';
  await handle.onShow();
  const texts = made.byId['gutenberg-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('No matching books were found') !== -1));
});

test('onShow: caps the rendered books at five with the honest omitted line', async () => {
  const made = makeDoc([]);
  const books = [];
  for (let i = 1; i <= 7; i += 1) {
    books.push({
      id: i,
      title: 'Book ' + String(i),
      authors: [{ name: 'Author, A.', birth_year: 1800, death_year: 1880 }],
      subjects: [],
      bookshelves: [],
      languages: ['en'],
      copyright: false,
      media_type: 'Text',
      formats: {},
      download_count: 100 * i
    });
  }
  const payload = JSON.stringify({ count: 7, next: null, previous: null, results: books });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachGutenbergUi(env);
  made.byId['gutenberg-query'].value = 'classics';
  await handle.onShow();
  const texts = made.byId['gutenberg-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Showing the most downloaded 5 of 7') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Book 5 ·') !== -1), 'the fifth book renders');
  assert.ok(!texts.some((t) => t.indexOf('Book 6 ·') !== -1), 'the sixth book is omitted');
});

test('onShow: surfaces the friendly error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachGutenbergUi(env);
  made.byId['gutenberg-query'].value = 'sherlock';
  await handle.onShow();
  assert.match(made.byId['gutenberg-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['gutenberg-result'].children.length, 0);
});

test('onShow: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachGutenbergUi(env);
  made.byId['gutenberg-query'].value = 'sherlock';
  await handle.onShow();
  assert.match(made.byId['gutenberg-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachGutenbergUi(env);
  made.byId['gutenberg-query'].value = 'sherlock';
  const first = handle.onShow();
  const second = handle.onShow();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachGutenbergUi(makeEnv(made.doc));
  made.byId['gutenberg-query'].value = 'sherlock';
  await handle.onShow();
  await handle.onClear();
  assert.strictEqual(made.byId['gutenberg-result'].children.length, 0);
  assert.match(made.byId['gutenberg-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachGutenbergUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'gutenberg-card');
});
