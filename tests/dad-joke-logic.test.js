'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../dad-joke-logic.js');
}
if (!logic) logic = globalThis.DaymarkDadJoke;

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
  id: 'R9Y6bFJFrCd',
  joke: 'My wife told me to stop impersonating a flamingo. I had to put my foot down.',
  status: 200
});

test('buildsDadJokeUrl pins the keyless icanhazdadjoke endpoint', () => {
  assert.strictEqual(logic.buildsDadJokeUrl(), 'https://icanhazdadjoke.com/');
});

test('buildsRequestInit asks for JSON with an Accept header, no key and no-store', () => {
  const init = logic.buildsRequestInit();
  assert.strictEqual(init.cache, 'no-store');
  assert.strictEqual(init.headers && init.headers.Accept, 'application/json');
  const serialized = JSON.stringify(init);
  assert.strictEqual(serialized.includes('key'), false);
  assert.strictEqual(serialized.includes('token'), false);
  assert.strictEqual(serialized.includes('authorization'), false);
});

test('parsesDadJoke reads the icanhazdadjoke record into an honest result', () => {
  const record = logic.parsesDadJoke(samplePayload());
  assert.strictEqual(record.joke, 'My wife told me to stop impersonating a flamingo. I had to put my foot down.');
  assert.strictEqual(record.jokeTruncated, false);
});

test('parsesDadJoke trims surrounding whitespace once', () => {
  const payload = { id: 'x', joke: '   A padded joke.   ', status: 200 };
  const record = logic.parsesDadJoke(payload);
  assert.strictEqual(record.joke, 'A padded joke.');
  assert.strictEqual(record.jokeTruncated, false);
});

test('parsesDadJoke accepts a payload without an explicit status field', () => {
  const record = logic.parsesDadJoke({ id: 'x', joke: 'A joke without a status field.' });
  assert.strictEqual(record.joke, 'A joke without a status field.');
});

test('parsesDadJoke throws on malformed payloads', () => {
  assert.throws(() => logic.parsesDadJoke(null), /malformed/);
  assert.throws(() => logic.parsesDadJoke('nope'), /malformed/);
  assert.throws(() => logic.parsesDadJoke([1, 2]), /malformed/);
  assert.throws(() => logic.parsesDadJoke({}), /malformed/);
  assert.throws(() => logic.parsesDadJoke({ id: 'x', status: 200 }), /malformed/);
  assert.throws(() => logic.parsesDadJoke({ id: 'x', joke: '', status: 200 }), /malformed/);
  assert.throws(() => logic.parsesDadJoke({ id: 'x', joke: '   ', status: 200 }), /malformed/);
  assert.throws(() => logic.parsesDadJoke({ id: 'x', joke: 'bad' + String.fromCharCode(7) + 'char', status: 200 }), /malformed/);
  assert.throws(() => logic.parsesDadJoke({ id: 'x', joke: 42, status: 200 }), /malformed/);
});

test('parsesDadJoke rejects a non-200 status envelope honestly', () => {
  assert.throws(() => logic.parsesDadJoke({ id: 'x', joke: 'A joke.', status: 500 }), /no joke/);
});

test('parsesDadJoke caps an oversized joke honestly', () => {
  const payload = { id: 'x', joke: 'J'.repeat(500), status: 200 };
  const record = logic.parsesDadJoke(payload);
  assert.strictEqual(record.jokeTruncated, true);
  assert.ok(record.joke.endsWith('...'));
  assert.ok(record.joke.length <= 403);
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The dad joke request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The dad joke response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The dad joke response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesDadJoke calls the public keyless endpoint with the JSON Accept header', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesDadJoke(fetchImpl);
  assert.strictEqual(requested, 'https://icanhazdadjoke.com/');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(initSeen.headers.Accept, 'application/json');
  assert.strictEqual(record.url, requested);
  assert.ok(record.joke.includes('put my foot down'));
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesDadJoke(failing); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The public dad joke API limited this request. Try again in a moment.');
  const notFound = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  message = '';
  try { await logic.fetchesDadJoke(notFound); } catch (error) { message = error.message; }
  assert.ok(message.includes('was not found'));
});

test('a non-JSON payload is rejected as malformed', async () => {
  let message = '';
  try {
    await logic.fetchesDadJoke(async () => okResponse('<html>blocked</html>'));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('an oversized payload is rejected with an honest limit message', async () => {
  const big = samplePayload();
  big.padding = 'x'.repeat(300 * 1024);
  let message = '';
  try {
    await logic.fetchesDadJoke(async () => okResponse(JSON.stringify(big)));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('too large'));
});

test('an HTML error page served with HTTP 200 degrades honestly', async () => {
  let message = '';
  try {
    await logic.fetchesDadJoke(async () => okResponse('<!doctype html><html><body><p>rate limited</p></body></html>'));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesDadJoke(null); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
