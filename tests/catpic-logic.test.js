'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let catpic;
if (typeof require === 'function') {
  catpic = require('../catpic-logic.js');
}
if (!catpic) catpic = globalThis.DaymarkCatPic;

// A trimmed copy of the LIVE probed envelope shape (api.thecatapi.com answers
// with a JSON array holding exactly one { id, url, width, height } entry).
const REAL_SHAPE = [{ id: 'eh3', url: 'https://cdn2.thecatapi.com/images/eh3.jpg', width: 500, height: 333 }];

function entryFor(id, url, extra) {
  return Object.assign({ id: id, url: url, width: 500, height: 333 }, extra || {});
}

test('the module pins the keyless HTTPS TheCatAPI endpoint', () => {
  assert.equal(catpic.endpoint, 'https://api.thecatapi.com/v1/images/search');
  assert.ok(catpic.endpoint.indexOf('https://') === 0, 'the endpoint must be HTTPS');
  assert.equal(catpic.imagePrefix, 'https://cdn2.thecatapi.com/images/');
  assert.equal(catpic.sourcePageUrl, 'https://thecatapi.com/');
  assert.ok(catpic.allowedExtensions.indexOf('jpg') !== -1, 'jpg must be allowed');
  assert.equal(catpic.allowedExtensions.indexOf('jpeg'), -1, 'jpeg is not an allowed extension');
});

test('the module exports the documented pure surface', () => {
  for (const name of ['buildsPictureUrl', 'parsesCatPic', 'classifiesError', 'fetchesCatPicture']) {
    assert.equal(typeof catpic[name], 'function', name + ' must be a function');
  }
  assert.equal(catpic.maxPayloadBytes, 256 * 1024);
  assert.equal(catpic.defaultTimeoutMs, 10000);
  assert.equal(catpic.maxImageLinkChars, 300);
  assert.equal(catpic.maxIdChars, 20);
  assert.equal(catpic.maxDimension, 10000);
});

test('buildsPictureUrl returns the pinned constant with no user text', () => {
  assert.equal(catpic.buildsPictureUrl(), 'https://api.thecatapi.com/v1/images/search');
  assert.equal(catpic.buildsPictureUrl(), catpic.endpoint);
});

test('parsesCatPic accepts the real envelope shape', () => {
  const parsed = catpic.parsesCatPic(REAL_SHAPE);
  assert.equal(parsed.id, 'eh3');
  assert.equal(parsed.extension, 'jpg');
  assert.equal(parsed.imageUrl, 'https://cdn2.thecatapi.com/images/eh3.jpg');
  assert.equal(parsed.width, 500);
  assert.equal(parsed.height, 333);
  assert.equal(parsed.hasDimensions, true);
});

test('parsesCatPic accepts a missing optional dimensions pair honestly', () => {
  const parsed = catpic.parsesCatPic([{ id: 'eh3', url: 'https://cdn2.thecatapi.com/images/eh3.jpg' }]);
  assert.equal(parsed.width, null);
  assert.equal(parsed.height, null);
  assert.equal(parsed.hasDimensions, false);
});

test('parsesCatPic drops dirty optional dimensions without rejecting', () => {
  const base = 'https://cdn2.thecatapi.com/images/eh3.jpg';
  let parsed = catpic.parsesCatPic([entryFor('eh3', base, { width: 'big', height: null })]);
  assert.equal(parsed.width, null, 'a dirty width is dropped, not rejected');
  assert.equal(parsed.height, null);
  assert.equal(parsed.hasDimensions, false);
  parsed = catpic.parsesCatPic([entryFor('eh3', base, { width: 0 })]);
  assert.equal(parsed.width, null, 'a zero width is dropped');
  parsed = catpic.parsesCatPic([entryFor('eh3', base, { width: 1.5 })]);
  assert.equal(parsed.width, null, 'a fractional width is dropped');
  parsed = catpic.parsesCatPic([entryFor('eh3', base, { height: 10001 })]);
  assert.equal(parsed.height, null, 'an over-range height is dropped');
});

test('parsesCatPic accepts every allowed image extension', () => {
  for (const ext of catpic.allowedExtensions) {
    const parsed = catpic.parsesCatPic([entryFor('eh3', 'https://cdn2.thecatapi.com/images/eh3.' + ext)]);
    assert.equal(parsed.extension, ext);
    assert.equal(parsed.imageUrl, 'https://cdn2.thecatapi.com/images/eh3.' + ext);
  }
});

test('parsesCatPic rejects drifted or dirty envelopes, fail-closed', () => {
  const good = 'https://cdn2.thecatapi.com/images/eh3.jpg';
  assert.throws(() => catpic.parsesCatPic(null), /malformed/);
  assert.throws(() => catpic.parsesCatPic({}), /malformed/);
  assert.throws(() => catpic.parsesCatPic('cats'), /malformed/);
  assert.throws(() => catpic.parsesCatPic([]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3', good), entryFor('m2', 'https://cdn2.thecatapi.com/images/m2.jpg')]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([null]), /malformed/);
  assert.throws(() => catpic.parsesCatPic(['cat']), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh/3', good)]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('', good)]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor(7, good)]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor(' eh3', good)]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3 ', good)]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('a'.repeat(21), good)]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3', 'https://evil.example.com/eh3.jpg')]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3', 'https://cdn2.thecatapi.com/images/wrong.jpg')]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3', 'https://cdn2.thecatapi.com/images/eh3')]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3', 'https://cdn2.thecatapi.com/images/eh3.jpeg')]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3', 'https://cdn2.thecatapi.com/images/eh3.jpg.x')]), /malformed/);
  assert.throws(() => catpic.parsesCatPic([entryFor('eh3', 'https://cdn2.thecatapi.com/images/' + 'a'.repeat(300) + '.jpg')]), /malformed/);
});

test('classifiesError maps HTTP and network failures to friendly, honest text', () => {
  assert.match(catpic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(catpic.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(catpic.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(catpic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(catpic.classifiesError(new Error('The cat picture request timed out.')), /timed out/);
  assert.match(catpic.classifiesError(new Error('The cat picture response was malformed.')), /could not be read/);
  assert.match(catpic.classifiesError(new Error('too large to read safely')), /too large/);
  assert.match(catpic.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable/);
  assert.equal(catpic.classifiesError(new Error('some other failure')), null);
  assert.equal(catpic.classifiesError(null), null);
});

test('fetchesCatPicture rejects a missing fetch without touching the network', async () => {
  await assert.rejects(() => catpic.fetchesCatPicture(null), /unavailable in this environment/);
  await assert.rejects(() => catpic.fetchesCatPicture(undefined), /unavailable in this environment/);
});

function streamResponse(payloadText) {
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: new TextEncoder().encode(payloadText) });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

test('fetchesCatPicture uses the pinned URL and privacy-safe fetch init', async () => {
  let seenUrl = '';
  let seenInit = null;
  const fetchImpl = (url, init) => { seenUrl = url; seenInit = init; return Promise.resolve(streamResponse(JSON.stringify(REAL_SHAPE))); };
  const parsed = await catpic.fetchesCatPicture(fetchImpl);
  assert.equal(seenUrl, 'https://api.thecatapi.com/v1/images/search');
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(seenInit.referrerPolicy, 'no-referrer');
  assert.equal(seenInit.redirect, 'error');
  assert.equal(seenInit.headers['Accept'], 'application/json');
  assert.equal(parsed.id, 'eh3');
});

test('fetchesCatPicture maps an HTTP failure to the friendly message honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 503, body: null });
  await assert.rejects(
    () => catpic.fetchesCatPicture(fetchImpl),
    (error) => error.message.indexOf('server problem') !== -1 && error.originalMessage === 'HTTP 503'
  );
});

test('fetchesCatPicture rejects a malformed JSON body as unreadable', async () => {
  const fetchImpl = () => Promise.resolve(streamResponse('not json at all'));
  await assert.rejects(() => catpic.fetchesCatPicture(fetchImpl), /could not be read/);
});

test('fetchesCatPicture rejects a drifted array shape as malformed', async () => {
  const empty = () => Promise.resolve(streamResponse('[]'));
  await assert.rejects(() => catpic.fetchesCatPicture(empty), /could not be read/);
  const two = () => Promise.resolve(streamResponse(JSON.stringify([REAL_SHAPE[0], REAL_SHAPE[0]])));
  await assert.rejects(() => catpic.fetchesCatPicture(two), /could not be read/);
});
