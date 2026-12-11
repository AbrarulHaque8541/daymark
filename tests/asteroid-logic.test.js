'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../asteroid-logic.js');
}
if (!logic) logic = globalThis.DaymarkAsteroid;

function makeStreamResponse(text, ok, status) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) bytes.push(text.charCodeAt(i) & 0xff);
  let served = false;
  const chunk = new Uint8Array(bytes);
  return {
    ok: ok === undefined ? true : ok,
    status: status === undefined ? 200 : status,
    body: {
      getReader() {
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: chunk });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

function cleanRow(overrides) {
  const row = ['2026 XB', '4', '2461376.191227', '2026-Dec-01 16:35', '0.0278010533290548',
    '0.0277388392553672', '0.028', '4.92', '4.10', '+/-01:23', '21.4'];
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete row[key];
      else row[key] = overrides[key];
    }
  }
  return row;
}

function cleanPayload(overrides) {
  const payload = {
    signature: { source: 'NASA/JPL SBDB Close Approach Data API', version: '1.5' },
    count: 2,
    fields: ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f', 'h'],
    data: [
      cleanRow(),
      cleanRow({ 0: '2025 PN7', 3: '2026-Dec-09 09:12', 4: '0.05', 5: '0.04', 6: '0.06', 7: '2.4', 10: '' })
    ]
  };
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete payload[key];
      else payload[key] = overrides[key];
    }
  }
  return payload;
}

test('parsesCloseApproaches: accepts a clean payload and shapes every field', () => {
  const listing = logic.parsesCloseApproaches(cleanPayload(), '0.05');
  assert.strictEqual(listing.total, 2);
  assert.strictEqual(listing.shown, 2);
  assert.strictEqual(listing.requestedDistanceAu, 0.05);
  const first = listing.records[0];
  assert.strictEqual(first.designation, '2026 XB');
  assert.strictEqual(first.designationTruncated, false);
  assert.strictEqual(first.orbitId, '4');
  assert.strictEqual(first.timeTag, '2026-Dec-01 16:35');
  assert.strictEqual(first.distanceAuText, '0.0278');
  assert.strictEqual(first.relativeVelocityText, '4.9');
  assert.strictEqual(first.absoluteMagnitude, 21.4);
  assert.strictEqual(first.objectUrl, 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=2026%20XB');
  assert.strictEqual(first.distanceKm, Math.round(0.0278010533290548 * 149597870.7));
});

test('parsesCloseApproaches: sorts nearest first and caps the shown list at 5', () => {
  const data = [];
  for (let i = 0; i < 7; i += 1) {
    const dist = 0.01 * (7 - i);
    data.push(cleanRow({ 0: 'OBJ ' + i, 4: String(dist), 5: String(dist), 6: String(dist) }));
  }
  const listing = logic.parsesCloseApproaches(cleanPayload({ count: 7, data: data }), '0.1');
  assert.strictEqual(listing.total, 7);
  assert.strictEqual(listing.shown, 5);
  assert.strictEqual(listing.records.length, 5);
  assert.strictEqual(listing.records[0].designation, 'OBJ 6');
  for (let i = 1; i < listing.records.length; i += 1) {
    assert.ok(listing.records[i - 1].distanceAu <= listing.records[i].distanceAu);
  }
});

test('parsesCloseApproaches: rejects a non-object payload and an array payload', () => {
  assert.throws(() => logic.parsesCloseApproaches(null, '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches([cleanRow()], '0.05'), /malformed/);
});

test('parsesCloseApproaches: the fields header must be exactly the pinned names in order', () => {
  const wrongOrder = cleanPayload();
  const flipped = wrongOrder.fields.slice();
  const tmp = flipped[0];
  flipped[0] = flipped[1];
  flipped[1] = tmp;
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ fields: flipped }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ fields: undefined }), '0.05'), /malformed/);
});

test('parsesCloseApproaches: count must match the data length and stay within the row cap', () => {
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ count: 3 }), '0.05'), /malformed/);
  const huge = [];
  for (let i = 0; i <= logic.maxRows; i += 1) huge.push(cleanRow({ 0: 'OBJ ' + i }));
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ count: huge.length, data: huge }), '0.2'), /malformed/);
});

test('parsesCloseApproaches: a dirty designation rejects the payload', () => {
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 0: 'bad\tname' })] }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 0: '' })] }), '0.05'), /malformed/);
});

test('parsesCloseApproaches: dirty numeric fields reject the payload', () => {
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 1: 'x4' })] }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 2: '12345' })] }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 4: '1.5' })] }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 7: '-3' })] }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 10: 'twenty' })] }), '0.05'), /malformed/);
});

test('parsesCloseApproaches: the timestamp must match the pinned CAD shape', () => {
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 3: '2026-12-01 16:35' })] }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 3: '2026-Xyz-01 16:35' })] }), '0.05'), /malformed/);
  assert.throws(() => logic.parsesCloseApproaches(cleanPayload({ data: [cleanRow({ 3: '2026-Dec-01 25:35' })] }), '0.05'), /malformed/);
});

test('parsesCloseApproaches: an empty H magnitude is the honest unknown, not an error', () => {
  const listing = logic.parsesCloseApproaches(cleanPayload(), '0.05');
  const second = listing.records[1];
  assert.strictEqual(second.designation, '2025 PN7');
  assert.strictEqual(second.absoluteMagnitude, null);
});

test('buildsCloseApproachUrl: only the pinned whitelist choices reach the endpoint', () => {
  assert.strictEqual(logic.buildsCloseApproachUrl('0.05'), 'https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05');
  assert.strictEqual(logic.buildsCloseApproachUrl('0.1'), 'https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.1');
  assert.strictEqual(logic.buildsCloseApproachUrl('0.2'), 'https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.2');
  assert.strictEqual(logic.buildsCloseApproachUrl(undefined), 'https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05');
  assert.throws(() => logic.buildsCloseApproachUrl('0.5;delete'), /between|whitelist|distance/);
  assert.throws(() => logic.buildsCloseApproachUrl('0.05 OR 1=1'), /between|whitelist|distance/);
});

test('fetchesCloseApproaches: requires a fetch function', async () => {
  await assert.rejects(() => logic.fetchesCloseApproaches(null, '0.05'), /unavailable/);
});

test('fetchesCloseApproaches: reads a clean stream and parses the listing', async () => {
  const text = JSON.stringify(cleanPayload());
  const response = makeStreamResponse(text);
  const seen = [];
  const listing = await logic.fetchesCloseApproaches(async (url, init) => {
    seen.push({ url: url, init: init });
    return response;
  }, '0.05');
  assert.strictEqual(listing.total, 2);
  assert.strictEqual(seen[0].url, 'https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05');
  assert.strictEqual(seen[0].init.cache, 'no-store');
  assert.strictEqual(seen[0].init.credentials, 'omit');
  assert.strictEqual(seen[0].init.headers.Accept, 'application/json');
});

test('fetchesCloseApproaches: an HTTP error is classified, not thrown raw', async () => {
  const error = await logic.fetchesCloseApproaches(async () => makeStreamResponse('{}', false, 429), '0.05').catch((e) => e);
  assert.match(String(error.message), /limited this request/);
});

test('fetchesCloseApproaches: malformed JSON is a classified read failure', async () => {
  const response = makeStreamResponse('{not json');
  const error = await logic.fetchesCloseApproaches(async () => response, '0.05').catch((e) => e);
  assert.match(String(error.message), /could not be read|malformed/);
});

test('fetchesCloseApproaches: a payload that violates the parser is classified', async () => {
  const bad = cleanPayload({ fields: ['des'] });
  const response = makeStreamResponse(JSON.stringify(bad));
  const error = await logic.fetchesCloseApproaches(async () => response, '0.05').catch((e) => e);
  assert.match(String(error.message), /could not be read|malformed/);
});

test('classifyAsteroidError: maps network classes to honest copy', () => {
  assert.match(logic.classifiesError(new Error('The request timed out.')), /timed out/);
  assert.match(logic.classifiesError(new Error('The close-approach response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.strictEqual(logic.classifiesError(new Error('something else')), null);
});
