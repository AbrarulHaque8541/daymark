'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let rockets;
if (typeof require === 'function') {
  rockets = require('../rockets-logic.js');
}
if (!rockets) rockets = globalThis.DaymarkRockets;

function makeBody(text) {
  const bytes = new TextEncoder().encode(text);
  let sent = false;
  return {
    getReader() {
      return {
        read() {
          if (sent) return Promise.resolve({ done: true });
          sent = true;
          return Promise.resolve({ done: false, value: bytes });
        },
        cancel() { return Promise.resolve(); }
      };
    },
    cancel() { return Promise.resolve(); }
  };
}

function cleanLaunch(overrides) {
  const base = {
    id: '5aa3575e-f3ff-48ec-969f-e7e4c669f866',
    url: 'https://ll.thespacedevs.com/2.2.0/launch/5aa3575e-f3ff-48ec-969f-e7e4c669f866/',
    slug: 'electron-blacksky-gen-3-7',
    name: 'Electron | BlackSky Gen-3 7',
    status: { id: 1, name: 'Go for Launch', abbrev: 'Go' },
    last_updated: '2026-12-24T19:25:57Z',
    net: '2026-12-27T12:15:00Z',
    window_end: '2026-12-27T15:00:00Z',
    window_start: '2026-12-27T12:15:00Z',
    probability: null,
    holdreason: '',
    failreason: '',
    launch_service_provider: { id: 147, name: 'Rocket Lab', type: 'Commercial' },
    rocket: { id: 8330, configuration: { id: 33, name: 'Electron', family: 'Electron', variant: 'BH' } },
    mission: { id: 9021, name: 'BlackSky Gen-3 7', description: '' },
    pad: { id: 12, name: 'Rocket Lab Launch Complex 1A', location: { id: 11, name: 'Mahia, New Zealand' } },
    image: { url: 'https://thespacedevs-prod.example.invalid/rocket.jpg' }
  };
  return Object.assign({}, base, overrides || {});
}

test('parsesNet accepts only strict calendar-checked UTC stamps', () => {
  assert.equal(rockets.parsesNet('2026-12-27T12:15:00Z'), '2026-12-27T12:15:00Z');
  assert.equal(rockets.parsesNet('2027-01-19T19:35:00Z'), '2027-01-19T19:35:00Z');
  assert.equal(rockets.parsesNet('2026-02-29T00:00:00Z'), null, 'a non-leap Feb 29 is refused');
  assert.equal(rockets.parsesNet('2024-02-29T00:00:00Z'), '2024-02-29T00:00:00Z', 'a leap Feb 29 survives');
  assert.equal(rockets.parsesNet('2026-13-01T00:00:00Z'), null, 'month 13 is refused');
  assert.equal(rockets.parsesNet('2026-04-31T00:00:00Z'), null, 'April 31 is refused');
  assert.equal(rockets.parsesNet('2026-12-27 12:15:00Z'), null, 'a space separator is refused');
  assert.equal(rockets.parsesNet('2026-12-27T12:15:00'), null, 'a missing Z is refused');
  assert.equal(rockets.parsesNet('2026-12-27T24:00:00Z'), null, 'hour 24 is refused');
  assert.equal(rockets.parsesNet('2026-12-27T12:60:00Z'), null, 'minute 60 is refused');
  assert.equal(rockets.parsesNet('2026-12-27T12:15:61Z'), null, 'second 61 is refused');
  assert.equal(rockets.parsesNet('1999-12-31T23:59:59Z'), null, 'year 1999 is refused');
  assert.equal(rockets.parsesNet('2101-01-01T00:00:00Z'), null, 'year 2101 is refused');
  assert.equal(rockets.parsesNet('not-a-timestamp'), null);
  assert.equal(rockets.parsesNet(42), null);
  assert.equal(rockets.parsesNet(null), null);
});

test('parsesLaunch accepts a clean entry and echoes the optional core', () => {
  const entry = rockets.parsesLaunch(cleanLaunch());
  assert.equal(entry.id, '5aa3575e-f3ff-48ec-969f-e7e4c669f866');
  assert.equal(entry.name, 'Electron | BlackSky Gen-3 7');
  assert.equal(entry.net, '2026-12-27T12:15:00Z');
  assert.equal(entry.status, 'Go for Launch');
  assert.equal(entry.provider, 'Rocket Lab');
  assert.equal(entry.rocket, 'Electron');
  assert.equal(entry.rocketVariant, 'BH');
  assert.equal(entry.pad, 'Rocket Lab Launch Complex 1A');
  assert.equal(entry.location, 'Mahia, New Zealand');
});

test('parsesLaunch requires id, name and net and degrades every optional field honestly', () => {
  assert.equal(rockets.parsesLaunch(cleanLaunch({ id: 'not a uuid!' })), null, 'a dirty id drops the entry');
  assert.equal(rockets.parsesLaunch(cleanLaunch({ id: 42 })), null);
  assert.equal(rockets.parsesLaunch(cleanLaunch({ name: '' })), null);
  assert.equal(rockets.parsesLaunch(cleanLaunch({ name: ' ' + 'x' })), null);
  assert.equal(rockets.parsesLaunch(cleanLaunch({ name: 'x'.repeat(301) })), null);
  assert.equal(rockets.parsesLaunch(cleanLaunch({ name: 'line\nbreak' })), null);
  assert.equal(rockets.parsesLaunch(cleanLaunch({ net: 'yesterday' })), null);
  assert.equal(rockets.parsesLaunch(cleanLaunch({ net: '2026-12-27T12:15:00.000Z' })), null);
  const degraded = rockets.parsesLaunch(cleanLaunch({
    status: { name: 42 },
    launch_service_provider: null,
    rocket: { configuration: { name: '', variant: 9 } },
    pad: null
  }));
  assert.equal(degraded.id, '5aa3575e-f3ff-48ec-969f-e7e4c669f866', 'a clean id still survives');
  assert.equal(degraded.status, null);
  assert.equal(degraded.provider, null);
  assert.equal(degraded.rocket, null);
  assert.equal(degraded.rocketVariant, null);
  assert.equal(degraded.pad, null);
  assert.equal(degraded.location, null);
  assert.equal(rockets.parsesLaunch(null), null);
  assert.equal(rockets.parsesLaunch('text'), null);
  assert.equal(rockets.parsesLaunch([]), null);
});

test('parsesLaunch never produces an image URL', () => {
  const entry = rockets.parsesLaunch(cleanLaunch());
  const keys = Object.keys(entry);
  for (const key of keys) {
    assert.equal(/image|img|artwork|photo/i.test(key), false, 'no image field is produced: ' + key);
  }
});

test('parsesLaunches drops dirty entries with an honest count', () => {
  const parsed = rockets.parsesLaunches({ results: [
    cleanLaunch(),
    cleanLaunch({ name: 42 }),
    cleanLaunch({ net: '2026-12-27T12:15:00.000Z' }),
    cleanLaunch({ id: 'X' }),
    cleanLaunch({ id: '912a8aee-8fc2-47b4-81a5-040fa0e0a36f', name: 'Vega-C | IRIDE 1', net: '2026-12-28T09:44:25Z' })
  ] });
  assert.equal(parsed.launches.length, 2);
  assert.equal(parsed.dropped, 3);
  assert.equal(parsed.total, undefined, 'parsesLaunches does not stamp total; the fetch layer does');
});

test('parsesLaunches refuses malformed payloads and zero survivors', () => {
  assert.throws(() => rockets.parsesLaunches(null), /malformed/);
  assert.throws(() => rockets.parsesLaunches('nope'), /malformed/);
  assert.throws(() => rockets.parsesLaunches([cleanLaunch()]), /malformed/);
  assert.throws(() => rockets.parsesLaunches({}), /malformed/);
  assert.throws(() => rockets.parsesLaunches({ results: cleanLaunch() }), /malformed/);
  assert.throws(() => rockets.parsesLaunches({ results: [] }), /malformed/);
  assert.throws(() => rockets.parsesLaunches({ results: [cleanLaunch({ name: '' })] }), /no readable launches/);
  const tooMany = [];
  for (let i = 0; i < 9; i += 1) tooMany.push(cleanLaunch({ id: '912a8aee-8fc2-47b4-81a5-040fa0e0a36f' }));
  assert.throws(() => rockets.parsesLaunches({ results: tooMany }), /malformed/);
});

test('parsesLaunches sorts soonest-first and the entry cap stays at 8', () => {
  const parsed = rockets.parsesLaunches({ results: [
    cleanLaunch({ id: '912a8aee-8fc2-47b4-81a5-040fa0e0a36f', net: '2027-01-19T19:35:00Z' }),
    cleanLaunch({ id: '0825dab9-0f0f-4855-818e-3e88038d5799', net: '2026-12-27T12:15:00Z' })
  ] });
  assert.equal(parsed.launches[0].net, '2026-12-27T12:15:00Z');
  assert.equal(parsed.launches[1].net, '2027-01-19T19:35:00Z');
  assert.equal(rockets.maxEntries, 8);
});

test('classifiesError maps failure classes to friendly messages', () => {
  assert.ok(rockets.classifiesError(new Error('HTTP 429')).indexOf('limited') !== -1);
  assert.ok(rockets.classifiesError(new Error('HTTP 404')).indexOf('rejected') !== -1);
  assert.ok(rockets.classifiesError(new Error('HTTP 503')).indexOf('server problem') !== -1);
  assert.ok(rockets.classifiesError(new Error('request timed out')).indexOf('timed out') !== -1);
  assert.ok(rockets.classifiesError(new Error('data was too large')).indexOf('too large') !== -1);
  assert.ok(rockets.classifiesError(new Error('response was malformed')).indexOf('could not be read') !== -1);
  assert.ok(rockets.classifiesError(new Error('fetch is unavailable in this environment.')).indexOf('unavailable in this environment') !== -1);
  assert.equal(rockets.classifiesError(new Error('mystery')), null);
  assert.equal(rockets.classifiesError(null), null);
});

test('fetchesLaunches loads a real schedule from a stubbed fetch on the pinned URL', async () => {
  const calls = [];
  const response = {
    ok: true,
    status: 200,
    body: makeBody(JSON.stringify({ count: 2, next: null, previous: null, results: [
      cleanLaunch(),
      cleanLaunch({ id: '912a8aee-8fc2-47b4-81a5-040fa0e0a36f', name: 'Vega-C | IRIDE 1', net: '2026-12-28T09:44:25Z' }),
      cleanLaunch({ name: 42 })
    ] }))
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url: url, init: init });
    return response;
  };
  const parsed = await rockets.fetchesLaunches(fetchImpl);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=8&hide_recent_previous=true');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(parsed.launches.length, 2);
  assert.equal(parsed.dropped, 1);
  assert.equal(parsed.total, 2);
});

test('fetchesLaunches refuses non-200 responses with a typed friendly error', async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, body: makeBody('') });
  let caught = null;
  try {
    await rockets.fetchesLaunches(fetchImpl);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('rejected') !== -1);
  assert.equal(caught.originalMessage, 'HTTP 404');
});

test('fetchesLaunches refuses a fetch-less environment with a typed error', async () => {
  let caught = null;
  try {
    await rockets.fetchesLaunches(null);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('unavailable in this environment') !== -1);
});
