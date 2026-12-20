'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../westeros-ui.js');
}
if (!ui) ui = globalThis.DaymarkWesterosUi;

let logic;
if (typeof require === 'function') {
  logic = require('../westeros-logic.js');
}
if (!logic) logic = globalThis.DaymarkWesteros;

// The default fixture renders: name + identity + dates + titles + aliases
// + tv/playedBy meta + source link = 7 result children.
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
  url: 'https://anapioficeandfire.com/api/characters/583',
  name: 'Jon Snow',
  gender: 'Male',
  culture: 'Northmen',
  born: 'In 283 AC',
  died: '',
  titles: ["Lord Commander of the Night's Watch"],
  aliases: ['Lord Snow', "Ned Stark's Bastard", 'The White Wolf'],
  tvSeries: ['Season 1', 'Season 2'],
  playedBy: ['Kit Harington']
});

function stubApi(options) {
  const opts = options || {};
  return {
    // The real logic pipeline (pinned url, draw, bounded read, parse) so
    // the injected fetch in makeEnv is actually exercised end to end.
    fetchesCharacter: (fetch) => logic.fetchesCharacter(fetch, opts.rng || (() => 582 / 2135)),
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
    westerosApi: opts.api || stubApi({ rng: opts.rng }),
    fetch: opts.fetch,
    now: () => '2026-12-20T08:00:00.000Z'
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

test('ensureCard: creates the stateless Westeros card with draw and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'westeros-card');
  assert.equal(made.byId['westeros-heading'].textContent, 'Westeros codex');
  assert.equal(made.byId['westeros-refresh'].textContent, 'Draw a character');
  assert.equal(made.byId['westeros-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the Magic card when present', () => {
  const made = makeDoc([]);
  const magicCard = made.doc.createElement('aside');
  magicCard.id = 'magic-card';
  made.doc.body.appendChild(magicCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the westeros card follows the magic card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders a drawn character honestly with the source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachWesterosUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['westeros-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['westeros-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Jon Snow') !== -1), 'the character name is rendered');
  assert.ok(texts.some((t) => t.indexOf('Northmen') !== -1), 'the culture is rendered');
  assert.ok(texts.some((t) => t.indexOf("Lord Commander of the Night's Watch") !== -1), 'titles are rendered');
  assert.ok(texts.some((t) => t.indexOf('Lord Snow') !== -1), 'aliases are rendered');
  assert.ok(texts.some((t) => t.indexOf('Kit Harington') !== -1), 'the actor is rendered');
  const link = made.byId['westeros-result'].children.filter((c) => c.tagName === 'A')[0];
  assert.ok(link, 'the source record link is rendered');
  assert.equal(link.getAttribute('href'), 'https://anapioficeandfire.com/api/characters/583');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.match(made.byId['westeros-status'].textContent, /nothing saved/);
});

test('onRefresh: hits only pinned anapioficeandfire.com urls', async () => {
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
  const handle = ui.attachWesterosUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrls.length, 1);
  assert.ok(seenUrls[0].indexOf('https://anapioficeandfire.com/api/characters/') === 0,
    'the request url is pinned to the codex host');
  const tail = seenUrls[0].slice('https://anapioficeandfire.com/api/characters/'.length);
  assert.ok(/^[0-9]+$/.test(tail), 'only a bare integer id follows the pinned path');
});

test('onRefresh: reports missing optional data honestly', async () => {
  const made = makeDoc([]);
  const payload = JSON.stringify({
    url: 'https://anapioficeandfire.com/api/characters/1300',
    name: 'Daegon Shepherd',
    gender: '',
    culture: '',
    born: '',
    died: '',
    titles: [],
    aliases: ['The Black Shepherd'],
    tvSeries: [],
    playedBy: []
  });
  const env = makeEnv(made.doc, { payload: payload, rng: () => 1299 / 2135 });
  const handle = ui.attachWesterosUi(env);
  await handle.onRefresh();
  const texts = made.byId['westeros-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Gender and culture not reported') !== -1), 'missing identity is honest');
  assert.ok(texts.some((t) => t.indexOf('Birth and death dates not reported') !== -1), 'missing dates are honest');
  assert.ok(!texts.some((t) => t.indexOf('Titles:') !== -1), 'no titles line when none are reported');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachWesterosUi(env);
  await handle.onRefresh();
  assert.match(made.byId['westeros-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['westeros-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachWesterosUi(env);
  await handle.onRefresh();
  assert.match(made.byId['westeros-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachWesterosUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachWesterosUi(makeEnv(made.doc));
  await handle.onRefresh();
  await handle.onClear();
  assert.strictEqual(made.byId['westeros-result'].children.length, 0);
  assert.match(made.byId['westeros-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachWesterosUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'westeros-card');
});
