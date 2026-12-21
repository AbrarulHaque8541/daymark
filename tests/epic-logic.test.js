'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let logic;
if (typeof require === 'function') {
  logic = require('../epic-logic.js');
}
if (!logic) logic = globalThis.DaymarkEpic;

const HAPPY_IDENTIFIER = '20261218002713';
const HAPPY_PAYLOAD = [
  {
    identifier: HAPPY_IDENTIFIER,
    caption: 'This image was taken by NASA\'s EPIC camera onboard the NOAA DSCOVR spacecraft',
    image: 'epic_1b_' + HAPPY_IDENTIFIER,
    version: '04',
    centroid_coordinates: { lat: -28.54248, lon: 175.209961 },
    dscovr_j2000_position: { x: -39864.85, y: -1211511.49, z: -660146.0 },
    lunar_j2000_position: { x: 383276.94, y: 20960.48, z: 34726.51 },
    sun_j2000_position: { x: -11024359.52, y: -134688172.08, z: -58384072.7 },
    attitude_quaternions: { q0: -0.717147, q1: -0.615364, q2: -0.327052, q3: 0.007488 },
    date: '2026-12-18 00:22:24',
    coords: { centroid_coordinates: { lat: -28.54248, lon: 175.209961 } }
  },
  {
    identifier: '20261217221418',
    caption: 'Older observation, skipped cleanly',
    image: 'epic_1b_20261217221418',
    version: '04',
    date: '2026-12-17 22:14:18'
  }
];

const HAPPY_IMAGE_URL = 'https://epic.gsfc.nasa.gov/archive/natural/2026/12/18/jpg/epic_1b_'
  + HAPPY_IDENTIFIER + '.jpg';

function makeTextResponse(text, ok) {
  return {
    ok: ok === undefined ? true : !!ok,
    status: ok === undefined ? 200 : (ok ? 200 : 404),
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            const bytes = new TextEncoder().encode(text);
            return Promise.resolve({ done: false, value: bytes });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

function stubFetch(payloadText, seenUrls) {
  return function (url) {
    if (seenUrls) seenUrls.push(url);
    return Promise.resolve(makeTextResponse(payloadText));
  };
}

test('the epic module pins the keyless HTTPS NASA EPIC endpoint', () => {
  assert.equal(logic.endpoint, 'https://epic.gsfc.nasa.gov/api/natural');
  assert.equal(logic.archivePrefix, 'https://epic.gsfc.nasa.gov/archive/natural/');
  assert.equal(logic.sourcePageUrl, 'https://epic.gsfc.nasa.gov/');
  assert.equal(logic.imageExtension, 'jpg');
});

test('the epic module exports the documented pure surface', () => {
  for (const name of ['buildsArchiveUrl', 'parsesEpic', 'classifiesError', 'fetchesEpic']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
  assert.equal(logic.maxEntries, 24);
  assert.equal(logic.identifierDigits, 14);
  assert.equal(logic.maxCaptionChars, 500);
});

test('parsesIdentifier accepts only real EPIC observation days', () => {
  assert.equal(logic.buildsArchiveUrl(HAPPY_IDENTIFIER), HAPPY_IMAGE_URL);
  assert.equal(
    logic.buildsArchiveUrl('20240229003633'),
    'https://epic.gsfc.nasa.gov/archive/natural/2024/02/29/jpg/epic_1b_20240229003633.jpg',
    'a leap day is accepted');
  assert.throws(() => logic.buildsArchiveUrl('20250229003633'), /pinned format/, 'a non-leap Feb 29 is refused');
  assert.throws(() => logic.buildsArchiveUrl('20140101000000'), /pinned format/, 'before EPIC existed is refused');
  assert.throws(() => logic.buildsArchiveUrl('21100101000000'), /pinned format/, 'the far future is refused');
  assert.throws(() => logic.buildsArchiveUrl('20261301000000'), /pinned format/, 'month 13 is refused');
  assert.throws(() => logic.buildsArchiveUrl('20260431000000'), /pinned format/, 'April 31 is refused');
  assert.throws(() => logic.buildsArchiveUrl('2026121800276x'), /pinned format/, 'letters are refused');
  assert.throws(() => logic.buildsArchiveUrl('202612180027'), /pinned format/, '13 digits are refused');
  assert.throws(() => logic.buildsArchiveUrl(20261218002713), /pinned format/, 'numbers are refused');
  assert.throws(() => logic.buildsArchiveUrl(null), /pinned format/);
});

test('parsesEpic accepts the live envelope shape and keeps clean optional fields', () => {
  const parsed = logic.parsesEpic(HAPPY_PAYLOAD);
  assert.equal(parsed.identifier, HAPPY_IDENTIFIER);
  assert.equal(parsed.image, 'epic_1b_' + HAPPY_IDENTIFIER);
  assert.equal(parsed.imageUrl, HAPPY_IMAGE_URL);
  assert.equal(parsed.takenAt, '2026-12-18 00:22:24');
  assert.equal(parsed.dateDisplay, '2026-12-18 00:22');
  assert.equal(parsed.caption, 'This image was taken by NASA\'s EPIC camera onboard the NOAA DSCOVR spacecraft');
  assert.equal(parsed.version, '04');
  assert.equal(parsed.centroidLat, -28.54248);
  assert.equal(parsed.centroidLon, 175.209961);
  assert.equal(parsed.sourceUrl, 'https://epic.gsfc.nasa.gov/');
});

test('parsesEpic refuses envelope shape drift', () => {
  assert.throws(() => logic.parsesEpic('not an array'), /malformed/);
  assert.throws(() => logic.parsesEpic(null), /malformed/);
  assert.throws(() => logic.parsesEpic([]), /malformed/, 'an empty observation list is refused');
  const tooMany = [];
  for (let i = 0; i < 25; i += 1) tooMany.push(HAPPY_PAYLOAD[0]);
  assert.throws(() => logic.parsesEpic(tooMany), /malformed/, 'more than 24 entries are refused');
  assert.throws(() => logic.parsesEpic([{ identifier: 'nonsense' }]), /malformed/,
    'no clean observation means the payload is refused');
});

test('parsesEpic requires the image name to spell epic_1b_ plus the identifier', () => {
  const single = [HAPPY_PAYLOAD[0]];
  const lying = JSON.parse(JSON.stringify(single));
  lying[0].image = 'epic_1b_20261217221418';
  assert.throws(() => logic.parsesEpic(lying), /malformed/, 'a mismatched image name is refused');
  const missing = JSON.parse(JSON.stringify(single));
  delete missing[0].image;
  assert.throws(() => logic.parsesEpic(missing), /malformed/, 'a missing image name is refused');
});

test('parsesEpic requires a strict, calendar-honest observation date matching the identifier day', () => {
  const single = [HAPPY_PAYLOAD[0]];
  const wrongDay = JSON.parse(JSON.stringify(single));
  wrongDay[0].date = '2026-12-17 00:22:24';
  assert.throws(() => logic.parsesEpic(wrongDay), /malformed/, 'a mismatched day is refused');
  const shaped = JSON.parse(JSON.stringify(single));
  shaped[0].date = '2026-12-18T00:22:24';
  assert.throws(() => logic.parsesEpic(shaped), /malformed/, 'an ISO-T shape is refused');
  const calendar = JSON.parse(JSON.stringify(single));
  calendar[0].date = '2026-02-30 00:22:24';
  assert.throws(() => logic.parsesEpic(calendar), /malformed/, 'February 30 is refused');
  const missing = JSON.parse(JSON.stringify(single));
  delete missing[0].date;
  assert.throws(() => logic.parsesEpic(missing), /malformed/, 'a missing date is refused');
});

test('parsesEpic degrades dirty optional fields to null instead of dropping the draw', () => {
  const dirty = JSON.parse(JSON.stringify(HAPPY_PAYLOAD));
  dirty[0].caption = 42;
  dirty[0].version = new Array(12).join('x');
  dirty[0].centroid_coordinates = { lat: 'north', lon: 999 };
  const parsed = logic.parsesEpic(dirty);
  assert.equal(parsed.identifier, HAPPY_IDENTIFIER, 'the core still parses');
  assert.equal(parsed.caption, null);
  assert.equal(parsed.version, null);
  assert.equal(parsed.centroidLat, null);
  assert.equal(parsed.centroidLon, null);
});

test('parsesEpic skips a dirty first observation and keeps a clean second one', () => {
  const mixed = JSON.parse(JSON.stringify(HAPPY_PAYLOAD));
  mixed[0].image = 'epic_1b_99999999999999';
  const parsed = logic.parsesEpic(mixed);
  assert.equal(parsed.identifier, '20261217221418', 'the second observation wins');
  assert.equal(
    parsed.imageUrl,
    'https://epic.gsfc.nasa.gov/archive/natural/2026/12/17/jpg/epic_1b_20261217221418.jpg');
});

test('fetchesEpic hits exactly the pinned keyless endpoint', async () => {
  const seenUrls = [];
  const fetch = stubFetch(JSON.stringify(HAPPY_PAYLOAD), seenUrls);
  const parsed = await logic.fetchesEpic(fetch);
  assert.equal(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://epic.gsfc.nasa.gov/api/natural');
  assert.equal(parsed.identifier, HAPPY_IDENTIFIER);
});

test('fetchesEpic refuses to reach the network without fetch', async () => {
  await assert.rejects(() => logic.fetchesEpic(undefined), /fetch is unavailable/);
  await assert.rejects(() => logic.fetchesEpic('not a function'), /fetch is unavailable/);
});

test('fetchesEpic surfaces server problems with a friendly message', async () => {
  const fetch = function () {
    return Promise.resolve({ ok: false, status: 503, body: null });
  };
  await assert.rejects(() => logic.fetchesEpic(fetch), /server problem/);
});

test('fetchesEpic reports malformed payloads honestly', async () => {
  const fetch = stubFetch('{"not":"an array"}');
  await assert.rejects(() => logic.fetchesEpic(fetch), /could not be read/);
});

test('classifiesError maps the known failure classes and passes others through', () => {
  assert.match(logic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(logic.classifiesError(new Error('The request timed out.')), /timed out/);
  assert.match(logic.classifiesError(new Error('The EPIC response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('payload too large to read safely')), /too large to read safely/);
  assert.equal(logic.classifiesError(new Error('something else')), null);
  assert.equal(logic.classifiesError(null), null);
});
