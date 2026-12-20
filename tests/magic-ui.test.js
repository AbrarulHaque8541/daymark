'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../magic-ui.js');
}
if (!ui) ui = globalThis.DaymarkMagicUi;

let logic;
if (typeof require === 'function') {
  logic = require('../magic-logic.js');
}
if (!logic) logic = globalThis.DaymarkMagic;

// The default fixture renders: title + copy button + mana/type line + card image +
// oracle line + set meta + source link = 7 result children.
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
  object: 'card',
  id: 'b82a13bf-da32-4c12-a9dd-271d8ca45c21',
  name: 'Elder Brain',
  released_at: '2022-06-10',
  scryfall_uri: 'https://scryfall.com/card/clb/125/elder-brain?utm_source=api',
  mana_cost: '{2}{U}{U}',
  oracle_text: 'Whenever you draw your third card each turn, target opponent mills four cards.',
  artist: 'Olena Richards',
  set: 'clb',
  set_name: 'Commander Legends: Battle for Baldur\'s Gate',
  type_line: 'Creature — Brain Beast',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/b/8/b82a13bf-da32-4c12-a9dd-271d8ca45c21.jpg?1657702634'
  }
});

function stubApi() {
  return {
    // The real logic pipeline (pinned url, fetch, bounded read, parse) so
    // the injected fetch in makeEnv is actually exercised end to end.
    sourcePageUrl: logic.sourcePageUrl,
    fetchesCard: (fetch) => logic.fetchesCard(fetch),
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
    magicApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-19T16:20:00.000Z'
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

test('ensureCard: creates the stateless Magic card with draw and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'magic-card');
  assert.equal(made.byId['magic-heading'].textContent, 'Magic card spotlight');
  assert.equal(made.byId['magic-refresh'].textContent, 'Draw a card');
  assert.equal(made.byId['magic-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the NHL card when present', () => {
  const made = makeDoc([]);
  const nhlCard = made.doc.createElement('aside');
  nhlCard.id = 'nhl-card';
  made.doc.body.appendChild(nhlCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the magic card follows the nhl card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders a drawn card honestly with image and source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachMagicUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['magic-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['magic-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Elder Brain') !== -1), 'the card name is rendered');
  assert.ok(texts.some((t) => t.indexOf('Brain Beast') !== -1), 'the type line is rendered');
  const image = made.byId['magic-result'].children.filter((c) => c.tagName === 'IMG')[0];
  assert.ok(image, 'the card image is rendered');
  assert.equal(image.getAttribute('src'), 'https://cards.scryfall.io/normal/front/b/8/b82a13bf-da32-4c12-a9dd-271d8ca45c21.jpg?1657702634');
  assert.equal(image.getAttribute('referrerpolicy'), 'no-referrer');
  const link = made.byId['magic-result'].children.filter((c) => c.tagName === 'A')[0];
  assert.ok(link, 'the scryfall page link is rendered');
  assert.equal(link.getAttribute('href'), 'https://scryfall.com/card/clb/125/elder-brain?utm_source=api');
  const copyBtn = made.byId['magic-copy-name'];
  assert.ok(copyBtn, 'the copy name button is rendered');
  assert.equal(copyBtn.textContent, 'Copy name');
  assert.equal(copyBtn.getAttribute('title'), 'Copy the card name to the clipboard');
  assert.match(made.byId['magic-status'].textContent, /nothing saved/);
});

test('onRefresh: hits exactly the pinned keyless endpoint', async () => {
  const made = makeDoc([]);
  let seenUrl = '';
  const env = makeEnv(made.doc);
  env.fetch = (url) => {
    seenUrl = url;
    return Promise.resolve({ ok: true, status: 200, body: { getReader() { return { read: () => Promise.resolve({ done: true, value: undefined }) }; }, cancel: () => Promise.resolve() } });
  };
  const handle = ui.attachMagicUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrl, 'https://api.scryfall.com/cards/random');
});

test('onRefresh: reports a missing image honestly when the printing has none', async () => {
  const made = makeDoc([]);
  const payload = JSON.stringify({
    object: 'card',
    id: 'b82a13bf-da32-4c12-a9dd-271d8ca45c21',
    name: 'Elder Brain',
    scryfall_uri: 'https://scryfall.com/card/clb/125/elder-brain?utm_source=api'
  });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachMagicUi(env);
  await handle.onRefresh();
  const texts = made.byId['magic-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('No card image was reported') !== -1), 'the missing image is honest');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachMagicUi(env);
  await handle.onRefresh();
  assert.match(made.byId['magic-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['magic-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachMagicUi(env);
  await handle.onRefresh();
  assert.match(made.byId['magic-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachMagicUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachMagicUi(makeEnv(made.doc));
  await handle.onRefresh();
  await handle.onClear();
  assert.strictEqual(made.byId['magic-result'].children.length, 0);
  assert.match(made.byId['magic-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachMagicUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'magic-card');
});
