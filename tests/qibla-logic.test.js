'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../qibla-logic.js');
}
if (!logic) logic = globalThis.DaymarkQibla;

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

const samplePayload = () => ({
  code: 200,
  status: 'OK',
  data: {
    latitude: 8.0883,
    longitude: 77.5385,
    direction: 294.3737456818944
  }
});

test('coordinates are normalized and bounded', () => {
  assert.deepStrictEqual(logic.normalizesCoords(8.08831, 77.53854), { latitude: 8.0883, longitude: 77.5385 });
  assert.deepStrictEqual(logic.normalizesCoords(-90, 180), { latitude: -90, longitude: 180 });
  assert.strictEqual(logic.normalizesCoords(90.1, 0), null);
  assert.strictEqual(logic.normalizesCoords(0, -180.5), null);
  assert.strictEqual(logic.normalizesCoords('8', 0), null);
  assert.strictEqual(logic.normalizesCoords(NaN, 0), null);
  assert.strictEqual(logic.normalizesCoords(Infinity, 0), null);
  assert.strictEqual(logic.normalizesCoords(null, 0), null);
});

test('the city table is fixed, offline and defaults to Kanyakumari', () => {
  const cities = logic.cities();
  assert.ok(Array.isArray(cities) && cities.length >= 5);
  assert.strictEqual(cities[0].name, 'Kanyakumari');
  for (const city of cities) {
    assert.ok(typeof city.latitude === 'number' && Number.isFinite(city.latitude));
    assert.ok(typeof city.longitude === 'number' && Number.isFinite(city.longitude));
  }
  const resolved = logic.resolvesCity(' chennai ');
  assert.strictEqual(resolved.name, 'Chennai');
  assert.strictEqual(logic.resolvesCity('Atlantis'), null);
  assert.strictEqual(logic.resolvesCity(null).name, 'Kanyakumari');
  assert.strictEqual(logic.resolvesCity('').name, 'Kanyakumari');
  assert.strictEqual(logic.resolvesCity(42), null);
});

test('buildQiblaUrl pins the keyless Aladhan qibla endpoint', () => {
  assert.strictEqual(logic.buildsQiblaUrl(8.0883, 77.5385), 'https://api.aladhan.com/v1/qibla/8.0883/77.5385');
  let thrown = null;
  try { logic.buildsQiblaUrl(95, 0); } catch (error) { thrown = error; }
  assert.ok(thrown && thrown.message.includes('location'));
  thrown = null;
  try { logic.buildsQiblaUrl('x', 0); } catch (error) { thrown = error; }
  assert.ok(thrown && thrown.message.includes('location'));
});

test('compass points map eight ways from a bounded bearing', () => {
  assert.strictEqual(logic.compassPoint(0), 'N');
  assert.strictEqual(logic.compassPoint(44), 'NE');
  assert.strictEqual(logic.compassPoint(90), 'E');
  assert.strictEqual(logic.compassPoint(135), 'SE');
  assert.strictEqual(logic.compassPoint(180), 'S');
  assert.strictEqual(logic.compassPoint(225), 'SW');
  assert.strictEqual(logic.compassPoint(270), 'W');
  assert.strictEqual(logic.compassPoint(315), 'NW');
  assert.strictEqual(logic.compassPoint(359), 'N');
  assert.strictEqual(logic.compassPoint(360), null);
  assert.strictEqual(logic.compassPoint(-1), null);
  assert.strictEqual(logic.compassPoint('N'), null);
});

test('parsesQibla reads the Aladhan response into an honest record', () => {
  const record = logic.parsesQibla(samplePayload());
  assert.strictEqual(record.direction, 294.4);
  assert.strictEqual(record.directionText, '294.3737456818944');
  assert.strictEqual(record.compass, 'NW');
  assert.strictEqual(record.latitude, 8.0883);
  assert.strictEqual(record.longitude, 77.5385);
});

test('parsesQibla throws on malformed payloads', () => {
  assert.throws(() => logic.parsesQibla(null), /malformed/);
  assert.throws(() => logic.parsesQibla({}), /malformed/);
  assert.throws(() => logic.parsesQibla({ data: {} }), /malformed/);
  assert.throws(() => logic.parsesQibla({ data: { direction: 'west' } }), /malformed/);
  assert.throws(() => logic.parsesQibla({ data: { direction: 360 } }), /malformed/);
  assert.throws(() => logic.parsesQibla({ data: { direction: -0.1 } }), /malformed/);
  assert.throws(() => logic.parsesQibla({ data: { direction: '1; drop table' } }), /malformed/);
  assert.throws(() => logic.parsesQibla({ data: { direction: true } }), /malformed/);
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The Qibla request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The Qibla response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The Qibla response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesQibla calls the public keyless endpoint with the given coords', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesQibla(fetchImpl, 8.0883, 77.5385);
  assert.strictEqual(requested, 'https://api.aladhan.com/v1/qibla/8.0883/77.5385');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, 'https://api.aladhan.com/v1/qibla/8.0883/77.5385');
  assert.strictEqual(record.compass, 'NW');
  let thrown = null;
  try { await logic.fetchesQibla(fetchImpl, 95, 0); } catch (error) { thrown = error; }
  assert.ok(thrown && thrown.message.includes('location'));
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesQibla(failing, 8.0883, 77.5385); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The public Aladhan API limited this request. Try again in a moment.');
  const notFound = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  message = '';
  try { await logic.fetchesQibla(notFound, 8.0883, 77.5385); } catch (error) { message = error.message; }
  assert.ok(message.includes('was not found'));
});

test('a non-JSON payload is rejected as malformed', async () => {
  let message = '';
  try {
    await logic.fetchesQibla(async () => okResponse('<html>blocked</html>'), 8.0883, 77.5385);
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('an oversized payload is rejected with an honest limit message', async () => {
  const big = samplePayload();
  big.data.padding = 'x'.repeat(300 * 1024);
  let message = '';
  try {
    await logic.fetchesQibla(async () => okResponse(JSON.stringify(big)), 8.0883, 77.5385);
  } catch (error) { message = error.message; }
  assert.ok(message.includes('too large'));
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesQibla(null, 8.0883, 77.5385); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
