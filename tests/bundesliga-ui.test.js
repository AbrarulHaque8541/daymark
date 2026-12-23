'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../bundesliga-ui.js');
}
if (!ui) ui = globalThis.DaymarkBundesligaUi;

let logic;
if (typeof require === 'function') {
  logic = require('../bundesliga-logic.js');
}
if (!logic) logic = globalThis.DaymarkBundesliga;

// The happy fixture renders: title + count line + one finished match with a
// final score and a latest goal (3 lines) + one scheduled match (2 lines)
// + source link = 8 result children.
const HAPPY_CHILDREN = 8;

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

function bayernBremen() {
  return {
    matchID: 83273,
    matchDateTimeUTC: '2026-12-18T19:30:00Z',
    leagueId: 4937,
    leagueName: '1. Fussball-Bundesliga 2026/2027',
    leagueSeason: 2026,
    leagueShortcut: 'bl1',
    group: { groupName: '14. Spieltag', groupOrderID: 14, groupID: 50646 },
    team1: { teamId: 40, teamName: 'FC Bayern Muenchen', shortName: 'Bayern' },
    team2: { teamId: 134, teamName: 'SV Werder Bremen', shortName: 'Bremen' },
    matchIsFinished: true,
    matchResults: [
      { resultID: 1, resultName: 'Halbzeit', pointsTeam1: 1, pointsTeam2: 0, resultOrderID: 1, resultTypeID: 1, resultDescription: 'half time' },
      { resultID: 2, resultName: 'Endergebnis', pointsTeam1: 2, pointsTeam2: 0, resultOrderID: 2, resultTypeID: 2, resultDescription: 'final' }
    ],
    goals: [
      { goalID: 156106, scoreTeam1: 1, scoreTeam2: 0, matchMinute: 13, goalGetterID: 18880, goalGetterName: 'Luis Diaz', scoringTeamId: 40, isPenalty: false, isOwnGoal: false, isOvertime: false, comment: null }
    ],
    location: null,
    numberOfViewers: 75024
  };
}

function leverkusenFrankfurt() {
  return {
    matchID: 83275,
    matchDateTimeUTC: '2026-12-19T14:30:00Z',
    leagueId: 4937,
    leagueName: '1. Fussball-Bundesliga 2026/2027',
    leagueSeason: 2026,
    leagueShortcut: 'bl1',
    group: { groupName: '14. Spieltag', groupOrderID: 14, groupID: 50646 },
    team1: { teamId: 6, teamName: 'Bayer 04 Leverkusen', shortName: 'Leverkusen' },
    team2: { teamId: 91, teamName: 'Eintracht Frankfurt', shortName: 'Frankfurt' },
    matchIsFinished: false,
    matchResults: [],
    goals: [],
    location: null,
    numberOfViewers: null
  };
}

const MATCHDAY_ENVELOPE = JSON.stringify([bayernBremen(), leverkusenFrankfurt()]);
const EMPTY_ENVELOPE = JSON.stringify([]);

function makeEnv(doc, options) {
  const opts = options || {};
  const payloadText = opts.payload === undefined ? MATCHDAY_ENVELOPE : opts.payload;
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so
    // the card must never fall through to it in tests.
    window: {},
    bundesligaApi: opts.api || {
      fetchesMatchday: (fetch) => logic.fetchesMatchday(fetch),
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

test('ensureCard: creates the stateless bundesliga card with load and clear buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.equal(card.id, 'bundesliga-card');
  assert.equal(made.byId['bundesliga-heading'].textContent, 'Bundesliga matchday');
  assert.equal(made.byId['bundesliga-refresh'].textContent, 'Load matchday');
  assert.equal(made.byId['bundesliga-clear'].textContent, 'Clear');
});

test('ensureCard: mounts after the universities card when present', () => {
  const made = makeDoc([]);
  const uniCard = made.doc.createElement('aside');
  uniCard.id = 'uni-card';
  made.doc.body.appendChild(uniCard);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.parentNode, made.doc.body);
  assert.strictEqual(made.doc.body.children[1], card, 'the bundesliga card follows the uni card');
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
  assert.strictEqual(made.doc.body.children.length, 1);
});

test('onRefresh: renders the matchday honestly with final scores and source link', async () => {
  const made = makeDoc([]);
  const handle = ui.attachBundesligaUi(makeEnv(made.doc));
  await handle.onRefresh();
  assert.strictEqual(made.byId['bundesliga-result'].children.length, HAPPY_CHILDREN);
  const texts = made.byId['bundesliga-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Bundesliga matchday') !== -1), 'the title is rendered');
  assert.ok(texts.some((t) => t.indexOf('14. Spieltag') !== -1), 'the matchday label is rendered');
  assert.ok(texts.some((t) => t.indexOf('(2026/27)') !== -1), 'the season is rendered');
  assert.ok(texts.some((t) => t.indexOf('2 verified matches received') !== -1), 'the honest count is rendered');
  assert.ok(texts.some((t) => t.indexOf('FC Bayern Muenchen 2 : 0 SV Werder Bremen') !== -1),
    'the final score is rendered between the team names');
  assert.ok(texts.some((t) => t.indexOf('2026-12-18 19:30 UTC') !== -1), 'the kickoff time is rendered');
  assert.ok(texts.some((t) => t.indexOf('final') !== -1), 'a finished match is labeled final');
  assert.ok(texts.some((t) => t.indexOf('Luis Diaz 13') !== -1), 'the latest goal is rendered');
  assert.ok(texts.some((t) => t.indexOf('Bayer 04 Leverkusen vs Eintracht Frankfurt') !== -1),
    'a scheduled match uses the vs form without a score');
  const link = made.byId['bundesliga-result'].children.filter((c) => c.tagName === 'A')[0];
  assert.ok(link, 'the source link is rendered');
  assert.equal(link.getAttribute('href'), 'https://api.openligadb.de/index.html');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.match(made.byId['bundesliga-status'].textContent, /nothing saved/);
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
  const handle = ui.attachBundesligaUi(env);
  await handle.onRefresh();
  assert.strictEqual(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://api.openligadb.de/getmatchdata/bl1');
});

test('onRefresh: renders an empty matchday honestly', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { payload: EMPTY_ENVELOPE });
  const handle = ui.attachBundesligaUi(env);
  await handle.onRefresh();
  const texts = made.byId['bundesliga-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('No matches are scheduled') !== -1), 'an empty matchday is honest');
});

test('onRefresh: reports dropped and omitted counts honestly', async () => {
  const made = makeDoc([]);
  const dirty = bayernBremen();
  dirty.matchID = null;
  const payload = JSON.stringify([dirty, leverkusenFrankfurt()]);
  const env = makeEnv(made.doc, { payload: payload });
  const apiStub = {
    fetchesMatchday: (fetch) => logic.fetchesMatchday(fetch),
    classifiesError: logic.classifiesError
  };
  env.bundesligaApi = apiStub;
  const handle = ui.attachBundesligaUi(env);
  await handle.onRefresh();
  const texts = made.byId['bundesliga-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('Dropped 1 malformed entry') !== -1), 'the dropped count is honest');
});

test('onRefresh: surfaces a server problem honestly and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachBundesligaUi(env);
  await handle.onRefresh();
  assert.match(made.byId['bundesliga-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['bundesliga-result'].children.length, 0);
});

test('onRefresh: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachBundesligaUi(env);
  await handle.onRefresh();
  assert.match(made.byId['bundesliga-status'].textContent, /fetch is unavailable/);
});

test('onRefresh: reports a missing api module instead of crashing', async () => {
  const made = makeDoc([]);
  // An api object without the fetch function must be reported honestly;
  // a null env falls through to the global DaymarkBundesliga fallback,
  // which is present in real Node and browsers, so it is not a valid
  // "missing" case.
  const env = makeEnv(made.doc, { api: { classifiesError: logic.classifiesError } });
  const handle = ui.attachBundesligaUi(env);
  await handle.onRefresh();
  assert.match(made.byId['bundesliga-status'].textContent, /unavailable in this environment/);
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
  const handle = ui.attachBundesligaUi(env);
  const first = handle.onRefresh();
  const second = handle.onRefresh();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1, 'the busy guard collapses concurrent loads into one request');
});

test('onClear: empties the result and asks for a new load', async () => {
  const made = makeDoc([]);
  const handle = ui.attachBundesligaUi(makeEnv(made.doc));
  await handle.onRefresh();
  handle.onClear();
  assert.strictEqual(made.byId['bundesliga-result'].children.length, 0);
  assert.match(made.byId['bundesliga-status'].textContent, /Cleared/);
});

test('the bundesliga card is text-only: no team crests from third-party hosts', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');
  const uiSource = fs.readFileSync(path.join(rootDir, 'bundesliga-ui.js'), 'utf8');
  assert.ok(uiSource.indexOf('<img') === -1, 'no img markup in bundesliga-ui.js');
  assert.ok(uiSource.indexOf('createElement(\'img\')') === -1, 'no img elements in bundesliga-ui.js');
  assert.ok(uiSource.indexOf('teamIconUrl') === -1, 'the third-party crest URLs are never read');
});

test('the bundesliga modules never persist anything on the device', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');
  for (const source of [fs.readFileSync(path.join(rootDir, 'bundesliga-logic.js'), 'utf8'), fs.readFileSync(path.join(rootDir, 'bundesliga-ui.js'), 'utf8')]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the bundesliga modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the bundesliga modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the bundesliga modules');
  }
});
