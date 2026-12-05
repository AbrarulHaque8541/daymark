'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../chuck-logic.js');
}
if (!logic) logic = globalThis.DaymarkChuck;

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

test('buildsChuckUrl pins the keyless chucknorris endpoint', () => {
  assert.strictEqual(logic.buildsChuckUrl(), 'https://api.chucknorris.io/jokes/random');
});

test('buildsRequestInit asks for JSON with an Accept header, no key and no-store', () => {
  const init = logic.buildsRequestInit();
  assert.strictEqual(init.cache, 'no-store');
  assert.strictEqual(init.headers && init.headers.Accept, 'application/json');
  const serialized = JSON.stringify(init);
  assert.strictEqual(serialized.includes('key'), false);
  assert.strictEqual(serialized.includes('token'), false);
});

test('parsesChuck reads the record into an honest result', () => {
  const record = logic.parsesChuck(samplePayload());
  assert.strictEqual(record.joke, 'Chuck Norris can divide by zero.');
  assert.strictEqual(record.jokeTruncated, false);
  assert.strictEqual(record.id, 'abc123');
});

test('parsesChuck throws on malformed payloads', () => {
  assert.throws(() => logic.parsesChuck(null), /malformed/);
  assert.throws(() => logic.parsesChuck({}), /malformed/);
  assert.throws(() => logic.parsesChuck({ value: '' }), /malformed/);
  assert.throws(() => logic.parsesChuck({ value: 'bad' + String.fromCharCode(7) + 'char' }), /malformed/);
});

test('parsesChuck caps an oversized joke honestly', () => {
  const payload = { value: 'J'.repeat(500) };
  const record = logic.parsesChuck(payload);
  assert.strictEqual(record.jokeTruncated, true);
  assert.ok(record.joke.endsWith('...'));
});

test('classifyError explains limits and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('The Chuck Norris response was malformed.')).includes('could not be read'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesChuck calls the public keyless endpoint', async () => {
  let requested = null;
  const fetchImpl = async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesChuck(fetchImpl);
  assert.strictEqual(requested, 'https://api.chucknorris.io/jokes/random');
  assert.ok(record.joke.includes('divide by zero'));
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesChuck(failing); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The public Chuck Norris API limited this request. Try again in a moment.');
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesChuck(null); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
