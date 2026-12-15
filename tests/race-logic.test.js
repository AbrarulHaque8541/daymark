'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let race;
if (typeof require === 'function') {
  race = require('../race-logic.js');
}
if (!race) race = globalThis.DaymarkRace;

function sampleRace(overrides) {
  const base = {
    season: '2026',
    round: '14',
    url: 'https://en.wikipedia.org/wiki/2026_Italian_Grand_Prix',
    raceName: 'Italian Grand Prix',
    Circuit: {
      circuitId: 'monza',
      url: 'https://en.wikipedia.org/wiki/Monza_Circuit',
      circuitName: 'Autodromo Nazionale Monza',
      Location: { lat: '45.6156', long: '9.2811', locality: 'Monza', country: 'Italy' }
    },
    date: '2026-09-06',
    time: '13:00:00Z',
    FirstPractice: { date: '2026-09-04', time: '12:30:00Z' },
    SecondPractice: { date: '2026-09-04', time: '16:00:00Z' },
    ThirdPractice: { date: '2026-09-05', time: '12:30:00Z' },
    Qualifying: { date: '2026-09-05', time: '16:00:00Z' }
  };
  if (!overrides) return base;
  return Object.assign({}, base, overrides);
}

function samplePayload(races, overrides) {
  const table = { season: '2026', Races: races || [sampleRace(), sampleRace({ round: '15', date: '2026-09-20', raceName: 'Spanish Grand Prix', url: 'https://en.wikipedia.org/wiki/2026_Spanish_Grand_Prix' })] };
  const base = { MRData: { xmlns: '', series: 'f1', url: race.endpoint, limit: '40', offset: '0', total: String(table.Races.length), RaceTable: table } };
  if (!overrides) return base;
  return Object.assign({}, base, overrides);
}

test('the module pins the keyless HTTPS Ergast-compatible endpoint', () => {
  assert.equal(race.endpoint, 'https://api.jolpi.ca/ergast/f1/current.json?limit=40');
  assert.ok(race.docUrl.indexOf('https://api.jolpi.ca/') === 0, 'the doc link must stay on the public mirror host');
});

test('the module exports the documented pure surface', () => {
  for (const name of ['buildsSeasonUrl', 'parsesCalendar', 'picksNextRace', 'describesRace', 'classifiesError', 'fetchesNextRace']) {
    assert.equal(typeof race[name], 'function', name + ' must be a function');
  }
  assert.equal(race.maxPayloadBytes, 256 * 1024);
  assert.equal(race.defaultTimeoutMs, 10000);
});

test('the season URL builder is fully pinned with no free text', () => {
  const url = race.buildsSeasonUrl();
  assert.equal(url, race.endpoint);
  assert.equal(url.split('?').length - 1, 1, 'exactly one query string');
  assert.ok(url.indexOf('limit=40') !== -1, 'the calendar read is bounded');
});

test('a healthy envelope parses into a clean calendar', () => {
  const calendar = race.parsesCalendar(samplePayload());
  assert.equal(calendar.season, '2026');
  assert.equal(calendar.races.length, 2);
  assert.equal(calendar.races[0].raceName, 'Italian Grand Prix');
  assert.equal(calendar.races[0].round, 14);
  assert.equal(calendar.races[0].country, 'Italy');
  assert.deepEqual(calendar.races[0].qualifying, { date: '2026-09-05', time: '16:00:00Z' });
  assert.equal(calendar.races[0].sprint, null);
});

test('dirty envelopes are rejected fail-closed', () => {
  assert.throws(() => race.parsesCalendar(null), /malformed/);
  assert.throws(() => race.parsesCalendar([]), /malformed/);
  assert.throws(() => race.parsesCalendar('ok'), /malformed/);
  assert.throws(() => race.parsesCalendar({ MRData: null }), /malformed/);
  assert.throws(() => race.parsesCalendar({ MRData: { series: 'f2', RaceTable: { season: '2026', Races: [sampleRace()] } } }), /malformed/);
  assert.throws(() => race.parsesCalendar({ MRData: { series: 'f1', RaceTable: null } }), /malformed/);
  assert.throws(() => race.parsesCalendar({ MRData: { series: 'f1', RaceTable: { season: '20x6', Races: [sampleRace()] } } }), /malformed/);
  assert.throws(() => race.parsesCalendar({ MRData: { series: 'f1', RaceTable: { season: '2026', Races: [] } } }), /empty or malformed/);
  assert.throws(() => race.parsesCalendar({ MRData: { series: 'f1', RaceTable: { season: '2026', Races: new Array(41).fill(sampleRace()) } } }), /empty or malformed/);
});

test('a dirty race field rejects the whole calendar', () => {
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ season: '2027' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ round: 'x' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ round: '123' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ url: 'http://en.wikipedia.org/wiki/x' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ url: 'https://evil.example.com/wiki/x' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ raceName: '' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ raceName: 42 })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ Circuit: null })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ Circuit: { circuitName: 'x', Location: null } })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ Circuit: { circuitName: 'x', Location: { locality: 'Monza' } } })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ date: '2026-13-40' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ date: '06-09-2026' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ time: '25:00:00Z' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace({ time: '13:00' })])), /malformed/);
  assert.throws(() => race.parsesCalendar(samplePayload([sampleRace(), sampleRace({ round: '15', date: '2026-01-01' })])), /date order/);
});

test('optional race fields degrade honestly', () => {
  const calendar = race.parsesCalendar(samplePayload([sampleRace({ time: null, Qualifying: null, ThirdPractice: undefined, SecondPractice: undefined, FirstPractice: undefined })]));
  assert.equal(calendar.races[0].raceTime, null);
  assert.equal(calendar.races[0].qualifying, null);
  const sprint = race.parsesCalendar(samplePayload([sampleRace({ Sprint: { date: '2026-09-05', time: '15:30:00Z' } })]));
  assert.deepEqual(sprint.races[0].sprint, { date: '2026-09-05', time: '15:30:00Z' });
  const dirtySprint = race.parsesCalendar(samplePayload([sampleRace({ Sprint: { date: 'nope' } })]));
  assert.equal(dirtySprint.races[0].sprint, null, 'a dirty optional session is dropped, not fatal');
});

test('picksNextRace takes the first race on or after today', () => {
  const calendar = race.parsesCalendar(samplePayload());
  const pick = race.picksNextRace(calendar, '2026-08-01');
  assert.equal(pick.seasonComplete, false);
  assert.equal(pick.race.raceName, 'Italian Grand Prix');
  assert.equal(pick.pastCount, 0);
  const later = race.picksNextRace(calendar, '2026-09-07');
  assert.equal(later.race.raceName, 'Spanish Grand Prix');
  assert.equal(later.pastCount, 1);
  const sameDay = race.picksNextRace(calendar, '2026-09-06');
  assert.equal(sameDay.race.raceName, 'Italian Grand Prix', 'race day itself still counts as upcoming');
});

test('a finished season is an honest empty pick, never a fabricated race', () => {
  const calendar = race.parsesCalendar(samplePayload());
  const pick = race.picksNextRace(calendar, '2026-12-01');
  assert.equal(pick.seasonComplete, true);
  assert.equal(pick.race, null);
  assert.equal(pick.pastCount, 2);
});

test('picksNextRace refuses a malformed today date or calendar', () => {
  const calendar = race.parsesCalendar(samplePayload());
  assert.throws(() => race.picksNextRace(calendar, 'tomorrow'), /malformed/);
  assert.throws(() => race.picksNextRace(calendar, '2026-2-1'), /malformed/);
  assert.throws(() => race.picksNextRace(null, '2026-08-01'), /malformed/);
});

test('describesRace renders honest, bounded lines', () => {
  const calendar = race.parsesCalendar(samplePayload());
  const lines = race.describesRace(calendar.races[0]);
  assert.equal(lines.length, 4);
  assert.equal(lines[0], 'Italian Grand Prix (round 14)');
  assert.equal(lines[1], 'Autodromo Nazionale Monza, Monza, Italy');
  assert.equal(lines[2], 'Race: 2026-09-06 13:00:00Z UTC');
  assert.equal(lines[3], 'Qualifying: 2026-09-05 16:00:00Z UTC');
  assert.deepEqual(race.describesRace(null), []);
  const noTime = race.parsesCalendar(samplePayload([sampleRace({ time: null })]));
  assert.equal(race.describesRace(noTime.races[0])[2], 'Race: 2026-09-06 UTC');
});

test('classifiesError maps every failure class to a friendly line', () => {
  assert.equal(race.classifiesError(new Error('HTTP 429')), 'The public race API limited this request. Try again in a moment.');
  assert.equal(race.classifiesError(new Error('HTTP 403')), 'The public race API limited this request. Try again in a moment.');
  assert.equal(race.classifiesError(new Error('HTTP 404')), 'The race calendar was not found. Try again in a moment.');
  assert.equal(race.classifiesError(new Error('HTTP 418')), 'The race API rejected the request (HTTP 418)');
  assert.equal(race.classifiesError(new Error('HTTP 503')), 'The race API had a server problem. Try again in a moment.');
  assert.equal(race.classifiesError(new Error('The race request timed out.')), 'The request timed out. Check your connection and try again.');
  assert.equal(race.classifiesError(new Error('The race calendar was malformed.')), 'The race calendar could not be read. Try again in a moment.');
  assert.equal(race.classifiesError(new Error('The race calendar was too large to read safely. Try again later.')), 'The race calendar was too large to read safely. Try again later.');
  assert.equal(race.classifiesError(new Error('fetch is unavailable in this environment.')), 'The race card is unavailable in this environment.');
  assert.equal(race.classifiesError(new Error('something else')), null);
});

function makeTextResponse(text) {
  const bytes = new TextEncoder().encode(text);
  return {
    ok: true,
    status: 200,
    headers: { get: () => String(text.length) },
    body: {
      getReader: () => {
        let done = false;
        return {
          read: async () => {
            if (done) return { done: true };
            done = true;
            return { done: false, value: bytes };
          },
          cancel: async () => {}
        };
      },
      cancel: async () => {}
    }
  };
}

test('fetchNextRace runs the pinned request and returns the local pick', async () => {
  const calls = [];
  const fetchImpl = (url, init) => {
    calls.push({ url: url, init: init });
    return Promise.resolve(makeTextResponse(JSON.stringify(samplePayload())));
  };
  const pick = await race.fetchesNextRace(fetchImpl, '2026-08-01');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, race.endpoint);
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(pick.race.raceName, 'Italian Grand Prix');
});

test('fetchNextRace refuses a missing fetch instead of reaching the network blindly', async () => {
  await assert.rejects(() => race.fetchesNextRace(null, '2026-08-01'), /unavailable in this environment/);
  await assert.rejects(() => race.fetchesNextRace('not a function', '2026-08-01'), /unavailable in this environment/);
});

test('fetchNextRace surfaces HTTP failures for the friendly classifier', async () => {
  await assert.rejects(
    () => race.fetchesNextRace(() => Promise.resolve({ ok: false, status: 503 }), '2026-08-01'),
    /HTTP 503/
  );
});

test('fetchNextRace rejects a dirty calendar payload', async () => {
  const dirty = samplePayload([sampleRace({ date: 'not-a-date' })]);
  await assert.rejects(
    () => race.fetchesNextRace(() => Promise.resolve(makeTextResponse(JSON.stringify(dirty))), '2026-08-01'),
    /malformed/
  );
});
