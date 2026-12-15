'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../space-weather-logic.js');
}
if (!logic) logic = globalThis.DaymarkSpaceWeather;

function streamOf(chunks) {
  return {
    getReader() {
      let index = 0;
      return {
        read: async () => {
          if (index < chunks.length) {
            const value = chunks[index];
            index += 1;
            const bytes = new Uint8Array(value.length);
            for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
            return { done: false, value: bytes };
          }
          return { done: true, value: undefined };
        },
        cancel: async () => {},
        releaseLock: () => {}
      };
    }
  };
}

const okResponse = (bodyText) => ({
  ok: true,
  status: 200,
  headers: { get: () => null },
  body: streamOf([bodyText]),
  text: async () => bodyText
});

function samplePayload() {
  return [
    { time_tag: '2026-12-03T15:00:00', Kp: 1.33, a_running: 5, station_count: 8 },
    { time_tag: '2026-12-03T18:00:00', Kp: 1.00, a_running: 4, station_count: 8 },
    { time_tag: '2026-12-03T21:00:00', Kp: 0.67, a_running: 3, station_count: 8 },
    { time_tag: '2026-12-04T00:00:00', Kp: 2.33, a_running: 9, station_count: 8 }
  ];
}

test('endpointUrl pins the keyless HTTPS NOAA SWPC Kp product', () => {
  assert.strictEqual(logic.endpointUrl, 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
});

test('describesKpBand names every NOAA band boundary inclusively', () => {
  assert.strictEqual(logic.describesKpBand(0).band, 'Quiet');
  assert.strictEqual(logic.describesKpBand(2).band, 'Quiet');
  assert.strictEqual(logic.describesKpBand(2.33).band, 'Unsettled');
  assert.strictEqual(logic.describesKpBand(4).band, 'Unsettled');
  assert.strictEqual(logic.describesKpBand(4.5).band, 'Active');
  assert.strictEqual(logic.describesKpBand(5.33).band, 'Minor storm (G1)');
  assert.strictEqual(logic.describesKpBand(6.5).band, 'Moderate storm (G2)');
  assert.strictEqual(logic.describesKpBand(7.5).band, 'Strong storm (G3)');
  assert.strictEqual(logic.describesKpBand(9).band, 'Severe to extreme storm (G4-G5)');
  assert.throws(() => logic.describesKpBand(-0.1), /malformed/);
  assert.throws(() => logic.describesKpBand(9.5), /malformed/);
  assert.throws(() => logic.describesKpBand('2'), /malformed/);
  assert.throws(() => logic.describesKpBand(NaN), /malformed/);
});

test('parsesPlanetaryKp keeps the latest record and reports the band', () => {
  const record = logic.parsesPlanetaryKp(samplePayload());
  assert.strictEqual(record.kp, 2.33);
  assert.strictEqual(record.kpText, '2.33');
  assert.strictEqual(record.timestamp, '2026-12-04T00:00:00');
  assert.strictEqual(record.timestampTruncated, false);
  assert.strictEqual(record.band, 'Unsettled');
  assert.ok(record.description.includes('unsettled'));
  assert.strictEqual(record.aRunning, 9);
  assert.strictEqual(record.stationCount, 8);
});

test('parsesPlanetaryKp accepts a single record and tolerates null optional fields', () => {
  const record = logic.parsesPlanetaryKp([
    { time_tag: '2026-12-04T00:00:00', Kp: 3, a_running: null, station_count: null }
  ]);
  assert.strictEqual(record.kp, 3);
  assert.strictEqual(record.aRunning, null);
  assert.strictEqual(record.stationCount, null);
  assert.strictEqual(record.band, 'Unsettled');
});

test('parsesPlanetaryKp rejects malformed envelopes and dirty records', () => {
  assert.throws(() => logic.parsesPlanetaryKp(null), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp('nope'), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp({ time_tag: 'x', Kp: 1 }), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x' }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ Kp: 1 }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x', Kp: '1' }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x', Kp: -1 }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x', Kp: 9.5 }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x', Kp: 1 }, 'junk']), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: '', Kp: 1 }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x' + String.fromCharCode(7) + 'y', Kp: 1 }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x', Kp: 1, station_count: 1.5 }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x', Kp: 1, station_count: 101 }]), /malformed/);
  assert.throws(() => logic.parsesPlanetaryKp([{ time_tag: 'x', Kp: 1, a_running: -2 }]), /malformed/);
});

test('parsesPlanetaryKp rejects an oversized array instead of reading it all', () => {
  const huge = [];
  for (let i = 0; i < logic.maxEntries + 1; i += 1) {
    huge.push({ time_tag: '2026-12-04T00:00:00', Kp: 1 });
  }
  assert.throws(() => logic.parsesPlanetaryKp(huge), /malformed/);
});

test('parsesPlanetaryKp truncates an oversized timestamp honestly', () => {
  const record = logic.parsesPlanetaryKp([
    { time_tag: 'T'.repeat(60), Kp: 1 }
  ]);
  assert.strictEqual(record.timestampTruncated, true);
  assert.ok(record.timestamp.endsWith('...'));
  assert.ok(record.timestamp.length <= 43);
});

test('classifyError explains limits, outages and timeouts in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The space weather request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The space weather response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The space weather response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesPlanetaryKp calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesPlanetaryKp(fetchImpl);
  assert.strictEqual(requested, 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.requestedUrl, requested);
  assert.strictEqual(record.kp, 2.33);
  assert.strictEqual(record.band, 'Unsettled');
});

test('an HTTP 403 response surfaces the honest limit message', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['[]']) });
  await assert.rejects(() => logic.fetchesPlanetaryKp(failing), /limited this request/);
});

test('an HTTP 503 response surfaces the server-problem message', async () => {
  const failing = async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['[]']) });
  await assert.rejects(() => logic.fetchesPlanetaryKp(failing), /server problem/);
});

test('a non-JSON body is reported as unreadable', async () => {
  const weird = async () => okResponse('<html>not json</html>');
  await assert.rejects(() => logic.fetchesPlanetaryKp(weird), /could not be read|malformed/);
});

test('a dirty array body is rejected after a successful fetch', async () => {
  const dirty = async () => okResponse('[{"time_tag":"x"}]');
  await assert.rejects(() => logic.fetchesPlanetaryKp(dirty), /could not be read/);
});

test('missing fetch degrades with an honest message', async () => {
  await assert.rejects(() => logic.fetchesPlanetaryKp(null), /unavailable in this environment/);
});
