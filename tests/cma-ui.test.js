'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../cma-ui.js');
}
if (!ui) ui = globalThis.DaymarkCmaUi;

let logic;
if (typeof require === 'function') {
  logic = require('../cma-logic.js');
}
if (!logic) logic = globalThis.DaymarkCma;

// The default fixture renders: title/total line, two artwork lines, two
// artwork links, the Cleveland Museum of Art source link = 6 result children.
const HAPPY_CHILDREN = 6;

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
  info: {
    total: 18,
    parameters: { skip: 0, limit: 2, q: 'monet', has_image: '1' }
  },
  data: [
    {
      id: 135382,
      accession_number: '1958.39',
      share_license_status: 'CC0',
      tombstone: 'The Red Kerchief, c. 1868-73. Claude Monet. Oil on fabric.',
      title: 'The Red Kerchief',
      creation_date: 'c. 1868-73',
      culture: ['France'],
      technique: 'oil on fabric',
      type: 'Painting',
      creators: [{ description: 'Claude Monet (French, 1840-1926)' }],
      images: {
        web: { url: 'https://openaccess-cdn.clevelandart.org/1958.39/1958.39_web.jpg' }
      }
    },
    {
      id: 110432,
      accession_number: '2013.220',
      share_license_status: 'CC0',
      title: 'Water Lilies (Nymphéas)',
      creation_date: 'c. 1915-1926',
      culture: [],
      technique: 'oil on canvas',
      type: 'Painting',
      creators: [],
      images: {}
    }
  ]
});

function stubApi() {
  return {
    normalizesQuery: logic.normalizesQuery,
    formatsCount: logic.formatsCount,
    // The real logic pipeline (build url, fetch, bounded read, parse) so the
    // injected fetch in makeEnv is actually exercised end to end.
    fetchesArtworks: (fetch, query) => logic.fetchesArtworks(fetch, query),
    classifiesError: logic.classifiesError,
    endpoint: logic.endpoint,
    artworkPagePrefix: logic.artworkPagePrefix,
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
    cmaApi: opts.api || stubApi(),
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

test('ensureCard: creates the stateless museum art card with input and buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'cma-card');
  assert.strictEqual(made.byId['cma-card'], card);
  assert.ok(made.byId['cma-query'], 'the search input must exist');
  assert.strictEqual(made.byId['cma-query'].getAttribute('type'), 'text');
  assert.strictEqual(made.byId['cma-query'].getAttribute('maxlength'), '80');
  assert.ok(made.byId['cma-show'], 'the show button must exist');
  assert.strictEqual(made.byId['cma-show'].getAttribute('type'), 'submit');
  assert.ok(made.byId['cma-clear'], 'the clear button must exist');
  const heading = made.byId['cma-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
  const status = made.byId['cma-status'];
  assert.ok(status, 'the status line must exist');
  assert.match(status.textContent, /Nothing is saved/);
});

test('ensureCard: inserts after the free classics card anchor when present', () => {
  const made = makeDoc([]);
  const gutenberg = made.doc.createElement('aside');
  gutenberg.id = 'gutenberg-card';
  made.doc.body.appendChild(gutenberg);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const cmaIndex = siblings.findIndex((c) => c.id === 'cma-card');
  assert.strictEqual(cmaIndex, 1);
});

test('onShow: renders the matching artworks and the honest status line', async () => {
  const made = makeDoc([]);
  const handle = ui.attachCmaUi(makeEnv(made.doc));
  made.byId['cma-query'].value = 'monet';
  await handle.onShow();
  const texts = made.byId['cma-result'].children.map((c) => c.textContent);
  assert.strictEqual(made.byId['cma-result'].children.length, HAPPY_CHILDREN);
  assert.ok(texts.some((t) => t.indexOf('"monet" · 18 matching artworks') === 0));
  assert.ok(texts.some((t) => t.indexOf('The Red Kerchief') === 0
    && t.indexOf('Claude Monet (French, 1840-1926)') !== -1
    && t.indexOf('c. 1868-73') !== -1
    && t.indexOf('Painting') !== -1
    && t.indexOf('oil on fabric') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Water Lilies') === 0));
  const links = made.byId['cma-result'].children
    .filter((c) => c.getAttribute && c.getAttribute('href'));
  assert.ok(links.some((l) => l.getAttribute('href') === 'https://www.clevelandart.org/art/1958.39'));
  assert.ok(texts.some((t) => t.indexOf('Cleveland Museum of Art Open Access API') !== -1));
  assert.match(made.byId['cma-status'].textContent, /nothing saved/);
});

test('onShow: refuses dirty search words without calling fetch', async () => {
  const made = makeDoc([]);
  let fetchCalls = 0;
  const env = makeEnv(made.doc);
  env.fetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  const handle = ui.attachCmaUi(env);
  made.byId['cma-query'].value = 'War & Peace';
  await handle.onShow();
  assert.strictEqual(fetchCalls, 0);
  assert.match(made.byId['cma-status'].textContent, /1-60 letters/);
});

test('onShow: reports a no-matches search honestly', async () => {
  const made = makeDoc([]);
  const emptyPayload = JSON.stringify({ info: { total: 0, parameters: {} }, data: [] });
  const env = makeEnv(made.doc, { payload: emptyPayload });
  const handle = ui.attachCmaUi(env);
  made.byId['cma-query'].value = 'zzzqqq';
  await handle.onShow();
  const texts = made.byId['cma-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('No matching artworks were found') !== -1));
});

test('onShow: reports non-CC0 drops honestly', async () => {
  const made = makeDoc([]);
  const payload = JSON.stringify({
    info: { total: 2, parameters: {} },
    data: [
      {
        id: 135382,
        accession_number: '1958.39',
        share_license_status: 'CC0',
        title: 'The Red Kerchief',
        creators: [],
        images: {}
      },
      {
        id: 999,
        accession_number: '111.22',
        share_license_status: 'Copyright',
        title: 'Restricted Work',
        creators: [],
        images: {}
      }
    ]
  });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachCmaUi(env);
  made.byId['cma-query'].value = 'monet';
  await handle.onShow();
  const texts = made.byId['cma-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Dropped 1 results that are not CC0-licensed') !== -1));
});

test('onShow: caps the rendered artworks at five with the honest omitted line', async () => {
  const made = makeDoc([]);
  const artworks = [];
  for (let i = 1; i <= 7; i += 1) {
    artworks.push({
      id: i,
      accession_number: '2013.' + String(i),
      share_license_status: 'CC0',
      title: 'Artwork ' + String(i),
      creation_date: 'c. 1900',
      culture: ['France'],
      technique: 'oil on canvas',
      type: 'Painting',
      creators: [{ description: 'Artist, A.' }],
      images: {}
    });
  }
  const payload = JSON.stringify({ info: { total: 7, parameters: {} }, data: artworks });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachCmaUi(env);
  made.byId['cma-query'].value = 'art';
  await handle.onShow();
  const texts = made.byId['cma-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Showing the first 5 of 7 CC0 matches') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Artwork 5 ·') !== -1), 'the fifth artwork renders');
  assert.ok(!texts.some((t) => t.indexOf('Artwork 6 ·') !== -1), 'the sixth artwork is omitted');
});

test('onShow: surfaces the friendly error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachCmaUi(env);
  made.byId['cma-query'].value = 'monet';
  await handle.onShow();
  assert.match(made.byId['cma-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['cma-result'].children.length, 0);
});

test('onShow: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachCmaUi(env);
  made.byId['cma-query'].value = 'monet';
  await handle.onShow();
  assert.match(made.byId['cma-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachCmaUi(env);
  made.byId['cma-query'].value = 'monet';
  const first = handle.onShow();
  const second = handle.onShow();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachCmaUi(makeEnv(made.doc));
  made.byId['cma-query'].value = 'monet';
  await handle.onShow();
  await handle.onClear();
  assert.strictEqual(made.byId['cma-result'].children.length, 0);
  assert.match(made.byId['cma-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachCmaUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'cma-card');
});
