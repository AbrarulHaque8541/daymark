'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../elevation-logic.js');
}
if (!logic) logic = globalThis.DaymarkElevation;

function goodPayload(overrides) {
  return Object.assign({ elevation: [33.0] }, overrides || {});
}

test('resolveCity falls back to Kanyakumari and matches names case-insensitively', () => {
  assert.strictEqual(logic.resolveCity(null).label, 'Kanyakumari');
  assert.strictEqual(logic.resolveCity(undefined).label, 'Kanyakumari');
  assert.strictEqual(logic.resolveCity('').label, 'Kanyakumari');
  assert.strictEqual(logic.resolveCity('   ').label, 'Kanyakumari');
  assert.strictEqual(logic.resolveCity('CHENNAI').label, 'Chennai');
  assert.strictEqual(logic.resolveCity('  delhi ').label, 'Delhi');
  assert.strictEqual(logic.resolveCity('atlantis'), null);
  assert.strictEqual(logic.resolveCity(42), null);
});

test('normalizesCoords clamps to 4 decimal places and rejects junk', () => {
  assert.deepStrictEqual(logic.normalizesCoords(8.0883, 77.5385), { latitude: 8.0883, longitude: 77.5385 });
  assert.deepStrictEqual(logic.normalizesCoords(8.08835, 77.53855), { latitude: 8.0884, longitude: 77.5386 });
  assert.strictEqual(logic.normalizesCoords(90.1, 0), null);
  assert.strictEqual(logic.normalizesCoords(-90.1, 0), null);
  assert.strictEqual(logic.normalizesCoords(0, 180.1), null);
  assert.strictEqual(logic.normalizesCoords(0, -180.1), null);
  assert.strictEqual(logic.normalizesCoords('8', 0), null);
  assert.strictEqual(logic.normalizesCoords(NaN, 0), null);
  assert.strictEqual(logic.normalizesCoords(8, Infinity), null);
});

test('buildsElevationUrl builds the exact keyless HTTPS endpoint', () => {
  assert.strictEqual(
    logic.buildsElevationUrl(8.0883, 77.5385),
    'https://api.open-meteo.com/v1/elevation?latitude=8.0883&longitude=77.5385'
  );
  assert.ok(logic.buildsElevationUrl(0, 0).indexOf('https://api.open-meteo.com/') === 0);
});

test('buildsElevationUrl rejects out-of-range coordinates with plain words', () => {
  assert.throws(() => logic.buildsElevationUrl(99, 0), /latitude -90..90/);
  assert.throws(() => logic.buildsElevationUrl(0, -200), /latitude -90..90/);
  assert.throws(() => logic.buildsElevationUrl('8', 0), /latitude -90..90/);
});

test('describesElevation renders a plain meters reading', () => {
  assert.strictEqual(logic.describesElevation(33.0), '33 m above sea level');
  assert.strictEqual(logic.describesElevation(5.0), '5 m above sea level');
  assert.strictEqual(logic.describesElevation(-12.25), '-12.3 m above sea level');
  assert.strictEqual(logic.describesElevation(8848.86), '8848.9 m above sea level');
  assert.strictEqual(logic.describesElevation('33'), null);
  assert.strictEqual(logic.describesElevation(NaN), null);
  assert.strictEqual(logic.describesElevation(Infinity), null);
  assert.strictEqual(logic.describesElevation(null), null);
});

test('parsesElevation accepts the documented Open-Meteo elevation envelope', () => {
  const record = logic.parsesElevation(goodPayload());
  assert.strictEqual(record.elevation, 33.0);
  assert.strictEqual(record.text, '33 m above sea level');
});

test('parsesElevation rejects non-object, array, and wrong-shape payloads', () => {
  assert.throws(() => logic.parsesElevation(null), /malformed/);
  assert.throws(() => logic.parsesElevation('nope'), /malformed/);
  assert.throws(() => logic.parsesElevation([33]), /malformed/);
  assert.throws(() => logic.parsesElevation({}), /malformed/);
  assert.throws(() => logic.parsesElevation({ elevation: [] }), /malformed/);
  assert.throws(() => logic.parsesElevation({ elevation: [1, 2] }), /malformed/);
});

test('parsesElevation rejects the API error envelope outright', () => {
  assert.throws(
    () => logic.parsesElevation({ error: true, reason: 'Latitude must be in range of -90 to 90.' }),
    /rejected the request/
  );
});

test('parsesElevation rejects dirty or implausible readings', () => {
  assert.throws(() => logic.parsesElevation({ elevation: ['33'] }), /malformed/);
  assert.throws(() => logic.parsesElevation({ elevation: [null] }), /malformed/);
  assert.throws(() => logic.parsesElevation({ elevation: [NaN] }), /malformed/);
  assert.throws(() => logic.parsesElevation({ elevation: [Infinity] }), /malformed/);
  assert.throws(() => logic.parsesElevation({ elevation: [-451] }), /malformed/, 'below the physical band');
  assert.throws(() => logic.parsesElevation({ elevation: [9001] }), /malformed/, 'above the physical band');
  const low = logic.parsesElevation({ elevation: [-450] });
  assert.strictEqual(low.elevation, -450);
  const high = logic.parsesElevation({ elevation: [9000] });
  assert.strictEqual(high.elevation, 9000);
});

test('classifiesError maps HTTP, timeout, malformed, too-large and unavailable families to plain words', () => {
  assert.strictEqual(logic.classifiesError(new Error('HTTP 429')), 'The elevation endpoint limited this request. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 403')), 'The elevation endpoint limited this request. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 404')), 'The elevation endpoint could not be found. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 400')), 'The elevation endpoint rejected the request (HTTP 400)');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 503')), 'The elevation endpoint had a server problem. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('The request timed out.')), 'The request timed out. Check your connection and try again.');
  assert.strictEqual(logic.classifiesError(new Error('The elevation response was malformed.')), 'The elevation response could not be read. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('The elevation response was too large to read safely. Try again later.')), 'The elevation response was too large to read safely. Try again later.');
  assert.strictEqual(logic.classifiesError(new Error('fetch is unavailable in this environment.')), 'The elevation glance is unavailable in this environment.');
  assert.strictEqual(logic.classifiesError(new Error('mystery')), null);
  assert.strictEqual(logic.classifiesError(null), null);
});

test('fetchesElevation refuses to run without a fetch function', async () => {
  await assert.rejects(() => logic.fetchesElevation(null), /unavailable/);
  await assert.rejects(() => logic.fetchesElevation(undefined, 'delhi'), /unavailable/);
  await assert.rejects(() => logic.fetchesElevation('nope'), /unavailable/);
});

test('fetchesElevation refuses unknown cities before touching the network', async () => {
  let called = 0;
  await assert.rejects(
    () => logic.fetchesElevation(async () => { called += 1; return {}; }, 'atlantis'),
    /does not know that place/
  );
  assert.strictEqual(called, 0);
});

function streamResponse(text, options) {
  const opts = options || {};
  const encoderBytes = [];
  for (let i = 0; i < text.length; i += 1) encoderBytes.push(text.charCodeAt(i) & 0xff);
  const chunks = opts.chunks || [new Uint8Array(encoderBytes)];
  let index = 0;
  return {
    ok: opts.ok !== false,
    status: opts.status === undefined ? 200 : opts.status,
    headers: { get: () => (opts.contentLength === undefined ? null : String(opts.contentLength)) },
    body: {
      cancel: async () => {},
      getReader: () => ({
        read: async () => (index < chunks.length ? { done: false, value: chunks[index++] } : { done: true }),
        cancel: async () => {},
        releaseLock: () => {}
      })
    }
  };
}

function tinyDecoder() {
  function Decoder() {}
  Decoder.prototype.decode = function (chunk) {
    if (!chunk) return '';
    let out = '';
    const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
    return out;
  };
  return Decoder;
}

const GOOD_JSON = JSON.stringify(goodPayload());

test('fetchesElevation returns a parsed record on a live-shaped success response', async () => {
  const savedDecoder = globalThis.TextDecoder;
  globalThis.TextDecoder = tinyDecoder();
  try {
    const record = await logic.fetchesElevation(async () => streamResponse(GOOD_JSON), 'kanyakumari');
    assert.strictEqual(record.city, 'Kanyakumari');
    assert.strictEqual(record.elevation, 33.0);
    assert.strictEqual(record.url, logic.buildsElevationUrl(8.0883, 77.5385));
  } finally {
    if (savedDecoder === undefined) delete globalThis.TextDecoder;
    else globalThis.TextDecoder = savedDecoder;
  }
});

test('fetchesElevation maps non-2xx responses to the classified family', async () => {
  let message = '';
  try {
    await logic.fetchesElevation(async () => streamResponse('nope', { ok: false, status: 429 }), 'delhi');
  } catch (error) {
    message = error.message;
  }
  assert.strictEqual(message, 'The elevation endpoint limited this request. Try again in a moment.');
});

test('fetchesElevation maps malformed JSON bodies to a plain-words error', async () => {
  const savedDecoder = globalThis.TextDecoder;
  globalThis.TextDecoder = tinyDecoder();
  try {
    let message = '';
    try {
      await logic.fetchesElevation(async () => streamResponse('not json at all'), 'delhi');
    } catch (error) {
      message = error.message;
    }
    assert.strictEqual(message, 'The elevation response could not be read. Try again in a moment.');
  } finally {
    if (savedDecoder === undefined) delete globalThis.TextDecoder;
    else globalThis.TextDecoder = savedDecoder;
  }
});
