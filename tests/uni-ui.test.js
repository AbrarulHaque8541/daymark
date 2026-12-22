'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../uni-ui.js');
}
if (!ui) ui = globalThis.DaymarkUniUi;

let logic;
if (typeof require === 'function') {
  logic = require('../uni-logic.js');
}
if (!logic) logic = globalThis.DaymarkUni;

// The default fixture renders: title + count line + 3 entries
// (name + domains + region line each) + source link = 12 result children.
const HAPPY_CHILDREN = 12;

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

const LIST_ENVELOPE = JSON.stringify([
  { name: 'Abo Akademi University', country: 'Finland', alpha_two_code: 'FI', domains: ['abo.fi'], web_pages: ['https://www.abo.fi/'], 'state-province': null },
  { name: 'Central Ostrobothnia University of Applied Sciences', country: 'Finland', alpha_two_code: 'FI', domains: ['cou.fi'], web_pages: ['https://www.cou.fi/'], 'state-province': null },
  { name: 'Diaconia University of Applied Sciences', country: 'Finland', alpha_two_code: 'FI', domains: ['diak.fi'], web_pages: ['https://www.diak.fi/'], 'state-province': 'Uusimaa' }
]);

const SPARSE_ENVELOPE = JSON.stringify([
  { name: 'Sparse University', country: 'Finland', alpha_two_code: 'FI', domains: ['sparse.fi'] }
]);

function makeEnv(doc, options) {
  const opts = options || {};
  const listText = opts.list === undefined ? LIST_ENVELOPE : opts.list;
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so
    // the card must never fall through to it in tests.
    window: {},
    uniApi: opts.api || {
      fetchesUniversities: (fetch, rng) => logic.fetchesUniversities(fetch, rng),
      classifiesError: logic.classifiesError
    },
    rng: opts.rng || (() => 0.1),
    fetch: opts.fetch,
    now: () => '2026-12-22T08:00:00.000Z'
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
                const bytes = new TextEncoder().encode(listText);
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

test('ensureCard: creates the stateless universities card with draw and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'uni-card');
  assert.equal(made.byId['uni-heading'].textContent, 'World universities');
  assert.equal(made.byId['uni-refresh'].textContent, 'Draw a country');
  assert.equal(made.byId['uni-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the spell codex card when present', () => {
  const made = makeDoc([]);
  const dndCard = made.doc.createElement('aside');
  dndCard.id = 'dnd-card';
  made.doc.body.appendChild(dndCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the uni card follows the dnd card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders the drawn list honestly with source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachUniUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['uni-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['uni-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Universities in Finland') !== -1), 'the drawn country is rendered');
  assert.ok(texts.some((t) => t.indexOf('3 verified entries received') !== -1), 'the honest count is rendered');
  assert.ok(texts.some((t) => t.indexOf('Abo Akademi University') !== -1), 'a university name is rendered');
  assert.ok(texts.some((t) => t.indexOf('abo.fi') !== -1), 'the domain is rendered');
  const link = made.byId['uni-result'].children.filter((c) => c.tagName === 'A')[0];
  assert.ok(link, 'the source link is rendered');
  assert.equal(link.getAttribute('href'), 'https://github.com/Hipo/universities');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.match(made.byId['uni-status'].textContent, /nothing saved/);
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
  const handle = ui.attachUniUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://universities.hipolabs.com/search?country=Finland');
});

test('onRefresh: reports missing optional data honestly', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { list: SPARSE_ENVELOPE });
  const handle = ui.attachUniUi(env);
  await handle.onRefresh();
  const texts = made.byId['uni-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Region not reported') !== -1), 'a missing region is honest');
  const textsJoined = texts.join('\n');
  assert.strictEqual(textsJoined.indexOf('Uusimaa'), -1, 'no region text when the API reports none');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachUniUi(env);
  await handle.onRefresh();
  assert.match(made.byId['uni-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['uni-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachUniUi(env);
  await handle.onRefresh();
  assert.match(made.byId['uni-status'].textContent, /fetch is unavailable/);
});

test('onRefresh: reports a missing api module instead of crashing', async () => {
  const made = makeDoc([]);
  // An api object without the draw function must be reported honestly;
  // a null env falls through to the global DaymarkUni fallback, which is
  // present in real Node and browsers, so it is not a valid "missing" case.
  const env = makeEnv(made.doc, { api: { classifiesError: logic.classifiesError } });
  const handle = ui.attachUniUi(env);
  await handle.onRefresh();
  assert.match(made.byId['uni-status'].textContent, /unavailable in this environment/);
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
  const handle = ui.attachUniUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1, 'the busy guard collapses concurrent draws into one request');
});

test('onClear: empties the result and asks for a new draw', async () => {
  const made = makeDoc([]);
  const handle = ui.attachUniUi(makeEnv(made.doc));
  await handle.onRefresh();
  handle.onClear();
  assert.strictEqual(made.byId['uni-result'].children.length, 0);
  assert.match(made.byId['uni-status'].textContent, /Cleared/);
});

test('the uni modules never persist anything on the device', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');
  for (const source of [fs.readFileSync(path.join(rootDir, 'uni-logic.js'), 'utf8'), fs.readFileSync(path.join(rootDir, 'uni-ui.js'), 'utf8')]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the uni modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the uni modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the uni modules');
  }
});
