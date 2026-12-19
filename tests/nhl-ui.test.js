'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../nhl-ui.js');
}
if (!ui) ui = globalThis.DaymarkNhlUi;

let logic;
if (typeof require === 'function') {
  logic = require('../nhl-logic.js');
}
if (!logic) logic = globalThis.DaymarkNhl;

// The default fixture renders: date title + two games (2 lines each) +
// source link = 6 result children.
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

const REAL_GAME_OFF = {
  id: 2026020560,
  season: 20262027,
  gameType: 2,
  gameDate: '2026-12-18',
  venue: { default: 'PSD Bank Dome' },
  startTimeUTC: '2026-12-18T18:00:00Z',
  gameState: 'OFF',
  awayTeam: { id: 16, name: { default: 'Blackhawks' }, abbrev: 'CHI', score: 5 },
  homeTeam: { id: 9, name: { default: 'Senators' }, abbrev: 'OTT', score: 1 },
  gameCenterLink: '/gamecenter/chi-vs-ott/2026/12/18/2026020560',
  gameOutcome: { lastPeriodType: 'REG' },
  period: 3
};
const REAL_GAME_FUT = {
  id: 2026020571,
  season: 20262027,
  gameType: 2,
  gameDate: '2026-12-19',
  venue: { default: 'TD Garden' },
  startTimeUTC: '2026-12-19T00:00:00Z',
  gameState: 'FUT',
  awayTeam: { id: 10, name: { default: 'Maple Leafs' }, abbrev: 'TOR' },
  homeTeam: { id: 6, name: { default: 'Bruins' }, abbrev: 'BOS' },
  gameCenterLink: '/gamecenter/tor-vs-bos/2026/12/18/2026020571'
};
const DEFAULT_PAYLOAD = JSON.stringify({
  prevDate: '2026-12-17',
  currentDate: '2026-12-18',
  nextDate: '2026-12-19',
  games: [REAL_GAME_OFF, REAL_GAME_FUT]
});
const EMPTY_PAYLOAD = JSON.stringify({
  currentDate: '2026-12-18',
  games: []
});

function stubApi() {
  return {
    // The real logic pipeline (pinned url, fetch, bounded read, parse) so
    // the injected fetch in makeEnv is actually exercised end to end.
    stateLabels: logic.stateLabels,
    sourcePageUrl: logic.sourcePageUrl,
    fetchesScoreboard: (fetch) => logic.fetchesScoreboard(fetch),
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
    nhlApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-19T12:00:00.000Z'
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

test('ensureCard: creates the stateless NHL card with refresh and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'nhl-card');
  assert.strictEqual(made.byId['nhl-card'], card);
  const refresh = made.byId['nhl-refresh'];
  assert.ok(refresh, 'the refresh button must exist');
  assert.strictEqual(refresh.getAttribute('type'), 'submit');
  assert.strictEqual(refresh.textContent, 'Refresh scoreboard');
  assert.ok(made.byId['nhl-clear'], 'the clear button must exist');
  assert.strictEqual(made.byId['nhl-clear'].getAttribute('type'), 'button');
  assert.ok(!made.byId['nhl-reference'], 'the card has no text input at all');
  const heading = made.byId['nhl-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
  const status = made.byId['nhl-status'];
  assert.ok(status, 'the status line must exist');
  assert.match(status.textContent, /Nothing is saved/);
});

test('ensureCard: inserts after the daily verse card anchor when present', () => {
  const made = makeDoc([]);
  const verse = made.doc.createElement('aside');
  verse.id = 'verse-card';
  made.doc.body.appendChild(verse);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const nhlIndex = siblings.findIndex((c) => c.id === 'nhl-card');
  assert.strictEqual(nhlIndex, 1);
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.filter((c) => c.id === 'nhl-card').length, 1);
});

test('onRefresh: renders the date, scores and source link honestly', async () => {
  const made = makeDoc([]);
  const handle = ui.attachNhlUi(makeEnv(made.doc));
  await handle.onRefresh();
  const result = made.byId['nhl-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const texts = result.children.map((c) => c.textContent);
  assert.strictEqual(texts[0], 'Games for 2026-12-18', 'the date line renders first');
  assert.ok(texts.some((t) => t.indexOf('CHI 5 - 1 OTT') !== -1), 'the finished score renders');
  assert.ok(texts.some((t) => t.indexOf('Final') !== -1), 'the finished state label renders');
  assert.ok(texts.some((t) => t.indexOf('TOR vs BOS') !== -1),
    'the scheduled game renders without a fake score');
  assert.ok(texts.some((t) => t.indexOf('Blackhawks vs Senators') !== -1), 'team names render');
  assert.ok(texts.some((t) => t.indexOf('PSD Bank Dome') !== -1), 'the venue renders');
  assert.ok(texts.some((t) => t.indexOf('api-web.nhle.com') !== -1), 'the source link text must be rendered');
  assert.match(made.byId['nhl-status'].textContent, /nothing saved/);
});

test('onRefresh: the request URL is the pinned constant', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  let seenUrl = '';
  env.fetch = (url) => {
    seenUrl = url;
    return Promise.resolve({ ok: true, status: 200, body: { getReader() { return { read: () => Promise.resolve({ done: true, value: undefined }) }; }, cancel: () => Promise.resolve() } });
  };
  const handle = ui.attachNhlUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrl, 'https://api-web.nhle.com/v1/score/now');
});

test('onRefresh: renders an empty schedule honestly', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: EMPTY_PAYLOAD });
  const handle = ui.attachNhlUi(env);
  await handle.onRefresh();
  const texts = made.byId['nhl-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('No NHL games are listed') !== -1), 'the empty state is honest');
  assert.match(made.byId['nhl-status'].textContent, /nothing saved/);
});

test('onRefresh: reports dropped and omitted counts when they happen', async () => {
  const made = makeDoc([]);
  const payload = JSON.stringify({
    currentDate: '2026-12-18',
    games: [REAL_GAME_OFF, { id: 'dirty' }]
  });
  const env = makeEnv(made.doc, { payload: payload });
  const handle = ui.attachNhlUi(env);
  await handle.onRefresh();
  const texts = made.byId['nhl-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Dropped 1 results') !== -1), 'dropped entries are counted honestly');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachNhlUi(env);
  await handle.onRefresh();
  assert.match(made.byId['nhl-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['nhl-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachNhlUi(env);
  await handle.onRefresh();
  assert.match(made.byId['nhl-status'].textContent, /fetch is unavailable/);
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
  const handle = ui.attachNhlUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachNhlUi(makeEnv(made.doc));
  await handle.onRefresh();
  await handle.onClear();
  assert.strictEqual(made.byId['nhl-result'].children.length, 0);
  assert.match(made.byId['nhl-status'].textContent, /Cleared/);
});

test('module surface: the UI module exports the documented functions', () => {
  assert.strictEqual(typeof ui.ensureCard, 'function');
  assert.strictEqual(typeof ui.attachNhlUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'nhl-card');
});
