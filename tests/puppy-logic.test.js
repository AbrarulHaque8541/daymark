'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../puppy-logic.js');
}
if (!logic) logic = globalThis.DaymarkPuppy;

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
  message: 'https://images.dog.ceo/breeds/african-wild/n02116738_2675.jpg',
  status: 'success'
});

test('sanitizesImageUrl keeps a valid images.dog.ceo permalink', () => {
  const result = logic.sanitizesImageUrl('https://images.dog.ceo/breeds/hound/n02088364_1.jpg');
  assert.strictEqual(result.text, 'https://images.dog.ceo/breeds/hound/n02088364_1.jpg');
  assert.strictEqual(result.truncated, false);
});

test('sanitizesImageUrl drops non-HTTPS and foreign origins', () => {
  assert.strictEqual(logic.sanitizesImageUrl('http://images.dog.ceo/breeds/hound/n1.jpg').text, '');
  assert.strictEqual(logic.sanitizesImageUrl('https://evil.example/dog.jpg').text, '');
  assert.strictEqual(logic.sanitizesImageUrl('https://images.dog.ceo.evil.example/dog.jpg').text, '');
  assert.strictEqual(logic.sanitizesImageUrl('not a url').text, '');
  assert.strictEqual(logic.sanitizesImageUrl(null).text, '');
  assert.strictEqual(logic.sanitizesImageUrl(undefined).text, '');
  assert.strictEqual(logic.sanitizesImageUrl(42).text, '');
});

test('sanitizesImageUrl truncates over-long links with an honest flag', () => {
  const longUrl = 'https://images.dog.ceo/breeds/hound/' + 'x'.repeat(320) + '.jpg';
  const result = logic.sanitizesImageUrl(longUrl);
  assert.strictEqual(result.text.length, 300);
  assert.strictEqual(result.truncated, true);
});

test('truncateWithHonesty reports only real truncations', () => {
  assert.deepStrictEqual(logic.truncatesWithHonesty('short', 10), { text: 'short', truncated: false });
  assert.deepStrictEqual(logic.truncatesWithHonesty('x'.repeat(11), 10), { text: 'x'.repeat(10), truncated: true });
});

test('parsesImage extracts the honest record', () => {
  const record = logic.parsesImage(sampleImage());
  assert.strictEqual(record.image, 'https://images.dog.ceo/breeds/african-wild/n02116738_2675.jpg');
  assert.strictEqual(record.imageTruncated, false);
  assert.strictEqual(record.siteUrl, 'https://dog.ceo/dog-api/');
});

test('parsesImage fails closed on error envelopes and malformed payloads', () => {
  assert.throws(() => logic.parsesImage({ status: 'error', message: 'no image' }), /malformed/);
  assert.throws(() => logic.parsesImage({ status: 'success', message: 'https://evil.example/dog.jpg' }), /malformed/);
  assert.throws(() => logic.parsesImage({ status: 'success', message: '' }), /malformed/);
  assert.throws(() => logic.parsesImage({ status: 'success' }), /malformed/);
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
  assert.ok(logic.classifiesError(new Error('The dog photo request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The dog photo response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The dog photo response was too large to read safely. Try again later.')).includes('too large'));
  assert.ok(logic.classifiesError(new Error('fetch is unavailable in this environment.')).includes('unavailable in this environment'));
  assert.strictEqual(logic.classifiesError(new Error('something novel')), null);
});

test('fetchesPuppy resolves end to end and stamps the request url', async () => {
  const calls = [];
  const payloadText = JSON.stringify(sampleImage());
  const record = await logic.fetchesPuppy(async (url, init) => {
    calls.push({ url, init });
    return okResponse(payloadText);
  });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, 'https://dog.ceo/api/breeds/image/random');
  assert.strictEqual(calls[0].init.cache, 'no-store');
  assert.strictEqual(record.image, 'https://images.dog.ceo/breeds/african-wild/n02116738_2675.jpg');
  assert.strictEqual(record.url, 'https://dog.ceo/api/breeds/image/random');
});

test('fetchesPuppy throws a friendly error on HTTP failures', async () => {
  let caught = null;
  try {
    await logic.fetchesPuppy(async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) }));
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('server problem') !== -1, 'message was: ' + caught);
});

test('fetchesPuppy throws honestly when fetch is unavailable', async () => {
  let caught = null;
  try { await logic.fetchesPuppy(null); } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('unavailable in this environment') !== -1, 'message was: ' + caught);
});

test('fetchesPuppy fails closed on malformed JSON payloads', async () => {
  let caught = null;
  try {
    await logic.fetchesPuppy(async () => okResponse('not json at all'));
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('could not be read') !== -1, 'message was: ' + caught);
});

test('fetchesPuppy fails closed on a success envelope with a foreign link', async () => {
  let caught = null;
  try {
    await logic.fetchesPuppy(async () => okResponse(JSON.stringify({ status: 'success', message: 'https://evil.example/dog.jpg' })));
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('could not be read') !== -1, 'message was: ' + caught);
});
