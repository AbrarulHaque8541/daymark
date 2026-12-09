'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const postal = require('../postal-logic.js');

// Minimal UTF-8 encoder so streamed fixtures stay honest on every Node
// version without depending on TextEncoder.
function utf8Bytes(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) {
        code = 0x10000 + ((code - 0xD800) * 0x400) + (next - 0xDC00);
        i += 1;
      }
    }
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F));
    else if (code < 0x10000) bytes.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F));
    else bytes.push(0xF0 | (code >> 18), 0x80 | ((code >> 12) & 0x3F), 0x80 | (code & 0x3F));
  }
  return new Uint8Array(bytes);
}

function streamResponse(text, opts) {
  const o = opts || {};
  let given = o.ok === false ? undefined : text;
  return {
    ok: !o || o.ok !== false,
    status: o.status === undefined ? 200 : o.status,
    headers: { get: () => null },
    body: {
      getReader() {
        return {
          releaseLock() {},
          async read() {
            if (given === undefined || given === null) return { done: true };
            const chunk = given;
            given = null;
            return { value: utf8Bytes(chunk), done: false };
          }
        };
      }
    }
  };
}

const FIXTURE_US = JSON.stringify({
  country: 'United States',
  'country abbreviation': 'US',
  'post code': '90210',
  places: [
    { 'place name': 'Beverly Hills', longitude: '-118.4065', latitude: '34.0901', state: 'California', 'state abbreviation': 'CA' },
    { 'place name': 'Los Angeles', longitude: '-118.2437', latitude: '34.0522', state: 'California', 'state abbreviation': 'CA' }
  ]
});

test('normalizeCountryCode accepts real two-letter codes and refuses junk', () => {
  assert.equal(postal.normalizeCountryCode('  in '), 'in');
  assert.equal(postal.normalizeCountryCode('US'), 'us');
  assert.equal(postal.normalizeCountryCode(''), null);
  assert.equal(postal.normalizeCountryCode('i'), null);
  assert.equal(postal.normalizeCountryCode('ind'), null);
  assert.equal(postal.normalizeCountryCode('1n'), null);
  assert.equal(postal.normalizeCountryCode('in\tmore'), null);
  assert.equal(postal.normalizeCountryCode(null), null);
});

test('normalizePostalCode trims, uppercases and folds inner whitespace', () => {
  assert.equal(postal.normalizePostalCode('  110001 '), '110001');
  assert.equal(postal.normalizePostalCode('ec1a 1bb'), 'EC1A 1BB');
  assert.equal(postal.normalizePostalCode('SW1A   1AA'), 'SW1A 1AA');
});

test('normalizePostalCode refuses short, long, empty and dirty codes', () => {
  assert.equal(postal.normalizePostalCode(''), null);
  assert.equal(postal.normalizePostalCode('a'), null);
  assert.equal(postal.normalizePostalCode('a'.repeat(11)), null);
  assert.equal(postal.normalizePostalCode('11-001'), null);
  assert.equal(postal.normalizePostalCode('1100!1'), null);
  assert.equal(postal.normalizePostalCode('1100\n1'), null);
  assert.equal(postal.normalizePostalCode(110001), null);
});

test('buildPostalUrl builds the HTTPS endpoint and explains bad input', () => {
  assert.equal(postal.buildPostalUrl('in', '110001'), 'https://api.zippopotam.us/in/110001');
  assert.equal(postal.buildPostalUrl('US', '90210'), 'https://api.zippopotam.us/us/90210');
  assert.throws(() => postal.buildPostalUrl('india', '110001'), /supported two-letter country/);
  assert.throws(() => postal.buildPostalUrl('in', '11-001'), /2 and 10 characters/);
});

test('roundTo rounds half away from zero and refuses non-finite values', () => {
  assert.equal(postal.roundTo(-12.25, 1), -12.3);
  assert.equal(postal.roundTo(12.25, 1), 12.3);
  assert.equal(postal.roundTo(34.09015, 4), 34.0902);
  assert.equal(postal.roundTo(Number('nope'), 4), null);
  assert.equal(postal.roundTo(Infinity, 4), null);
  assert.equal(postal.roundTo('34.0901', 4), null);
});

test('parseCoordinate accepts only in-range decimal strings', () => {
  assert.equal(postal.parseCoordinate('34.0901', -90, 90), 34.0901);
  assert.equal(postal.parseCoordinate(' -118.4065 ', -180, 180), -118.4065);
  assert.equal(postal.parseCoordinate('91', -90, 90), null);
  assert.equal(postal.parseCoordinate('-181', -180, 180), null);
  assert.equal(postal.parseCoordinate('34e2', -90, 90), null);
  assert.equal(postal.parseCoordinate('', -90, 90), null);
  assert.equal(postal.parseCoordinate(34.09, -90, 90), null);
});

test('parsePostal reads the documented envelope with places', () => {
  const parsed = postal.parsePostal(JSON.parse(FIXTURE_US), '90210', 'us');
  assert.equal(parsed.country, 'United States');
  assert.equal(parsed.countryAbbreviation, 'US');
  assert.equal(parsed.postalCode, '90210');
  assert.equal(parsed.places.length, 2);
  assert.equal(parsed.places[0].name, 'Beverly Hills');
  assert.equal(parsed.places[0].state, 'California');
  assert.equal(parsed.places[0].stateAbbr, 'CA');
  assert.equal(parsed.places[0].latitude, 34.0901);
  assert.equal(parsed.places[0].longitude, -118.4065);
  assert.equal(parsed.placesOmitted, 0);
  assert.equal(parsed.truncatedFields, 0);
});

test('parsePostal tolerates a place without state or abbreviation', () => {
  const payload = JSON.parse(FIXTURE_US);
  delete payload.places[1].state;
  delete payload.places[1]['state abbreviation'];
  const parsed = postal.parsePostal(payload, '90210', 'us');
  assert.equal(parsed.places[1].state, '');
  assert.equal(parsed.places[1].stateAbbr, '');
});

test('parsePostal caps the shown places and discloses the rest', () => {
  const payload = JSON.parse(FIXTURE_US);
  for (let i = 0; i < 8; i += 1) {
    payload.places.push({ 'place name': 'Filler ' + i, longitude: '-118.0', latitude: '34.0', state: 'California', 'state abbreviation': 'CA' });
  }
  const parsed = postal.parsePostal(payload, '90210', 'us');
  assert.equal(parsed.places.length, postal.MAX_PLACES);
  assert.equal(parsed.placesOmitted, payload.places.length - postal.MAX_PLACES);
});

test('parsePostal rejects malformed payloads fail-closed', () => {
  assert.throws(() => postal.parsePostal(null, '90210', 'us'), /malformed/);
  assert.throws(() => postal.parsePostal([], '90210', 'us'), /malformed/);
  assert.throws(() => postal.parsePostal({}, '90210', 'us'), /malformed/);
  const payload = JSON.parse(FIXTURE_US);
  payload['post code'] = '99999';
  assert.throws(() => postal.parsePostal(payload, '90210', 'us'), /malformed/);
  const wrongCountry = JSON.parse(FIXTURE_US);
  wrongCountry['country abbreviation'] = 'XX';
  assert.throws(() => postal.parsePostal(wrongCountry, '90210', 'us'), /malformed/);
  const noPlaces = JSON.parse(FIXTURE_US);
  noPlaces.places = [];
  assert.throws(() => postal.parsePostal(noPlaces, '90210', 'us'), /No place found/);
  const dirtyName = JSON.parse(FIXTURE_US);
  dirtyName.places[0]['place name'] = '   ';
  assert.throws(() => postal.parsePostal(dirtyName, '90210', 'us'), /malformed/);
  const badCoords = JSON.parse(FIXTURE_US);
  badCoords.places[0].latitude = '999';
  assert.throws(() => postal.parsePostal(badCoords, '90210', 'us'), /malformed/);
  const tooMany = JSON.parse(FIXTURE_US);
  tooMany.places = [];
  for (let i = 0; i <= postal.MAX_PLACE_RECORDS; i += 1) {
    tooMany.places.push({ 'place name': 'P' + i, longitude: '-118.0', latitude: '34.0' });
  }
  assert.throws(() => postal.parsePostal(tooMany, '90210', 'us'), /malformed/);
});

test('parsePostal truncates over-long place names honestly', () => {
  const payload = JSON.parse(FIXTURE_US);
  payload.places[0]['place name'] = 'A'.repeat(200);
  const parsed = postal.parsePostal(payload, '90210', 'us');
  assert.equal(parsed.places[0].name.length, postal.MAX_PLACE_NAME_CHARS);
  assert.equal(parsed.truncatedFields, 1);
});

test('classifyPostalError explains the documented failures in plain words', () => {
  assert.match(postal.classifyPostalError(new Error('HTTP 404')), /No place found/);
  assert.match(postal.classifyPostalError(new Error('HTTP 429')), /limited this request/);
  assert.match(postal.classifyPostalError(new Error('HTTP 405')), /rejected the request/);
  assert.match(postal.classifyPostalError(new Error('HTTP 503')), /server problem/);
  assert.match(postal.classifyPostalError(new Error('The postal request timed out.')), /timed out/);
  assert.match(postal.classifyPostalError(new Error('The postal response was too large to read safely.')), /too large/);
  assert.equal(postal.classifyPostalError(new Error('mystery')), null);
  assert.equal(postal.classifyPostalError(null), null);
});

test('fetchPostal returns the parsed record through the bounded reader', async () => {
  let seenInit = null;
  const record = await postal.fetchPostal('us', '90210', async (url, init) => {
    assert.equal(url, 'https://api.zippopotam.us/us/90210');
    seenInit = init;
    return streamResponse(FIXTURE_US);
  }, { now: () => '2026-12-09T05:20:00Z' });
  assert.ok(seenInit);
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(record.version, 1);
  assert.equal(record.postalCode, '90210');
  assert.equal(record.places.length, 2);
  assert.equal(record.fetchedAt, '2026-12-09T05:20:00Z');
});

test('fetchPostal validates input before touching the network', async () => {
  let calls = 0;
  await assert.rejects(
    () => postal.fetchPostal('india', '110001', async () => { calls += 1; return streamResponse(FIXTURE_US); }),
    /supported two-letter country/
  );
  await assert.rejects(
    () => postal.fetchPostal('in', 'x', async () => { calls += 1; return streamResponse(FIXTURE_US); }),
    /2 and 10 characters/
  );
  assert.equal(calls, 0);
});

test('fetchPostal surfaces a not-found reply as an HTTP 404 failure', async () => {
  await assert.rejects(
    () => postal.fetchPostal('in', '629702', async () => streamResponse('', { ok: false, status: 404 })),
    /HTTP 404/
  );
});

test('fetchPostal refuses to run without a fetch implementation', async () => {
  await assert.rejects(() => postal.fetchPostal('us', '90210', null), /fetch unavailable/);
});

test('fetchPostal rejects a payload that does not match the requested code', async () => {
  await assert.rejects(
    () => postal.fetchPostal('us', '10001', async () => streamResponse(FIXTURE_US)),
    /malformed/
  );
});
