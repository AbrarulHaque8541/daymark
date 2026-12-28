'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let marine;
if (typeof require === 'function') {
  marine = require('../marine-logic.js');
}
if (!marine) marine = globalThis.DaymarkMarine;

test('listsSpots exposes the eight pinned coastal spots', () => {
  const spots = marine.listsSpots();
  assert.equal(spots.length, 8);
  const ids = spots.map((spot) => spot.id);
  for (const expected of ['santander', 'lisbon', 'nice', 'cornwall', 'malibu', 'honolulu', 'bondi', 'capetown']) {
    assert.ok(ids.indexOf(expected) !== -1, expected + ' must be pinned');
  }
  for (const spot of spots) {
    assert.ok(typeof spot.name === 'string' && spot.name.length > 0);
    assert.ok(typeof spot.country === 'string' && spot.country.length === 2);
  }
});

test('findsSpot resolves pinned ids and refuses unknown ones', () => {
  assert.equal(marine.findsSpot('lisbon').name, 'Lisbon');
  assert.equal(marine.findsSpot(' lisbon ').name, 'Lisbon', 'surrounding spaces are trimmed');
  assert.equal(marine.findsSpot('atlantis'), null);
  assert.equal(marine.findsSpot(''), null);
  assert.equal(marine.findsSpot(null), null);
  assert.equal(marine.findsSpot(7), null);
});

test('buildsForecastUrl pins the Open-Meteo Marine endpoint per spot', () => {
  const url = marine.buildsForecastUrl('santander');
  assert.ok(url.lastIndexOf('https://marine-api.open-meteo.com/v1/marine?', 0) === 0);
  assert.ok(url.indexOf('latitude=43.46') !== -1);
  assert.ok(url.indexOf('longitude=-3.81') !== -1);
  assert.ok(url.indexOf('hourly=wave_height,wave_direction,wave_period') !== -1);
  assert.ok(url.indexOf('timezone=UTC') !== -1);
  for (const spot of marine.spots) {
    assert.ok(marine.buildsForecastUrl(spot.id).length > 0, spot.id + ' builds a URL');
  }
});

test('buildsForecastUrl refuses anything outside the whitelist', () => {
  for (const bad of ['atlantis', '', null, undefined, 3, ['bondi'], {}]) {
    assert.throws(() => marine.buildsForecastUrl(bad), /not recognized/);
  }
});

test('parsesHourStamp is a strict calendar-checked validator', () => {
  assert.deepEqual(marine.parsesHourStamp('2026-12-28T14:00'), {
    stamp: '2026-12-28T14:00', minutesOfDay: 14 * 60, dayNumber: 20261228
  });
  assert.deepEqual(marine.parsesHourStamp('2024-02-29T09:30'), {
    stamp: '2024-02-29T09:30', minutesOfDay: 9 * 60 + 30, dayNumber: 20240229
  }, 'a leap day survives');
  assert.equal(marine.parsesHourStamp('2026-02-29T09:30'), null, 'a fake leap day is refused');
  assert.equal(marine.parsesHourStamp('2026-11-31T09:30'), null, 'a fake Nov 31 is refused');
  assert.equal(marine.parsesHourStamp('2026-13-01T09:30'), null, 'month 13 is refused');
  assert.equal(marine.parsesHourStamp('2026-12-28T24:00'), null, 'hour 24 is refused');
  assert.equal(marine.parsesHourStamp('2026-12-28T14:0a'), null, 'letter digits are refused');
  assert.equal(marine.parsesHourStamp('2026-12-28 14:00'), null, 'the separator is strict');
  assert.equal(marine.parsesHourStamp('2026-12-28T14:00:00Z'), null, 'a full ISO stamp is too long');
  assert.equal(marine.parsesHourStamp('1999-12-31T23:59'), null, 'the year floor holds');
});

test('parsesNumber bounds and degrades honestly', () => {
  assert.equal(marine.parsesNumber(1.234, 0, 30), 1.23);
  assert.equal(marine.parsesNumber(0, 0, 30), 0);
  assert.equal(marine.parsesNumber('1.2', 0, 30), null, 'strings are refused');
  assert.equal(marine.parsesNumber(31, 0, 30), null);
  assert.equal(marine.parsesNumber(-1, 0, 30), null);
  assert.equal(marine.parsesNumber(Infinity, 0, 30), null);
  assert.equal(marine.parsesNumber(NaN, 0, 30), null);
  assert.equal(marine.parsesNumber(null, 0, 30), null);
  assert.equal(marine.parsesNumber(undefined, 0, 360), null);
});

test('parsesHourly keeps clean hours and drops dirty ones with a count', () => {
  const parsed = marine.parsesHourly({
    hourly: {
      time: ['2026-12-28T00:00', 'dirty', '2026-12-28T02:00'],
      wave_height: [0.7, 1.1, 'oops'],
      wave_direction: [180, 200, 220],
      wave_period: [6.5, 7, 7.5]
    }
  });
  assert.equal(parsed.hours.length, 1);
  assert.equal(parsed.dropped, 2);
  assert.equal(parsed.hours[0].height, 0.7);
  assert.equal(parsed.hours[0].direction, 180);
});

test('parsesHourly tolerates missing optional arrays', () => {
  const parsed = marine.parsesHourly({
    hourly: { time: ['2026-12-28T05:00'], wave_height: [1.4] }
  });
  assert.equal(parsed.hours.length, 1);
  assert.equal(parsed.hours[0].direction, null);
  assert.equal(parsed.hours[0].period, null);
});

test('parsesHourly refuses malformed envelopes', () => {
  for (const bad of [null, 'x', 42, [], {}, { hourly: null }, { hourly: {} }, { hourly: { time: [] } },
    { hourly: { time: new Array(49).fill('2026-12-28T00:00') } }]) {
    assert.throws(() => marine.parsesHourly(bad), /malformed/);
  }
});

test('picksUpcomingHour walks forward and falls back honestly', () => {
  const hours = [
    { time: '2026-12-28T10:00', minutesOfDay: 600, dayNumber: 20261228, height: 1 },
    { time: '2026-12-28T11:00', minutesOfDay: 660, dayNumber: 20261228, height: 1.2 },
    { time: '2026-12-28T12:00', minutesOfDay: 720, dayNumber: 20261228, height: 1.4 }
  ];
  assert.equal(marine.picksUpcomingHour(hours, '2026-12-28T10:30').time, '2026-12-28T11:00');
  assert.equal(marine.picksUpcomingHour(hours, '2026-12-28T09:00').time, '2026-12-28T10:00');
  assert.equal(marine.picksUpcomingHour(hours, '2026-12-28T23:00').time, '2026-12-28T12:00');
  assert.equal(marine.picksUpcomingHour(hours, 'not a stamp').time, '2026-12-28T10:00');
  assert.equal(marine.picksUpcomingHour([], '2026-12-28T10:30'), null);
});

test('describesCompass maps degrees onto eight points', () => {
  assert.equal(marine.describesCompass(0), 'N');
  assert.equal(marine.describesCompass(90), 'E');
  assert.equal(marine.describesCompass(135), 'SE');
  assert.equal(marine.describesCompass(315), 'NW');
  assert.equal(marine.describesCompass(null), null);
});

test('parsesForecast returns the next readable hour', () => {
  const record = marine.parsesForecast({
    hourly: {
      time: ['2026-12-28T10:00', '2026-12-28T11:00'],
      wave_height: [0.8, 1.0],
      wave_direction: [175, 185],
      wave_period: [6.5, 7]
    }
  }, '2026-12-28T10:05');
  assert.equal(record.time, '2026-12-28T11:00');
  assert.equal(record.height, 1);
  assert.equal(record.direction, 185);
  assert.equal(record.compass, 'S');
  assert.equal(record.period, 7);
  assert.equal(record.droppedHours, 0);
  assert.equal(record.readableHours, 2);
});

test('parsesForecast refuses a forecast with zero readable hours', () => {
  assert.throws(() => marine.parsesForecast({
    hourly: { time: ['dirty'], wave_height: ['oops'] }
  }, '2026-12-28T10:05'), /no readable wave hours/);
});

test('classifiesError maps failures to friendly text', () => {
  assert.ok(marine.classifiesError(new Error('HTTP 429')).indexOf('limited') !== -1);
  assert.ok(marine.classifiesError(new Error('HTTP 404')).indexOf('rejected') !== -1);
  assert.ok(marine.classifiesError(new Error('HTTP 503')).indexOf('server problem') !== -1);
  assert.ok(marine.classifiesError(new Error('The request timed out.')).indexOf('timed out') !== -1);
  assert.ok(marine.classifiesError(new Error('The marine forecast response was malformed.')).indexOf('could not be read') !== -1);
  assert.ok(marine.classifiesError(new Error('The marine forecast was too large to read safely.')).indexOf('too large') !== -1);
  assert.ok(marine.classifiesError(new Error('fetch is unavailable in this environment.')).indexOf('unavailable') !== -1);
  assert.equal(marine.classifiesError(new Error('mystery')), null);
  assert.equal(marine.classifiesError(null), null);
});

test('fetchesForecast requires fetch and a whitelisted spot', async () => {
  await assert.rejects(() => marine.fetchesForecast(null, 'lisbon', '2026-12-28T10:00'), /unavailable/);
  await assert.rejects(() => marine.fetchesForecast(() => {}, 'atlantis', ''), /pinned coastal spots/);
});

test('fetchesForecast parses a clean payload end to end', async () => {
  const payload = JSON.stringify({
    hourly: {
      time: ['2026-12-28T09:00', '2026-12-28T10:00'],
      wave_height: [0.5, 0.9],
      wave_direction: [200, 210],
      wave_period: [5, 5.5]
    }
  });
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: url, options: options });
    return {
      ok: true,
      status: 200,
      body: {
        cancel: () => ({ catch: () => {} }),
        getReader() {
          const encoder = new TextEncoder();
          let done = false;
          return {
            read: async () => {
              if (done) return { done: true, value: undefined };
              done = true;
              return { done: false, value: encoder.encode(payload) };
            }
          };
        }
      }
    };
  };
  const record = await marine.fetchesForecast(fetchImpl, 'santander', '2026-12-28T10:05');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.indexOf('https://marine-api.open-meteo.com/') === 0);
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(record.height, 0.9);
  assert.equal(record.time, '2026-12-28T10:00');
  assert.equal(record.compass, 'SW');
});

test('fetchesForecast surfaces friendly HTTP failures', async () => {
  const fetchImpl = async () => ({ ok: false, status: 429 });
  await assert.rejects(() => marine.fetchesForecast(fetchImpl, 'nice', ''), /limited/);
});

test('fetchesForecast arms an abort signal and maps timeouts', async () => {
  let signalSeen = false;
  const fetchImpl = async (url, options) => {
    signalSeen = Boolean(options.signal && typeof options.signal.throwIfAborted === 'function');
    const error = new Error('The marine request timed out.');
    throw error;
  };
  await assert.rejects(() => marine.fetchesForecast(fetchImpl, 'malibu', ''), (error) => {
    return signalSeen && error.message.indexOf('timed out') !== -1;
  });
});
