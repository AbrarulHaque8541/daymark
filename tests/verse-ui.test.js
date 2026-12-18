'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../verse-ui.js');
}
if (!ui) ui = globalThis.DaymarkVerseUi;

let logic;
if (typeof require === 'function') {
  logic = require('../verse-logic.js');
}
if (!logic) logic = globalThis.DaymarkVerse;

// The default fixture renders: reference + book/verse meta + text +
// translation meta + source link = 5 result children.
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

const DEFAULT_VERSE = {
  book_id: 'JHN',
  book_name: 'John',
  chapter: 3,
  verse: 16,
  text: 'For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.'
};
const DEFAULT_PAYLOAD = JSON.stringify({
  reference: 'John 3:16',
  verses: [DEFAULT_VERSE],
  translation_id: 'kjv',
  translation_name: 'King James Version',
  translation_note: 'Public Domain'
});
const MULTI_PAYLOAD = JSON.stringify({
  reference: 'Psalms 23:1-2',
  verses: [
    { book_id: 'PSA', book_name: 'Psalms', chapter: 23, verse: 1, text: 'The LORD is my shepherd; I shall not want.' },
    { book_id: 'PSA', book_name: 'Psalms', chapter: 23, verse: 2, text: 'He maketh me to lie down in green pastures.' }
  ],
  translation_id: 'kjv',
  translation_name: 'King James Version'
});

function stubApi() {
  return {
    // The real logic pipeline (sanitize, build url, fetch, bounded read,
    // parse) so the injected fetch in makeEnv is actually exercised end
    // to end.
    sanitizesQuery: logic.sanitizesQuery,
    fetchesPassage: (fetch, reference, translationId) => logic.fetchesPassage(fetch, reference, translationId),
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
    verseApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-18T12:00:00.000Z'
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

test('ensureCard: creates the stateless verse card with input, select and buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'verse-card');
  assert.strictEqual(made.byId['verse-card'], card);
  const input = made.byId['verse-reference'];
  assert.ok(input, 'the reference input must exist');
  assert.strictEqual(input.getAttribute('maxlength'), '60');
  assert.strictEqual(input.getAttribute('type'), 'text');
  const select = made.byId['verse-translation'];
  assert.ok(select, 'the translation select must exist');
  assert.strictEqual(select.children.length, 3, 'exactly the three whitelisted translations');
  assert.strictEqual(select.children[0].getAttribute('value'), 'web');
  assert.strictEqual(select.children[1].getAttribute('value'), 'kjv');
  assert.strictEqual(select.children[2].getAttribute('value'), 'bbe');
  assert.ok(made.byId['verse-search'], 'the search button must exist');
  assert.strictEqual(made.byId['verse-search'].getAttribute('type'), 'submit');
  assert.strictEqual(made.byId['verse-search'].textContent, 'Look up passage');
  assert.ok(made.byId['verse-clear'], 'the clear button must exist');
  const heading = made.byId['verse-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
  const status = made.byId['verse-status'];
  assert.ok(status, 'the status line must exist');
  assert.match(status.textContent, /Nothing is saved/);
});

test('ensureCard: inserts after the album spotlight card anchor when present', () => {
  const made = makeDoc([]);
  const music = made.doc.createElement('aside');
  music.id = 'music-card';
  made.doc.body.appendChild(music);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const verseIndex = siblings.findIndex((c) => c.id === 'verse-card');
  assert.strictEqual(verseIndex, 1);
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.filter((c) => c.id === 'verse-card').length, 1);
});

test('onSearch: refuses a dirty reference before any network call', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  let fetchCalls = 0;
  env.fetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'bad\nref';
  await handle.onSearch();
  assert.match(made.byId['verse-status'].textContent, /1-60 character passage reference/);
  assert.strictEqual(fetchCalls, 0, 'no fetch may happen for a refused reference');
  assert.strictEqual(made.byId['verse-result'].children.length, 0);
});

test('onSearch: renders the reference, verses and translation honestly', async () => {
  const made = makeDoc([]);
  const handle = ui.attachVerseUi(makeEnv(made.doc));
  made.byId['verse-reference'].value = 'john 3:16';
  made.byId['verse-translation'].value = 'kjv';
  await handle.onSearch();
  const result = made.byId['verse-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const texts = result.children.map((c) => c.textContent);
  assert.strictEqual(texts[0], 'John 3:16', 'the reference line renders first');
  assert.ok(texts.some((t) => t === 'John 3:16'), 'the reference must be rendered');
  assert.ok(texts.some((t) => t.indexOf('For God so loved the world') !== -1), 'the verse text must be rendered');
  assert.ok(texts.some((t) => t.indexOf('King James Version') !== -1), 'the translation must be named');
  assert.ok(texts.some((t) => t.indexOf('bible-api.com') !== -1), 'the source link text must be rendered');
  assert.match(made.byId['verse-status'].textContent, /nothing saved/);
});

test('onSearch: the request URL is the pinned encoded shape with the selected translation', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  let seenUrl = '';
  env.fetch = (url) => { seenUrl = url; return Promise.resolve({ ok: true, status: 200, body: { getReader() { return { read: () => Promise.resolve({ done: true, value: undefined }) }; }, cancel: () => Promise.resolve() } }); };
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'psalm 23:1-2';
  made.byId['verse-translation'].value = 'bbe';
  await handle.onSearch();
  assert.strictEqual(seenUrl, 'https://bible-api.com/psalm%2023%3A1-2?translation=bbe');
});

test('onSearch: renders every verse of a multi-verse passage in order', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: MULTI_PAYLOAD });
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'psalm 23:1-2';
  await handle.onSearch();
  const texts = made.byId['verse-result'].children.map((c) => c.textContent);
  const first = texts.indexOf('Psalms 23:1');
  const second = texts.indexOf('Psalms 23:2');
  assert.ok(first !== -1 && second !== -1, 'both verse markers must render');
  assert.ok(first < second, 'verses render in passage order');
  assert.ok(texts.some((t) => t.indexOf('my shepherd') !== -1));
  assert.ok(texts.some((t) => t.indexOf('green pastures') !== -1));
});

test('onSearch: degrades a missing translation note without rejecting', async () => {
  const made = makeDoc([]);
  const payload = JSON.stringify({
    reference: 'John 1:1',
    verses: [{ book_id: 'JHN', book_name: 'John', chapter: 1, verse: 1, text: 'In the beginning was the Word.' }],
    translation_id: 'bbe',
    translation_name: 'Bible in Basic English'
  });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'john 1:1';
  await handle.onSearch();
  const texts = made.byId['verse-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Bible in Basic English') !== -1), 'the translation still renders');
  assert.match(made.byId['verse-status'].textContent, /nothing saved/);
});

test('onSearch: surfaces the friendly not-found error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 404, body: null });
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'notabook 999';
  await handle.onSearch();
  assert.match(made.byId['verse-status'].textContent, /could not be found/);
  assert.strictEqual(made.byId['verse-result'].children.length, 0);
});

test('onSearch: surfaces a server problem honestly', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'john 3:16';
  await handle.onSearch();
  assert.match(made.byId['verse-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['verse-result'].children.length, 0);
});

test('onSearch: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'john 3:16';
  await handle.onSearch();
  assert.match(made.byId['verse-status'].textContent, /fetch is unavailable/);
});

test('onSearch: guards against concurrent submissions', async () => {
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
  const handle = ui.attachVerseUi(env);
  made.byId['verse-reference'].value = 'john 3:16';
  const first = handle.onSearch();
  const second = handle.onSearch();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachVerseUi(makeEnv(made.doc));
  made.byId['verse-reference'].value = 'john 3:16';
  await handle.onSearch();
  await handle.onClear();
  assert.strictEqual(made.byId['verse-result'].children.length, 0);
  assert.match(made.byId['verse-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachVerseUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'verse-card');
});
