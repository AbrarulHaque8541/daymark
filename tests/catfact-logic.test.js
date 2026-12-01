'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../catfact-logic.js');
}
if (!logic) logic = globalThis.DaymarkCatFact;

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
  data: ['Cats have thirty-two muscles in each ear and can rotate them a half turn.']
});

test('buildsCatFactUrl pins the keyless MeowFacts endpoint', () => {
  assert.strictEqual(logic.buildsCatFactUrl(), 'https://meowfacts.herokuapp.com/');
});

test('parsesCatFact reads the MeowFacts envelope into an honest record', () => {
  const record = logic.parsesCatFact(samplePayload());
  assert.strictEqual(record.fact, 'Cats have thirty-two muscles in each ear and can rotate them a half turn.');
  assert.strictEqual(record.factTruncated, false);
});

test('parsesCatFact trims surrounding whitespace once', () => {
  const payload = { data: ['   A fact with padded edges.   '] };
  const record = logic.parsesCatFact(payload);
  assert.strictEqual(record.fact, 'A fact with padded edges.');
  assert.strictEqual(record.factTruncated, false);
});

test('parsesCatFact throws on malformed payloads', () => {
  assert.throws(() => logic.parsesCatFact(null), /malformed/);
  assert.throws(() => logic.parsesCatFact('nope'), /malformed/);
  assert.throws(() => logic.parsesCatFact([1, 2]), /malformed/);
  assert.throws(() => logic.parsesCatFact({}), /no fact/);
  assert.throws(() => logic.parsesCatFact({ data: [] }), /no fact/);
  assert.throws(() => logic.parsesCatFact({ data: [42] }), /malformed/);
  assert.throws(() => logic.parsesCatFact({ data: [''] }), /malformed/);
  assert.throws(() => logic.parsesCatFact({ data: ['   '] }), /malformed/);
  assert.throws(() => logic.parsesCatFact({ data: ['bad' + String.fromCharCode(7) + 'char'] }), /malformed/);
  assert.throws(() => logic.parsesCatFact({ data: [null] }), /malformed/);
});

test('parsesCatFact caps an oversized fact honestly', () => {
  const payload = { data: ['F'.repeat(500)] };
  const record = logic.parsesCatFact(payload);
  assert.strictEqual(record.factTruncated, true);
  assert.ok(record.fact.endsWith('...'));
  assert.ok(record.fact.length <= 403);
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The cat fact request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The cat fact response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The cat fact response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesCatFact calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesCatFact(fetchImpl);
  assert.strictEqual(requested, 'https://meowfacts.herokuapp.com/');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, requested);
  assert.ok(record.fact.includes('thirty-two muscles'));
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesCatFact(failing); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The public MeowFacts API limited this request. Try again in a moment.');
  const notFound = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  message = '';
  try { await logic.fetchesCatFact(notFound); } catch (error) { message = error.message; }
  assert.ok(message.includes('was not found'));
});

test('a non-JSON payload is rejected as malformed', async () => {
  let message = '';
  try {
    await logic.fetchesCatFact(async () => okResponse('<html>blocked</html>'));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('an oversized payload is rejected with an honest limit message', async () => {
  const big = samplePayload();
  big.padding = 'x'.repeat(300 * 1024);
  let message = '';
  try {
    await logic.fetchesCatFact(async () => okResponse(JSON.stringify(big)));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('too large'));
});

test('an empty data array degrades with an honest message', async () => {
  let message = '';
  try {
    await logic.fetchesCatFact(async () => okResponse('{"data":[]}'));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('no fact'));
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesCatFact(null); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
