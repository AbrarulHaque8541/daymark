'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../dnd-ui.js');
}
if (!ui) ui = globalThis.DaymarkDndUi;

let logic;
if (typeof require === 'function') {
  logic = require('../dnd-logic.js');
}
if (!logic) logic = globalThis.DaymarkDnd;

// The default fixture renders: title + level/school + range + casting time
// + duration + components + 2 description paragraphs + higher level +
// source link = 10 result children.
const HAPPY_CHILDREN = 10;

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

const CATALOGUE_ENVELOPE = JSON.stringify({
  count: 1,
  results: [
    { index: 'fireball', name: 'Fireball', level: 3, url: '/api/2014/spells/fireball' }
  ]
});

const HAPPY_ENVELOPE = JSON.stringify({
  index: 'fireball',
  name: 'Fireball',
  desc: [
    'A bright streak flashes from your pointing finger to a point you choose within range.',
    'The fire spreads around corners.'
  ],
  higher_level: ['When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6.'],
  range: '150 feet',
  components: ['V', 'S', 'M'],
  material: 'A tiny ball of bat guano and sulfur.',
  ritual: false,
  duration: 'Instantaneous',
  concentration: false,
  casting_time: '1 action',
  level: 3,
  school: { index: 'evocation', name: 'Evocation', url: '/api/2014/magic-schools/evocation' }
});

const SPARSE_ENVELOPE = JSON.stringify({
  index: 'fireball',
  name: 'Fireball',
  desc: ['A bright streak flashes.'],
  level: 3
});

function stubApi() {
  return {
    // The real logic pipeline (pinned urls, bounded read, parse, pick) so
    // the injected fetch in makeEnv is actually exercised end to end.
    fetchesSpell: (fetch, rng) => logic.fetchesSpell(fetch, rng),
    classifiesError: logic.classifiesError
  };
}

function makeEnv(doc, options) {
  const opts = options || {};
  const catalogueText = opts.catalogue === undefined ? CATALOGUE_ENVELOPE : opts.catalogue;
  const detailText = opts.detail === undefined ? HAPPY_ENVELOPE : opts.detail;
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so
    // the card must never fall through to it in tests. An explicit empty
    // window makes "fetch is unavailable" deterministic in CI and in
    // browsers.
    window: {},
    dndApi: opts.api || stubApi(),
    rng: opts.rng || (() => 0.1),
    fetch: opts.fetch,
    now: () => '2026-12-22T08:00:00.000Z'
  };
  if (opts.fetch === undefined) {
    const responses = [catalogueText, detailText];
    let fetchCount = 0;
    env.fetch = () => {
      const payloadForThisResponse = responses[Math.min(fetchCount, responses.length - 1)];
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
                const bytes = new TextEncoder().encode(payloadForThisResponse);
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

test('ensureCard: creates the stateless spell codex card with draw and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'dnd-card');
  assert.equal(made.byId['dnd-heading'].textContent, 'Spell codex');
  assert.equal(made.byId['dnd-refresh'].textContent, 'Draw a spell');
  assert.equal(made.byId['dnd-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the meme spotlight card when present', () => {
  const made = makeDoc([]);
  const memeCard = made.doc.createElement('aside');
  memeCard.id = 'meme-card';
  made.doc.body.appendChild(memeCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the dnd card follows the meme card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders the drawn spell honestly with source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachDndUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['dnd-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['dnd-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Fireball') !== -1), 'the name is rendered');
  assert.ok(texts.some((t) => t.indexOf('Level 3 \u00b7 Evocation') !== -1), 'level and school are rendered');
  assert.ok(texts.some((t) => t.indexOf('Range \u00b7 150 feet') !== -1), 'the range is rendered');
  assert.ok(texts.some((t) => t.indexOf('Casting time \u00b7 1 action') !== -1), 'the casting time is rendered');
  assert.ok(texts.some((t) => t.indexOf('Components \u00b7 V, S, M (M: A tiny ball') !== -1), 'components and material are rendered');
  assert.ok(texts.some((t) => t.indexOf('At higher levels:') !== -1), 'the higher-level text is rendered');
  const link = made.byId['dnd-result'].children.filter((c) => c.tagName === 'A')[0];
  assert.ok(link, 'the source link is rendered');
  assert.equal(link.getAttribute('href'), 'https://www.dnd5eapi.co/');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.match(made.byId['dnd-status'].textContent, /nothing saved/);
});

test('onRefresh: the card renders no image element at all', async () => {
  const made = makeDoc([]);
  const handle = ui.attachDndUi(makeEnv(made.doc));
  await handle.onRefresh();
  const images = made.byId['dnd-result'].children.filter((c) => c.tagName === 'IMG');
  assert.strictEqual(images.length, 0, 'a text-only codex renders no img element');
});

test('onRefresh: hits only the two pinned keyless dnd5e endpoints', async () => {
  const made = makeDoc([]);
  const seenUrls = [];
  const env = makeEnv(made.doc);
  const responder = env.fetch;
  env.fetch = (url, init) => {
    seenUrls.push(url);
    return responder(url, init);
  };
  const handle = ui.attachDndUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrls.length, 2);
  assert.equal(seenUrls[0], 'https://www.dnd5eapi.co/api/spells');
  assert.equal(seenUrls[1], 'https://www.dnd5eapi.co/api/spells/fireball');
});

test('onRefresh: reports missing optional data honestly', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { detail: SPARSE_ENVELOPE });
  const handle = ui.attachDndUi(env);
  await handle.onRefresh();
  const texts = made.byId['dnd-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('School not reported') !== -1), 'a missing school is honest');
  assert.ok(texts.some((t) => t.indexOf('Range not reported') !== -1), 'a missing range is honest');
  assert.ok(texts.some((t) => t.indexOf('Components not reported') !== -1), 'missing components are honest');
  const textsJoined = texts.join('\n');
  assert.strictEqual(textsJoined.indexOf('At higher levels:'), -1, 'no higher-level line when the API reports none');
});

test('onRefresh: long description paragraphs truncate honestly', async () => {
  const made = makeDoc([]);
  const longParagraph = 'Fire'.repeat(200);
  const detail = JSON.stringify({
    index: 'fireball',
    name: 'Fireball',
    desc: [longParagraph],
    level: 3
  });
  const env = makeEnv(made.doc, { detail: detail });
  const handle = ui.attachDndUi(env);
  await handle.onRefresh();
  const texts = made.byId['dnd-result'].children.map((c) => c.textContent);
  const rendered = texts.find((t) => t.indexOf('FireFire') === 0);
  assert.ok(rendered.length <= 401, 'the paragraph is capped with an honest ellipsis');
  assert.ok(rendered.indexOf('\u2026') !== -1, 'the truncation is visible');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachDndUi(env);
  await handle.onRefresh();
  assert.match(made.byId['dnd-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['dnd-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachDndUi(env);
  await handle.onRefresh();
  assert.match(made.byId['dnd-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachDndUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1, 'a second concurrent draw is blocked by the busy guard');
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachDndUi(makeEnv(made.doc));
  await handle.onRefresh();
  await handle.onClear();
  assert.strictEqual(made.byId['dnd-result'].children.length, 0);
  assert.match(made.byId['dnd-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachDndUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'dnd-card');
});
