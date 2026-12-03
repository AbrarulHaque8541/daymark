'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../norris-logic.js');
}
if (!logic) logic = globalThis.DaymarkNorris;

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
  icon_url: 'https://assets.chucknorris.host/img/avatar/chuck-norris.png',
  id: 'abc123',
  url: 'https://api.chucknorris.io/jokes/abc123',
  value: 'Chuck Norris can divide by zero.'
});

test('buildsNorrisUrl pins the keyless chucknorris endpoint', () => {
  assert.strictEqual(logic.buildsNorrisUrl(), 'https://api.chucknorris.io/jokes/random');
});

test('buildsRequestInit uses no-store and no auth headers', () => {
  const init = logic.buildsRequestInit();
  assert.strictEqual(init.cache, 'no-store');
  const serialized = JSON.stringify(init);
  assert.strictEqual(serialized.includes('key'), false);
  assert.strictEqual(serialized.includes('token'), false);
  assert.strictEqual(serialized.includes('authorization'), false);
});

test('parsesNorris reads the chucknorris record into an honest result', () => {
  const record = logic.parsesNorris(samplePayload());
  assert.strictEqual(record.fact, 'Chuck Norris can divide by zero.');
  assert.strictEqual(record.factTruncated, false);
});

test('parsesNorris trims surrounding whitespace once', () => {
  const payload = { value: '   A padded fact.   ' };
  const record = logic.parsesNorris(payload);
  assert.strictEqual(record.fact, 'A padded fact.');
  assert.strictEqual(record.factTruncated, false);
});

test('parsesNorris throws on malformed payloads', () => {
  assert.throws(() => logic.parsesNorris(null), /malformed/);
  assert.throws(() => logic.parsesNorris('nope'), /malformed/);
  assert.throws(() => logic.parsesNorris([1, 2]), /malformed/);
  assert.throws(() => logic.parsesNorris({}), /malformed/);
  assert.throws(() => logic.parsesNorris({ value: '' }), /malformed/);
  assert.throws(() => logic.parsesNorris({ value: '   ' }), /malformed/);
  assert.throws(() => logic.parsesNorris({ value: 'bad' + String.fromCharCode(7) + 'char' }), /malformed/);
  assert.throws(() => logic.parsesNorris({ value: 42 }), /malformed/);
});

test('parsesNorris caps an oversized fact honestly', () => {
  const payload = { value: 'N'.repeat(500) };
  const record = logic.parsesNorris(payload);
  assert.strictEqual(record.factTruncated, true);
  assert.ok(record.fact.endsWith('...'));
  assert.ok(record.fact.length <= 403);
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The Chuck Norris request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The Chuck Norris response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The Chuck Norris response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesNorris calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesNorris(fetchImpl);
  assert.strictEqual(requested, 'https://api.chucknorris.io/jokes/random');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, requested);
  assert.ok(record.fact.includes('divide by zero'));
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesNorris(failing); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The public Chuck Norris API limited this request. Try again in a moment.');
  const notFound = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  message = '';
  try { await logic.fetchesNorris(notFound); } catch (error) { message = error.message; }
  assert.ok(message.includes('was not found'));
});

test('a non-JSON payload is rejected as malformed', async () => {
  let message = '';
  try {
    await logic.fetchesNorris(async () => okResponse('<html>blocked</html>'));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesNorris(null); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
