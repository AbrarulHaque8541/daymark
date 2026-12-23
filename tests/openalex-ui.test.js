'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../openalex-ui.js');
}
if (!ui) ui = globalThis.DaymarkOpenAlexUi;

let logic;
if (typeof require === 'function') {
  logic = require('../openalex-logic.js');
}
if (!logic) logic = globalThis.DaymarkOpenAlex;

// The happy fixture renders: title + count line + two works with a doi link
// each (4 lines per work) + source link = 11 result children.
const HAPPY_CHILDREN = 11;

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

function daymarkWork(idNum, date) {
  return {
    id: 'https://openalex.org/W' + idNum,
    doi: 'https://doi.org/10.1000/daymark.' + idNum,
    title: 'A field study of daymark navigation aids',
    publication_date: date,
    cited_by_count: 5,
    open_access: { is_oa: true, oa_status: 'gold' },
    authorships: [
      { author: { display_name: 'Ada Lovelace' } },
      { author: { display_name: 'Grace Hopper' } }
    ],
    primary_location: { source: { display_name: 'Journal of Daymark Studies' } }
  };
}

const RESULTS_ENVELOPE = JSON.stringify({ results: [daymarkWork(1001, '2026-12-21'), daymarkWork(1002, '2026-12-22')] });
const EMPTY_ENVELOPE = JSON.stringify({ results: [] });

function makeEnv(doc, options) {
  const opts = options || {};
  const payloadText = opts.payload === undefined ? RESULTS_ENVELOPE : opts.payload;
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so
    // the card must never fall through to it in tests.
    window: {},
    openalexApi: opts.api || {
      fetchesFreshResearch: (fetch) => logic.fetchesFreshResearch(fetch),
      classifiesError: logic.classifiesError
    },
    fetch: opts.fetch,
    now: () => '2026-12-23T08:00:00.000Z'
  };
  if (opts.fetch === undefined) {
    let fetchCount = 0;
    env.fetch = () => {
      fetchCount += 1;
      let servedThisBody = false;
      return Promise.resolve({
        ok: true,
        status: 200,
        body: {
          getReader() {
            return {
              read() {
                if (servedThisBody) return Promise.resolve({ done: true, value: undefined });
                servedThisBody = true;
                const bytes = new TextEncoder().encode(payloadText);
                return Promise.resolve({ done: false, value: bytes });
              }
            };
          },
          cancel() { return Promise.resolve(); }
        }
      });
    };
  }
  return env;
}

test('ensureCard: creates the stateless openalex card with load and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'openalex-card');
  assert.equal(made.byId['openalex-heading'].textContent, 'Fresh open-access research');
  assert.equal(made.byId['openalex-refresh'].textContent, 'Load research');
  assert.equal(made.byId['openalex-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the bundesliga card when present', () => {
  const made = makeDoc([]);
  const bundesligaCard = made.doc.createElement('aside');
  bundesligaCard.id = 'bundesliga-card';
  made.doc.body.appendChild(bundesligaCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the openalex card follows the bundesliga card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders the freshest works honestly with doi links and source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachOpenAlexUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['openalex-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['openalex-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Fresh open-access research') !== -1), 'the title is rendered');
  assert.ok(texts.some((t) => t.indexOf('2 verified works received') !== -1), 'the honest count is rendered');
  assert.ok(texts.some((t) => t.indexOf('Ada Lovelace; Grace Hopper') !== -1), 'the authors are rendered');
  assert.ok(texts.some((t) => t.indexOf('Journal of Daymark Studies') !== -1), 'the venue is rendered');
  assert.ok(texts.some((t) => t.indexOf('cited 5 times') !== -1), 'the citation count is rendered');
  const links = made.byId['openalex-result'].children.filter((c) => c.tagName === 'A');
  assert.equal(links.length, 3, 'two doi links plus the source link');
  assert.equal(links[0].getAttribute('href'), 'https://doi.org/10.1000/daymark.1002', 'the newest work leads');
  assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');
  assert.equal(links[2].getAttribute('href'), 'https://openalex.org');
  assert.match(made.byId['openalex-status'].textContent, /nothing saved/);
});

test('onRefresh: hits only the pinned keyless endpoint', async () => {
  const made = makeDoc([]);
  const seenUrls = [];
  const env = makeEnv(made.doc);
  const responder = env.fetch;
  env.fetch = (url, init) => {
    seenUrls.push(url);
    return responder(url, init);
  };
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrls.length, 1);
  assert.ok(seenUrls[0].lastIndexOf('https://api.openalex.org/works?', 0) === 0);
});

test('onRefresh: renders an empty result set honestly', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: EMPTY_ENVELOPE });
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  const texts = made.byId['openalex-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('No open-access works were returned') !== -1), 'an empty index answer is honest');
});

test('onRefresh: reports dropped counts honestly', async () => {
  const made = makeDoc([]);
  const dirty = daymarkWork(3001, '2026-12-21');
  dirty.id = 'https://openalex.org/X3001';
  const payload = JSON.stringify({ results: [dirty, daymarkWork(3002, '2026-12-22')] });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  const texts = made.byId['openalex-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Dropped 1 malformed entry') !== -1), 'the dropped count is honest');
});

test('onRefresh: truncates an oversized title honestly', async () => {
  const made = makeDoc([]);
  const long = daymarkWork(4001, '2026-12-21');
  long.title = 'A'.repeat(300);
  const payload = JSON.stringify({ results: [long] });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  const texts = made.byId['openalex-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t === 'A'.repeat(117) + '...'), 'the long title is truncated with an honest ellipsis');
});

test('onRefresh: reports a missing author list honestly', async () => {
  const made = makeDoc([]);
  const sparse = daymarkWork(5001, '2026-12-21');
  sparse.authorships = null;
  sparse.venueCover = undefined;
  const payload = JSON.stringify({ results: [sparse] });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  const texts = made.byId['openalex-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Author list not reported by the API') !== -1),
    'a missing author list is honest');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  assert.match(made.byId['openalex-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['openalex-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  assert.match(made.byId['openalex-status'].textContent, /fetch is unavailable/);
});

test('onRefresh: reports a missing api module instead of crashing', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { api: { classifiesError: logic.classifiesError } });
  const handle = ui.attachOpenAlexUi(env);
  await handle.onRefresh();
  assert.match(made.byId['openalex-status'].textContent, /unavailable in this environment/);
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
  const handle = ui.attachOpenAlexUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1, 'the busy guard collapses concurrent loads into one request');
});

test('onClear: empties the result and asks for a new load', async () => {
  const made = makeDoc([]);
  const handle = ui.attachOpenAlexUi(makeEnv(made.doc));
  await handle.onRefresh();
  handle.onClear();
  assert.strictEqual(made.byId['openalex-result'].children.length, 0);
  assert.match(made.byId['openalex-status'].textContent, /Cleared/);
});

test('the openalex card is text-only: no images from any host', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');
  const uiSource = fs.readFileSync(path.join(rootDir, 'openalex-ui.js'), 'utf8');
  assert.ok(uiSource.indexOf('<img') === -1, 'no img markup in openalex-ui.js');
  assert.ok(uiSource.indexOf("createElement('img')") === -1, 'no img elements in openalex-ui.js');
});

test('the openalex modules never persist anything on the device', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');
  for (const source of [fs.readFileSync(path.join(rootDir, 'openalex-logic.js'), 'utf8'), fs.readFileSync(path.join(rootDir, 'openalex-ui.js'), 'utf8')]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the openalex modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the openalex modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the openalex modules');
  }
});
