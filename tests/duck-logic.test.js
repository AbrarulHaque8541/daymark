'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../duck-logic.js');
}
if (!logic) logic = globalThis.DaymarkDuck;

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

const sampleImage = () => ({
  message: 'Powered by random-d.uk',
  url: 'https://random-d.uk/api/320.jpg'
});

test('sanitizesDuckUrl keeps a valid https random-d.uk photo permalink', () => {
  const result = logic.sanitizesDuckUrl('https://random-d.uk/api/320.jpg');
  assert.strictEqual(result.text, 'https://random-d.uk/api/320.jpg');
  assert.strictEqual(result.truncated, false);
  assert.strictEqual(result.upgradedToHttps, false);
});

test('sanitizesDuckUrl upgrades a real-host http link to https with an honest flag', () => {
  const result = logic.sanitizesDuckUrl('http://random-d.uk/api/271.jpg');
  assert.strictEqual(result.text, 'https://random-d.uk/api/271.jpg');
  assert.strictEqual(result.upgradedToHttps, true);
});

test('sanitizesDuckUrl drops foreign origins and lookalike hosts', () => {
  assert.strictEqual(logic.sanitizesDuckUrl('https://evil.example/api/1.jpg').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('https://random-d.uk.evil.example/api/1.jpg').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('http://evil.example/api/1.jpg').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('http://random-d.uk.evil.example/api/1.jpg').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('not a url').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl(null).text, '');
  assert.strictEqual(logic.sanitizesDuckUrl(undefined).text, '');
  assert.strictEqual(logic.sanitizesDuckUrl(42).text, '');
});

test('sanitizesDuckUrl drops paths outside the documented /api/ photo space', () => {
  assert.strictEqual(logic.sanitizesDuckUrl('https://random-d.uk/other/1.jpg').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('https://random-d.uk/api/').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('https://random-d.uk/api/1.jpg?cb=x').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('https://random-d.uk/api/../secret').text, '');
});

test('sanitizesDuckUrl truncates over-long links with an honest flag', () => {
  const longUrl = 'https://random-d.uk/api/' + 'x'.repeat(320) + '.jpg';
  const result = logic.sanitizesDuckUrl(longUrl);
  assert.strictEqual(result.text.length, 300);
  assert.strictEqual(result.truncated, true);
});

test('truncateWithHonesty reports only real truncations', () => {
  assert.deepStrictEqual(logic.truncatesWithHonesty('short', 10), { text: 'short', truncated: false });
  assert.deepStrictEqual(logic.truncatesWithHonesty('x'.repeat(11), 10), { text: 'x'.repeat(10), truncated: true });
});

test('parsesImage extracts the honest record', () => {
  const record = logic.parsesImage(sampleImage());
  assert.strictEqual(record.image, 'https://random-d.uk/api/320.jpg');
  assert.strictEqual(record.imageTruncated, false);
  assert.strictEqual(record.upgradedToHttps, false);
  assert.strictEqual(record.siteUrl, 'https://random-d.uk/');
});

test('parsesImage upgrades the documented http links and discloses it', () => {
  const record = logic.parsesImage({ message: 'Powered by random-d.uk', url: 'http://random-d.uk/api/50.jpg' });
  assert.strictEqual(record.image, 'https://random-d.uk/api/50.jpg');
  assert.strictEqual(record.upgradedToHttps, true);
});

test('parsesImage fails closed on malformed payloads and foreign links', () => {
  assert.throws(() => logic.parsesImage({ message: 'x' }), /malformed/);
  assert.throws(() => logic.parsesImage({ url: 'https://evil.example/api/1.jpg' }), /malformed/);
  assert.throws(() => logic.parsesImage({ url: '' }), /malformed/);
  assert.throws(() => logic.parsesImage({ url: 42 }), /malformed/);
  assert.throws(() => logic.parsesImage(null), /malformed/);
  assert.throws(() => logic.parsesImage([]), /malformed/);
  assert.throws(() => logic.parsesImage('nope'), /malformed/);
});

test('classifiesError maps every failure mode to a friendly message', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 429')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('could not be found'));
  assert.ok(logic.classifiesError(new Error('HTTP 418')).includes('rejected the request'));
  assert.ok(logic.classifiesError(new Error('HTTP 503')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The duck photo request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The duck photo response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The duck photo response was too large to read safely. Try again later.')).includes('too large'));
  assert.ok(logic.classifiesError(new Error('fetch is unavailable in this environment.')).includes('unavailable in this environment'));
  assert.strictEqual(logic.classifiesError(new Error('something novel')), null);
});

test('fetchesDuck resolves end to end and stamps the request url', async () => {
  const calls = [];
  const payloadText = JSON.stringify(sampleImage());
  const record = await logic.fetchesDuck(async (url, init) => {
    calls.push({ url, init });
    return okResponse(payloadText);
  });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, 'https://random-d.uk/api/random');
  assert.strictEqual(calls[0].init.cache, 'no-store');
  assert.strictEqual(record.image, 'https://random-d.uk/api/320.jpg');
  assert.strictEqual(record.url, 'https://random-d.uk/api/random');
});

test('fetchesDuck throws a friendly error on HTTP failures', async () => {
  let caught = null;
  try {
    await logic.fetchesDuck(async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) }));
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('server problem') !== -1, 'message was: ' + caught);
});

test('fetchesDuck throws honestly when fetch is unavailable', async () => {
  let caught = null;
  try { await logic.fetchesDuck(null); } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('unavailable in this environment') !== -1, 'message was: ' + caught);
});

test('fetchesDuck fails closed on malformed JSON payloads', async () => {
  let caught = null;
  try {
    await logic.fetchesDuck(async () => okResponse('not json at all'));
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('could not be read') !== -1, 'message was: ' + caught);
});

test('fetchesDuck fails closed on a success envelope with a foreign link', async () => {
  let caught = null;
  try {
    await logic.fetchesDuck(async () => okResponse(JSON.stringify({ message: 'Powered by random-d.uk', url: 'https://evil.example/api/1.jpg' })));
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('could not be read') !== -1, 'message was: ' + caught);
});
