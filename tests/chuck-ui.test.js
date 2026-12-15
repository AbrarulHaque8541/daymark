'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../chuck-ui.js');
}
if (!ui) ui = globalThis.DaymarkChuckUi;

let logic;
if (typeof require === 'function') {
  logic = require('../chuck-logic.js');
}
if (!logic) logic = globalThis.DaymarkChuck;

// The default fixture renders: the joke line, the chucknorris.io source
// link = 2 result children.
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

const PARSED_JOKE = "Chuck Norris doesn't need sudo, he just types \"Chuck Norris\" before his commands.";

function stubApi() {
  return {
    // The real logic pipeline (build url, fetch, bounded read, parse) so the
    // injected fetch in makeEnv is actually exercised end to end.
    fetchesJoke: (fetch) => logic.fetchesJoke(fetch),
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
    chuckApi: opts.api || stubApi(),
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
              const payload = JSON.stringify({
                categories: ['dev'],
                created_at: '2020-01-05T13:42:19.324003Z',
                icon_url: 'https://api.chucknorris.io/img/avatar/chuck-norris.png',
                id: 'a1whrz_crhgykfuah1mrmw',
                updated_at: '2020-01-05T13:42:19.324003Z',
                url: 'https://api.chucknorris.io/jokes/a1whrz_crhgykfuah1mrmw',
                value: PARSED_JOKE
              });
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

test('ensureCard: creates the stateless dev joke card with buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'chuck-card');
  assert.strictEqual(made.byId['chuck-card'], card);
  assert.ok(made.byId['chuck-draw'], 'the draw button must exist');
  assert.strictEqual(made.byId['chuck-draw'].getAttribute('type'), 'submit');
  assert.ok(made.byId['chuck-clear'], 'the clear button must exist');
  const heading = made.byId['chuck-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
});

test('ensureCard: inserts after the word explorer card anchor when present', () => {
  const made = makeDoc([]);
  const anchor = made.doc.createElement('aside');
  anchor.id = 'means-like-card';
  made.doc.body.appendChild(anchor);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const chuckIndex = siblings.findIndex((c) => c.id === 'chuck-card');
  assert.strictEqual(chuckIndex, 1);
});

test('onDraw: renders the joke and the honest status line', async () => {
  const made = makeDoc([]);
  const handle = ui.attachChuckUi(makeEnv(made.doc));
  await handle.onDraw();
  const texts = made.byId['chuck-result'].children.map((c) => c.textContent);
  assert.strictEqual(made.byId['chuck-result'].children.length, HAPPY_CHILDREN);
  assert.ok(texts.some((t) => t.indexOf('Chuck Norris doesn') === 0));
  assert.ok(texts.some((t) => t.indexOf('chucknorris.io API') !== -1));
  assert.match(made.byId['chuck-status'].textContent, /nothing saved/);
});

test('onDraw: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachChuckUi(env);
  await handle.onDraw();
  assert.match(made.byId['chuck-status'].textContent, /fetch is unavailable/);
  assert.strictEqual(made.byId['chuck-result'].children.length, 0);
});

test('onDraw: reports a broken api instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  // An api object without the fetch pipeline must be refused before any
  // fetch (the injected env api wins over the global fallback).
  env.chuckApi = {};
  const handle = ui.attachChuckUi(env);
  await handle.onDraw();
  assert.match(made.byId['chuck-status'].textContent, /unavailable in this environment/);
  assert.strictEqual(made.byId['chuck-result'].children.length, 0);
});

test('onDraw: surfaces the friendly error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachChuckUi(env);
  await handle.onDraw();
  assert.match(made.byId['chuck-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['chuck-result'].children.length, 0);
});

test('onDraw: guards against concurrent submissions', async () => {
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
  const handle = ui.attachChuckUi(env);
  const first = handle.onDraw();
  const second = handle.onDraw();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onDraw: renders the honest truncation line when the joke was shortened', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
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
            const payload = JSON.stringify({
              categories: ['dev'],
              id: 'abc',
              url: 'https://api.chucknorris.io/jokes/abc',
              value: 'x'.repeat(logic.maxJokeChars + 20)
            });
            return Promise.resolve({ done: false, value: new TextEncoder().encode(payload) });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  });
  const handle = ui.attachChuckUi(env);
  await handle.onDraw();
  const texts = made.byId['chuck-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('was shortened to fit') !== -1));
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachChuckUi(makeEnv(made.doc));
  await handle.onDraw();
  await handle.onClear();
  assert.strictEqual(made.byId['chuck-result'].children.length, 0);
  assert.match(made.byId['chuck-status'].textContent, /Cleared/);
});
