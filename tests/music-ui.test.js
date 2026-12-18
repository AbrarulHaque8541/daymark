'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../music-ui.js');
}
if (!ui) ui = globalThis.DaymarkMusicUi;

let logic;
if (typeof require === 'function') {
  logic = require('../music-logic.js');
}
if (!logic) logic = globalThis.DaymarkMusic;

// The default fixture renders: the album item (artwork + link + meta)
// and the source link = 2 result children (nothing dropped, nothing omitted).
const HAPPY_CHILDREN = 2;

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

const DEFAULT_ENTRY = {
  wrapperType: 'collection',
  collectionType: 'Album',
  collectionId: 1640343353,
  artistName: 'AURORA',
  collectionName: 'A Different Kind Of Human (Step II)',
  collectionViewUrl: 'https://music.apple.com/us/album/a-different-kind-of-human-step-ii/1640343353?uo=4',
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/cc/2d/69/cc2d69d3-61f2-1c69-159c-898bac81cc14/5056167113911.jpg/100x100bb.jpg',
  collectionExplicitness: 'notExplicit',
  trackCount: 11,
  releaseDate: '2019-06-07T07:00:00Z',
  primaryGenreName: 'Pop'
};
const DEFAULT_PAYLOAD = JSON.stringify({ resultCount: 1, results: [DEFAULT_ENTRY] });
const DIRTY_OPTIONALS_PAYLOAD = JSON.stringify({
  resultCount: 1,
  results: [Object.assign({}, DEFAULT_ENTRY, { releaseDate: 'nope', trackCount: 'many', primaryGenreName: null })]
});

function stubApi() {
  return {
    // The real logic pipeline (sanitize, build url, fetch, bounded read,
    // parse) so the injected fetch in makeEnv is actually exercised end
    // to end.
    maxShown: logic.maxShown,
    sanitizesQuery: logic.sanitizesQuery,
    fetchesAlbums: (fetch, query) => logic.fetchesAlbums(fetch, query),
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
    musicApi: opts.api || stubApi(),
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

test('ensureCard: creates the stateless album card with input and buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'music-card');
  assert.strictEqual(made.byId['music-card'], card);
  const input = made.byId['music-query'];
  assert.ok(input, 'the query input must exist');
  assert.strictEqual(input.getAttribute('maxlength'), '60');
  assert.strictEqual(input.getAttribute('type'), 'text');
  assert.ok(made.byId['music-search'], 'the search button must exist');
  assert.strictEqual(made.byId['music-search'].getAttribute('type'), 'submit');
  assert.strictEqual(made.byId['music-search'].textContent, 'Find albums');
  assert.ok(made.byId['music-clear'], 'the clear button must exist');
  const heading = made.byId['music-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
  const status = made.byId['music-status'];
  assert.ok(status, 'the status line must exist');
  assert.match(status.textContent, /Nothing is saved/);
});

test('ensureCard: inserts after the cat picture card anchor when present', () => {
  const made = makeDoc([]);
  const catpic = made.doc.createElement('aside');
  catpic.id = 'catpic-card';
  made.doc.body.appendChild(catpic);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const musicIndex = siblings.findIndex((c) => c.id === 'music-card');
  assert.strictEqual(musicIndex, 1);
});

test('onSearch: refuses a dirty query before any network call', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  let fetchCalls = 0;
  env.fetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  const handle = ui.attachMusicUi(env);
  made.byId['music-query'].value = 'bad\nquery';
  await handle.onSearch();
  assert.match(made.byId['music-status'].textContent, /letters, numbers or spaces/);
  assert.strictEqual(fetchCalls, 0, 'no fetch may happen for a refused query');
  assert.strictEqual(made.byId['music-result'].children.length, 0);
});

test('onSearch: renders the album artwork, link and facts', async () => {
  const made = makeDoc([]);
  const handle = ui.attachMusicUi(makeEnv(made.doc));
  made.byId['music-query'].value = 'aurora';
  await handle.onSearch();
  const result = made.byId['music-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const item = result.children[0];
  const img = item.children[0];
  assert.strictEqual(img.tagName, 'IMG');
  assert.strictEqual(img.getAttribute('src'), 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/cc/2d/69/cc2d69d3-61f2-1c69-159c-898bac81cc14/5056167113911.jpg/100x100bb.jpg');
  assert.strictEqual(img.getAttribute('loading'), 'lazy');
  assert.strictEqual(img.getAttribute('referrerpolicy'), 'no-referrer');
  assert.strictEqual(img.getAttribute('width'), '100');
  assert.strictEqual(img.getAttribute('height'), '100');
  const link = item.children[1];
  assert.strictEqual(link.tagName, 'A');
  assert.strictEqual(link.getAttribute('href'), 'https://music.apple.com/us/album/a-different-kind-of-human-step-ii/1640343353?uo=4');
  assert.ok(link.textContent.indexOf('A Different Kind Of Human (Step II) · AURORA') === 0);
  const texts = item.children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('2019 · 11 tracks · Pop') !== -1));
  const outer = result.children.map((c) => c.textContent).join(' ');
  assert.ok(outer.indexOf('iTunes Search API') !== -1, 'the source link text must be rendered');
  assert.match(made.byId['music-status'].textContent, /nothing saved/);
});

test('onSearch: degrades honestly when the API omits optional facts', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: DIRTY_OPTIONALS_PAYLOAD });
  const handle = ui.attachMusicUi(env);
  made.byId['music-query'].value = 'aurora';
  await handle.onSearch();
  const item = made.byId['music-result'].children[0];
  const texts = item.children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('year not reported') !== -1), 'a dirty year degrades honestly');
  assert.ok(texts.some((t) => t.indexOf('track count not reported') !== -1), 'a dirty track count degrades honestly');
});

test('onSearch: reports an honest no-match for an empty clean result set', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: JSON.stringify({ resultCount: 0, results: [] }) });
  const handle = ui.attachMusicUi(env);
  made.byId['music-query'].value = 'zzzz';
  await handle.onSearch();
  const result = made.byId['music-result'];
  assert.strictEqual(result.children.length, 1);
  assert.match(result.children[0].textContent, /No clean album matches/);
});

test('onSearch: caps the list at ten and reports the omitted count honestly', async () => {
  const made = makeDoc([]);
  const entries = [];
  for (let i = 0; i < 12; i += 1) {
    entries.push(Object.assign({}, DEFAULT_ENTRY, { collectionId: 1000 + i, collectionName: 'Album ' + i }));
  }
  const env = makeEnv(made.doc, { payload: JSON.stringify({ resultCount: 12, results: entries }) });
  const handle = ui.attachMusicUi(env);
  made.byId['music-query'].value = 'aurora';
  await handle.onSearch();
  const result = made.byId['music-result'];
  // 10 albums + omitted line + source link
  assert.strictEqual(result.children.length, 12);
  assert.match(result.children[10].textContent, /and 2 more clean matches not shown/);
});

test('onSearch: surfaces the friendly error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachMusicUi(env);
  made.byId['music-query'].value = 'aurora';
  await handle.onSearch();
  assert.match(made.byId['music-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['music-result'].children.length, 0);
});

test('onSearch: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachMusicUi(env);
  made.byId['music-query'].value = 'aurora';
  await handle.onSearch();
  assert.match(made.byId['music-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachMusicUi(env);
  made.byId['music-query'].value = 'aurora';
  const first = handle.onSearch();
  const second = handle.onSearch();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachMusicUi(makeEnv(made.doc));
  made.byId['music-query'].value = 'aurora';
  await handle.onSearch();
  await handle.onClear();
  assert.strictEqual(made.byId['music-result'].children.length, 0);
  assert.match(made.byId['music-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachMusicUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'music-card');
});
