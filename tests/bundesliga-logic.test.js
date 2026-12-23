'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../bundesliga-logic.js');
}
if (!logic) logic = globalThis.DaymarkBundesliga;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'bundesliga-logic.js'), 'utf8');

function team(id, name, shortName) {
  return { teamId: id, teamName: name, shortName: shortName === undefined ? null : shortName };
}

function match(id, timestamp, overrides) {
  const base = {
    matchID: id,
    matchDateTimeUTC: timestamp,
    leagueId: 4937,
    leagueName: '1. Fussball-Bundesliga 2026/2027',
    leagueSeason: 2026,
    leagueShortcut: 'bl1',
    group: { groupName: '14. Spieltag', groupOrderID: 14, groupID: 50646 },
    team1: team(40, 'FC Bayern Muenchen', 'Bayern'),
    team2: team(134, 'SV Werder Bremen', 'Bremen'),
    lastUpdateDateTime: '2026-12-19T15:40:23.253',
    matchIsFinished: true,
    matchResults: [
      { resultID: 1, resultName: 'Halbzeit', pointsTeam1: 1, pointsTeam2: 0, resultOrderID: 1, resultTypeID: 1, resultDescription: 'half time' },
      { resultID: 2, resultName: 'Endergebnis', pointsTeam1: 2, pointsTeam2: 0, resultOrderID: 2, resultTypeID: 2, resultDescription: 'final' }
    ],
    goals: [
      { goalID: 156106, scoreTeam1: 1, scoreTeam2: 0, matchMinute: 13, goalGetterID: 18880, goalGetterName: 'Luis Diaz', scoringTeamId: 40, isPenalty: false, isOwnGoal: false, isOvertime: false, comment: null },
      { goalID: 156123, scoreTeam1: 2, scoreTeam2: 0, matchMinute: 66, goalGetterID: 19198, goalGetterName: 'D. Upamecano', scoringTeamId: 40, isPenalty: false, isOwnGoal: false, isOvertime: false, comment: null }
    ],
    location: null,
    numberOfViewers: 75024
  };
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete base[key];
      else base[key] = overrides[key];
    }
  }
  return base;
}

const T1 = '2026-12-18T19:30:00Z';
const T2 = '2026-12-19T14:30:00Z';
const T3 = '2026-12-20T16:30:00Z';

const MATCHDAY_ENVELOPE = [
  match(83273, T1),
  match(83275, T2),
  match(83277, T3, { matchIsFinished: false, matchResults: [], goals: [] })
];

test('the bundesliga module pins the keyless HTTPS OpenLigaDB endpoint', () => {
  assert.equal(logic.endpoint, 'https://api.openligadb.de/getmatchdata/bl1');
  assert.equal(logic.sourcePageUrl, 'https://api.openligadb.de/index.html');
  assert.ok(logicSource.indexOf("endpoint: 'https://api.openligadb.de/getmatchdata/bl1'") !== -1,
    'the endpoint is a single pinned constant');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in bundesliga-logic.js');
});

test('the bundesliga module exports the documented pure surface', () => {
  for (const name of ['parsesMatches', 'sortsMatches', 'classifiesError', 'fetchesMatchday']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
});

test('the bundesliga modules never persist anything on the device', () => {
  for (const needle of ['localStorage', 'sessionStorage', 'indexedDB']) {
    assert.ok(logicSource.indexOf(needle) === -1, 'no ' + needle + ' in bundesliga-logic.js');
  }
});

test('the bundesliga card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in bundesliga-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in bundesliga-logic.js');
});

test('the bundesliga request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in bundesliga-logic.js: the request URL is a pinned constant');
  assert.ok(logicSource.indexOf('Math.random') === -1,
    'no random draw in bundesliga-logic.js: the card renders the whole matchday');
});

test('isStrictUtcTimestamp: rejects every non-strict shape', () => {
  const bad = [
    null, undefined, 42, '', '2026-12-18T19:30:00', '2026-12-18T19:30:00.000Z',
    '2026-12-18 19:30:00Z', '2026-13-18T19:30:00Z', '2026-00-18T19:30:00Z',
    '2026-02-30T19:30:00Z', '2027-02-29T19:30:00Z', '2026-12-18T24:30:00Z',
    '2026-12-18T19:60:00Z', '2026-12-18T19:30:60Z', '1999-12-18T19:30:00Z',
    '2101-12-18T19:30:00Z', ' 2026-12-18T19:30:00Z', '2026-12-18T19:30:00Z '
  ];
  const parsed = logic.parsesMatches([]);
  assert.deepEqual(parsed, { matches: [], dropped: 0 }, 'an empty matchday is honest, not fatal');
  for (const value of bad) {
    const probe = [match(1, '2026-12-18T19:30:00Z', { matchDateTimeUTC: value })];
    assert.throws(() => logic.parsesMatches(probe), /malformed/,
      'a dirty timestamp must be refused: ' + String(value));
  }
});

test('isStrictUtcTimestamp: accepts real calendar dates including leap years', () => {
  for (const good of ['2026-12-18T19:30:00Z', '2024-02-29T18:30:00Z', '2000-02-29T00:00:00Z']) {
    const clean = logic.parsesMatches([match(1, good)]).matches;
    assert.equal(clean.length, 1, 'accepted: ' + good);
    assert.equal(clean[0].timestamp, good);
  }
});

test('parsesMatches: accepts the real OpenLigaDB envelope shape', () => {
  const parsed = logic.parsesMatches(MATCHDAY_ENVELOPE);
  assert.equal(parsed.matches.length, 3);
  assert.equal(parsed.dropped, 0);
  const first = parsed.matches[0];
  assert.equal(first.id, 83273);
  assert.equal(first.team1.name, 'FC Bayern Muenchen');
  assert.equal(first.team2.name, 'SV Werder Bremen');
  assert.equal(first.season, 2026);
  assert.equal(first.group, '14. Spieltag');
  assert.deepEqual(first.finalScore, { pointsTeam1: 2, pointsTeam2: 0 });
  assert.equal(first.goals.length, 2);
  assert.equal(first.goals[1].scorer, 'D. Upamecano');
  const future = parsed.matches[2];
  assert.equal(future.finished, false);
  assert.equal(future.finalScore, null, 'an unfinished match has no final score');
  assert.equal(future.goals, null, 'an empty goals list degrades to null');
});

test('parsesMatches: drops dirty matches but keeps clean survivors', () => {
  const envelope = [
    MATCHDAY_ENVELOPE[0],
    match(83301, T2, { matchID: 0 }, null),
    match(83302, T2, { matchID: '83302' }),
    match(83303, T2, { leagueShortcut: 'bl2' }),
    match(83304, T2, { matchIsFinished: 'yes' }),
    match(83305, T2, { team1: team(40, 'Bad\nName') }),
    match(83306, T2, { team2: { teamId: 134 } }),
    match(83307, T2, { team1: { teamName: 'No Id Team' } }),
    MATCHDAY_ENVELOPE[2]
  ];
  const parsed = logic.parsesMatches(envelope);
  assert.equal(parsed.matches.length, 2);
  assert.equal(parsed.dropped, 7);
});

test('parsesMatches: the required core fields are all enforced', () => {
  const probes = [
    [match(1, T1, { matchID: null })],
    [match(1, T1, { leagueSeason: 2026.5 })],
    [match(1, T1, { leagueSeason: 1999 })],
    [match(1, T1, { team1: null })],
    [match(1, T1, { team2: team(134, 'X'.repeat(81)) })]
  ];
  for (const probe of probes) {
    assert.throws(() => logic.parsesMatches(probe), /malformed/, JSON.stringify(probe).slice(0, 80));
  }
});

test('parsesMatches: dirty optional fields degrade to null instead of rejecting', () => {
  const dirty = match(83310, T1, {
    group: { groupName: 'Day\nwith a newline' },
    matchResults: [{ resultTypeID: 2, pointsTeam1: 200, pointsTeam2: 0 }],
    goals: [{ goalID: 1, scoreTeam1: 1, scoreTeam2: 0, matchMinute: 5, goalGetterName: 'Bad\nScorer', isPenalty: false, isOwnGoal: false, isOvertime: false }]
  });
  const clean = logic.parsesMatches([dirty]).matches;
  assert.equal(clean.length, 1);
  assert.equal(clean[0].group, null, 'a dirty group label degrades, not rejects');
  assert.equal(clean[0].results, null, 'a dirty results list degrades, not rejects');
  assert.equal(clean[0].finalScore, null);
  assert.equal(clean[0].goals, null, 'a dirty goals list degrades, not rejects');
  const sparse = match(83311, T1);
  sparse.group = undefined;
  sparse.matchResults = undefined;
  sparse.goals = undefined;
  const cleanSparse = logic.parsesMatches([sparse]).matches[0];
  assert.equal(cleanSparse.group, null);
  assert.equal(cleanSparse.results, null);
  assert.equal(cleanSparse.goals, null);
});

test('parsesMatches: rejects foreign shapes and oversized lists', () => {
  assert.throws(() => logic.parsesMatches(null), /malformed/);
  assert.throws(() => logic.parsesMatches({}), /malformed/);
  assert.throws(() => logic.parsesMatches('[]'), /malformed/);
  assert.throws(() => logic.parsesMatches(new Array(65).fill(match(1, T1))), /malformed/);
  assert.throws(() => logic.parsesMatches([match(1, T1, { matchID: null })]), /malformed/,
    'a matchday with zero clean matches is refused');
});

test('parsesMatches: a dirty goal inside an otherwise valid list degrades to null', () => {
  const oneBadGoal = match(83320, T1, {
    goals: [
      { goalID: 1, scoreTeam1: 1, scoreTeam2: 0, matchMinute: 5, goalGetterName: 'Clean Scorer', isPenalty: false, isOwnGoal: false, isOvertime: false },
      { goalID: 2, scoreTeam1: 2, scoreTeam2: 0, matchMinute: 90, goalGetterName: 'Bad\nScorer', isPenalty: false, isOwnGoal: false, isOvertime: false }
    ]
  });
  const clean = logic.parsesMatches([oneBadGoal]).matches[0];
  assert.equal(clean.goals, null, 'one dirty goal degrades the whole goals list honestly');
});

test('sortsMatches: orders by timestamp then id, without mutating the input', () => {
  const a = match(2, T2);
  const b = match(1, T1);
  const c = match(3, T3);
  const input = logic.parsesMatches([c, a, b]).matches;
  const snapshot = JSON.stringify(input);
  const sorted = logic.sortsMatches(input);
  assert.deepEqual(sorted.map((m) => m.id), [1, 2, 3]);
  assert.equal(JSON.stringify(input), snapshot, 'the input order is preserved');
  assert.throws(() => logic.sortsMatches(null), /malformed/);
});

test('classifiesError: maps real failure classes to honest friendly messages', () => {
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(logic.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(logic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(logic.classifiesError(new Error('The Bundesliga request timed out.')), /timed out/);
  assert.match(logic.classifiesError(new Error('The Bundesliga data was too large to read safely. Try again later.')), /too large/);
  assert.match(logic.classifiesError(new Error('The Bundesliga matchday response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable in this environment/);
  assert.equal(logic.classifiesError(new Error('mystery')), null);
  assert.equal(logic.classifiesError(null), null);
});

test('fetchesMatchday: hits only the pinned endpoint and returns the sorted matchday', async () => {
  const seenUrls = [];
  const seenInits = [];
  const fetchImpl = (url, init) => {
    seenUrls.push(url);
    seenInits.push(init);
    return Promise.resolve(makeTextResponse(JSON.stringify([MATCHDAY_ENVELOPE[1], MATCHDAY_ENVELOPE[0], MATCHDAY_ENVELOPE[2]])));
  };
  const draw = await logic.fetchesMatchday(fetchImpl);
  assert.equal(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://api.openligadb.de/getmatchdata/bl1');
  assert.equal(seenInits[0].cache, 'no-store');
  assert.equal(seenInits[0].credentials, 'omit');
  assert.equal(seenInits[0].referrerPolicy, 'no-referrer');
  assert.equal(seenInits[0].redirect, 'error');
  assert.equal(seenInits[0].headers.Accept, 'application/json');
  assert.equal(draw.total, 3);
  assert.equal(draw.dropped, 0);
  assert.equal(draw.omitted, 0);
  assert.equal(draw.season, 2026);
  assert.equal(draw.matchday, '14. Spieltag');
  assert.deepEqual(draw.shown.map((m) => m.id), [83273, 83275, 83277], 'the draw is date-ordered');
  assert.equal(draw.sourceUrl, 'https://api.openligadb.de/index.html');
});

test('fetchesMatchday: caps the rendered window honestly', async () => {
  const big = [];
  for (let i = 0; i < 20; i += 1) {
    const hour = String(i % 24).padStart(2, '0');
    big.push(match(90000 + i, '2026-11-0' + (1 + (i % 9)) + 'T' + hour + ':00:00Z'));
  }
  const draw = await logic.fetchesMatchday(() => Promise.resolve(makeTextResponse(JSON.stringify(big))));
  assert.equal(draw.total, 20);
  assert.equal(draw.shown.length, logic.maxRendered);
  assert.equal(draw.omitted, 20 - logic.maxRendered);
});

test('fetchesMatchday: renders an empty matchday honestly', async () => {
  const draw = await logic.fetchesMatchday(() => Promise.resolve(makeTextResponse('[]')));
  assert.equal(draw.total, 0);
  assert.equal(draw.shown.length, 0);
  assert.equal(draw.season, null);
  assert.equal(draw.matchday, null);
});

test('fetchesMatchday: maps real failure classes to honest friendly messages', async () => {
  const fail = (promise) => promise.then(() => null, (error) => error);
  const serverError = await fail(logic.fetchesMatchday(
    () => Promise.resolve({ ok: false, status: 503, body: null })));
  assert.match(serverError.message, /server problem/);
  assert.equal(serverError.originalMessage, 'HTTP 503', 'the raw status is preserved for tests');
  const notFound = await fail(logic.fetchesMatchday(
    () => Promise.resolve({ ok: false, status: 404, body: null })));
  assert.match(notFound.message, /rejected the request/);
  const malformed = await fail(logic.fetchesMatchday(
    () => Promise.resolve(makeTextResponse('not json'))));
  assert.match(malformed.message, /could not be read/);
  const notArray = await fail(logic.fetchesMatchday(
    () => Promise.resolve(makeTextResponse('{}'))));
  assert.match(notArray.message, /could not be read|malformed/i, 'a foreign shape is refused honestly');
  const allDirty = await fail(logic.fetchesMatchday(
    () => Promise.resolve(makeTextResponse(JSON.stringify([match(1, T1, { matchID: null })])))));
  assert.match(allDirty.message, /could not be read|malformed/i, 'a matchday with zero survivors is refused honestly');
  const noResponse = await fail(logic.fetchesMatchday(
    () => Promise.resolve(null)));
  assert.match(noResponse.message, /no response/);
  const noFetch = await fail(logic.fetchesMatchday(null));
  assert.match(noFetch.message, /unavailable in this environment/);
});

function makeTextResponse(text, status, ok) {
  const bytes = new TextEncoder().encode(text);
  return {
    ok: ok === undefined ? true : !!ok,
    status: status === undefined ? 200 : status,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: bytes });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}
