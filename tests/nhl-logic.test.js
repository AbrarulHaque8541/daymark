'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let nhl;
if (typeof require === 'function') {
  nhl = require('../nhl-logic.js');
}
if (!nhl) nhl = globalThis.DaymarkNhl;

// A trimmed copy of the LIVE probed envelope shape (api-web.nhle.com
// answers with { prevDate, currentDate, nextDate, gameWeek[], games[],
// ... }). Only fields the parser reads are kept.
const REAL_GAME_OFF = {
  id: 2026020560,
  season: 20262027,
  gameType: 2,
  gameDate: '2026-12-18',
  venue: { default: 'PSD Bank Dome' },
  startTimeUTC: '2026-12-18T18:00:00Z',
  gameState: 'OFF',
  gameScheduleState: 'OK',
  awayTeam: {
    id: 16, name: { default: 'Blackhawks' }, abbrev: 'CHI', score: 5, sog: 30,
    logo: 'https://assets.nhle.com/logos/nhl/svg/CHI_light.svg'
  },
  homeTeam: {
    id: 9, name: { default: 'Senators' }, abbrev: 'OTT', score: 1, sog: 23,
    logo: 'https://assets.nhle.com/logos/nhl/svg/OTT_light.svg'
  },
  gameCenterLink: '/gamecenter/chi-vs-ott/2026/12/18/2026020560',
  gameOutcome: { lastPeriodType: 'REG' },
  period: 3,
  clock: { timeRemaining: '00:00', secondsRemaining: 0, running: false }
};
const REAL_GAME_FUT = {
  id: 2026020571,
  season: 20262027,
  gameType: 2,
  gameDate: '2026-12-19',
  venue: { default: 'TD Garden' },
  startTimeUTC: '2026-12-19T00:00:00Z',
  gameState: 'FUT',
  gameScheduleState: 'OK',
  awayTeam: { id: 10, name: { default: 'Maple Leafs' }, abbrev: 'TOR' },
  homeTeam: { id: 6, name: { default: 'Bruins' }, abbrev: 'BOS' },
  gameCenterLink: '/gamecenter/tor-vs-bos/2026/12/18/2026020571'
};
const REAL_SHAPE = {
  prevDate: '2026-12-17',
  currentDate: '2026-12-18',
  nextDate: '2026-12-19',
  gameWeek: [{ date: '2026-12-18', dayAbbrev: 'FRI', numberOfGames: 8 }],
  oddsPartners: [{ partnerId: 2, name: 'Unibet' }],
  games: [REAL_GAME_OFF, REAL_GAME_FUT]
};

function gameFor(overrides) {
  return Object.assign(JSON.parse(JSON.stringify(REAL_GAME_OFF)), overrides || {});
}
function envelope(games, overrides) {
  return Object.assign({
    prevDate: '2026-12-17',
    currentDate: '2026-12-18',
    nextDate: '2026-12-19',
    games: games
  }, overrides || {});
}

test('the module pins the keyless HTTPS NHL stats endpoint', () => {
  assert.equal(nhl.endpoint, 'https://api-web.nhle.com');
  assert.equal(nhl.scoreboardPath, '/v1/score/now');
  assert.equal(nhl.buildsScoreboardUrl(), 'https://api-web.nhle.com/v1/score/now');
  assert.ok(nhl.endpoint.indexOf('https://') === 0, 'the endpoint must be HTTPS');
  assert.equal(nhl.sourcePageUrl, 'https://www.nhl.com/scores');
});

test('the module exports the documented pure surface', () => {
  for (const name of ['buildsScoreboardUrl', 'parsesScoreboard', 'classifiesError', 'fetchesScoreboard']) {
    assert.equal(typeof nhl[name], 'function', name + ' must be a function');
  }
  assert.equal(nhl.maxPayloadBytes, 256 * 1024);
  assert.equal(nhl.defaultTimeoutMs, 10000);
  assert.equal(nhl.maxGames, 32);
  assert.equal(nhl.maxShownGames, 12);
});

test('the game state whitelist covers exactly the live-probed states', () => {
  assert.deepEqual(Object.keys(nhl.stateLabels).sort(), ['CRIT', 'FINAL', 'FUT', 'LIVE', 'OFF', 'OVER', 'PRE']);
  assert.equal(nhl.stateLabels.OFF, 'Final');
  assert.equal(nhl.stateLabels.FUT, 'Scheduled');
  assert.equal(nhl.stateLabels.LIVE, 'Live');
});

test('parsesScoreboard accepts the real envelope shape', () => {
  const parsed = nhl.parsesScoreboard(REAL_SHAPE);
  assert.equal(parsed.currentDate, '2026-12-18');
  assert.equal(parsed.prevDate, '2026-12-17');
  assert.equal(parsed.nextDate, '2026-12-19');
  assert.equal(parsed.totalCleanCount, 2);
  assert.equal(parsed.droppedCount, 0);
  assert.equal(parsed.omittedCount, 0);
  const finished = parsed.games[0];
  assert.equal(finished.id, 2026020560);
  assert.equal(finished.gameState, 'OFF');
  assert.equal(finished.awayTeam.abbrev, 'CHI');
  assert.equal(finished.awayTeam.score, 5);
  assert.equal(finished.homeTeam.name, 'Senators');
  assert.equal(finished.venue, 'PSD Bank Dome');
  assert.equal(finished.gameCenterLink, 'https://www.nhl.com/gamecenter/chi-vs-ott/2026/12/18/2026020560');
  assert.equal(finished.outcome, 'REG');
  assert.equal(finished.period, 3);
  const future = parsed.games[1];
  assert.equal(future.gameState, 'FUT');
  assert.equal(future.awayTeam.score, null, 'a scheduled game has no score');
  assert.equal(future.awayTeam.logo, null, 'a scheduled game has no logo');
  assert.equal(future.venue, 'TD Garden');
});

test('parsesScoreboard treats absent or empty games as an honest empty scoreboard', () => {
  const absent = nhl.parsesScoreboard(envelope(undefined));
  assert.deepEqual(absent.games, []);
  assert.equal(absent.totalCleanCount, 0);
  const empty = nhl.parsesScoreboard(envelope([]));
  assert.deepEqual(empty.games, []);
  const nullGames = nhl.parsesScoreboard(envelope(null));
  assert.deepEqual(nullGames.games, []);
});

test('parsesScoreboard rejects a drifted envelope, fail-closed', () => {
  assert.throws(() => nhl.parsesScoreboard(null), /malformed/);
  assert.throws(() => nhl.parsesScoreboard([]), /malformed/);
  assert.throws(() => nhl.parsesScoreboard('score'), /malformed/);
  assert.throws(() => nhl.parsesScoreboard({}), /malformed/);
  assert.throws(() => nhl.parsesScoreboard(envelope([REAL_GAME_OFF], { currentDate: 'not-a-date' })), /malformed/);
  assert.throws(() => nhl.parsesScoreboard(envelope([REAL_GAME_OFF], { currentDate: undefined })), /malformed/);
  assert.throws(() => nhl.parsesScoreboard(envelope([REAL_GAME_OFF], { currentDate: '2026-13-01' })), /malformed/);
  assert.throws(() => nhl.parsesScoreboard(envelope([REAL_GAME_OFF], { currentDate: '2026-02-30' })), /malformed/);
  assert.throws(() => nhl.parsesScoreboard(envelope([REAL_GAME_OFF], { prevDate: 'yesterday' })), /malformed/);
  assert.throws(() => nhl.parsesScoreboard(envelope([REAL_GAME_OFF], { nextDate: 42 })), /malformed/);
  assert.throws(() => nhl.parsesScoreboard(envelope('two')), /malformed/);
  const tooMany = [];
  for (let i = 0; i < 33; i += 1) tooMany.push(gameFor({ id: 1000000000 + i }));
  assert.throws(() => nhl.parsesScoreboard(envelope(tooMany)), /malformed/);
});

test('parsesScoreboard drops a game with a dirty required core and counts it honestly', () => {
  const dirty = (overrides) => gameFor(overrides);
  assert.deepEqual(
    nhl.parsesScoreboard(envelope([dirty({ id: 'x' }), REAL_GAME_FUT])).games.map((g) => g.id),
    [2026020571]
  );
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ id: 'x' }), REAL_GAME_FUT])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ season: 2627 })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ gameType: 9 })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ gameDate: '12/18/2026' })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ startTimeUTC: '2026-12-18 18:00:00' })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ gameState: 'finished' })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ awayTeam: null })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ homeTeam: { id: 9, name: { default: '' }, abbrev: 'OTT' } })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ homeTeam: { id: 9, name: { default: 'Senators' }, abbrev: 'ott' } })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ awayTeam: { id: 16, name: { default: 'Blackhawks' }, abbrev: 'CHI', score: 200 } })])).droppedCount, 1);
  assert.equal(nhl.parsesScoreboard(envelope([null, 'junk'])).droppedCount, 2);
  assert.equal(nhl.parsesScoreboard(envelope([dirty({ id: 'x' })])).totalCleanCount, 0);
});

test('parsesScoreboard degrades dirty optional fields instead of dropping the game', () => {
  const parsed = nhl.parsesScoreboard(envelope([gameFor({
    venue: { default: '' },
    gameCenterLink: 'https://evil.example.com/gamecenter',
    gameOutcome: { lastPeriodType: 'nonsense-period-type' },
    period: 0,
    awayTeam: { id: 16, name: { default: 'Blackhawks' }, abbrev: 'CHI', score: 5, logo: 'https://evil.example.com/x.svg' }
  })]));
  assert.equal(parsed.droppedCount, 0, 'a dirty optional field never drops the game');
  const game = parsed.games[0];
  assert.equal(game.venue, null, 'a dirty venue degrades to unknown');
  assert.equal(game.gameCenterLink, null, 'a non-relative game center link is refused');
  assert.equal(game.outcome, null);
  assert.equal(game.period, null, 'a dirty period degrades to unknown');
  assert.equal(game.awayTeam.logo, null, 'a non-pinned logo is dropped, never rendered');
});

test('parsesScoreboard degrades missing optional fields to null', () => {
  const parsed = nhl.parsesScoreboard(envelope([gameFor({
    venue: undefined,
    gameCenterLink: undefined,
    gameOutcome: undefined,
    period: undefined
  })]));
  const game = parsed.games[0];
  assert.equal(game.venue, null);
  assert.equal(game.gameCenterLink, null);
  assert.equal(game.outcome, null);
  assert.equal(game.period, null);
});

test('parsesScoreboard sorts games by start time and caps the shown list honestly', () => {
  const later = gameFor({ id: 2026020599, startTimeUTC: '2026-12-19T02:00:00Z' });
  const earlier = gameFor({ id: 2026020598, startTimeUTC: '2026-12-18T23:00:00Z' });
  const sorted = nhl.parsesScoreboard(envelope([later, earlier]));
  assert.deepEqual(sorted.games.map((g) => g.id), [2026020598, 2026020599], 'chronological order is enforced locally');
  const many = [];
  for (let i = 0; i < 15; i += 1) {
    many.push(gameFor({ id: 2026020500 + i, startTimeUTC: '2026-12-18T1' + String(i % 10) + ':00:00Z' }));
  }
  const capped = nhl.parsesScoreboard(envelope(many));
  assert.equal(capped.totalCleanCount, 15);
  assert.equal(capped.shownCount, 12);
  assert.equal(capped.omittedCount, 3);
  assert.equal(capped.games.length, 12);
});

test('classifiesError maps HTTP and network failures to friendly, honest text', () => {
  assert.match(nhl.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(nhl.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(nhl.classifiesError(new Error('HTTP 401')), /rejected the request/);
  assert.match(nhl.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(nhl.classifiesError(new Error('The scoreboard request timed out.')), /timed out/);
  assert.match(nhl.classifiesError(new Error('The scoreboard response was malformed.')), /could not be read/);
  assert.match(nhl.classifiesError(new Error('too large to read safely')), /too large/);
  assert.match(nhl.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable/);
  assert.equal(nhl.classifiesError(new Error('some other failure')), null);
  assert.equal(nhl.classifiesError(null), null);
});

test('fetchesScoreboard rejects a missing fetch without touching the network', async () => {
  await assert.rejects(() => nhl.fetchesScoreboard(null), /unavailable in this environment/);
  await assert.rejects(() => nhl.fetchesScoreboard(undefined), /unavailable in this environment/);
});

function streamResponse(payloadText) {
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: new TextEncoder().encode(payloadText) });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

test('fetchesScoreboard uses the pinned URL and privacy-safe fetch init', async () => {
  let seenUrl = '';
  let seenInit = null;
  const fetchImpl = (url, init) => { seenUrl = url; seenInit = init; return Promise.resolve(streamResponse(JSON.stringify(REAL_SHAPE))); };
  const parsed = await nhl.fetchesScoreboard(fetchImpl);
  assert.equal(seenUrl, 'https://api-web.nhle.com/v1/score/now');
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(seenInit.referrerPolicy, 'no-referrer');
  assert.equal(seenInit.redirect, 'error');
  assert.equal(seenInit.headers['Accept'], 'application/json');
  assert.equal(parsed.totalCleanCount, 2);
});

test('fetchesScoreboard maps an HTTP failure to the friendly message honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 503, body: null });
  await assert.rejects(
    () => nhl.fetchesScoreboard(fetchImpl),
    (error) => error.message.indexOf('server problem') !== -1 && error.originalMessage === 'HTTP 503'
  );
});

test('fetchesScoreboard rejects a malformed JSON body as unreadable', async () => {
  const fetchImpl = () => Promise.resolve(streamResponse('not json at all'));
  await assert.rejects(() => nhl.fetchesScoreboard(fetchImpl), /could not be read/);
});

test('fetchesScoreboard rejects a drifted envelope shape as malformed', async () => {
  const drifted = () => Promise.resolve(streamResponse('{"currentDate":"nope","games":[]}'));
  await assert.rejects(() => nhl.fetchesScoreboard(drifted), /could not be read/);
  const noDate = () => Promise.resolve(streamResponse('{"games":[]}'));
  await assert.rejects(() => nhl.fetchesScoreboard(noDate), /could not be read/);
});
