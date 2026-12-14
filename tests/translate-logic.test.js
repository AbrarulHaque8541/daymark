'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let translate;
if (typeof require === 'function') {
  translate = require('../translate-logic.js');
}
if (!translate) translate = globalThis.DaymarkTranslate;

function samplePayload(overrides) {
  const base = {
    responseData: { translatedText: 'buenos días', match: 0.87 },
    quotaFinished: false,
    responseStatus: 200,
    responseDetails: '',
    matches: []
  };
  if (!overrides) return base;
  return Object.assign({}, base, overrides);
}

test('the module pins the keyless HTTPS MyMemory endpoint', () => {
  assert.equal(translate.endpoint, 'https://api.mymemory.translated.net/get');
  assert.ok(translate.docUrl.indexOf('https://mymemory.translated.net/') === 0, 'the doc link must stay on the MyMemory host');
});

test('the module exports the documented pure surface', () => {
  for (const name of ['validatesSource', 'buildsQueryUrl', 'parsesTranslation', 'classifiesError', 'fetchesTranslation']) {
    assert.equal(typeof translate[name], 'function', name + ' must be a function');
  }
  assert.equal(translate.maxPayloadBytes, 256 * 1024);
  assert.equal(translate.defaultTimeoutMs, 10000);
});

test('the curated language pair table is family-safe and bounded', () => {
  assert.ok(Array.isArray(translate.langPairs) && translate.langPairs.length >= 4 && translate.langPairs.length <= 16);
  for (const pair of translate.langPairs) {
    assert.equal(typeof pair.label, 'string');
    assert.ok(pair.label.length >= 3 && pair.label.length <= 60);
    const parts = pair.code.split('|');
    assert.equal(parts.length, 2, 'the pair code has exactly one separator');
    for (const part of parts) {
      assert.ok(/^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(part), 'each side is a plain language tag: ' + pair.code);
    }
  }
});

test('validatesSource is fail-closed before any fetch', () => {
  assert.equal(translate.validatesSource('good morning'), 'good morning');
  assert.equal(translate.validatesSource('  padded  '), 'padded');
  assert.equal(translate.validatesSource(''), null);
  assert.equal(translate.validatesSource('   '), null);
  assert.equal(translate.validatesSource(null), null);
  assert.equal(translate.validatesSource(42), null);
  assert.equal(translate.validatesSource('line\nbreak'), null, 'control characters are refused');
  assert.equal(translate.validatesSource('tab\tkept'), 'tab\tkept', 'an inner tab is tolerated');
  assert.equal(translate.validatesSource('x'.repeat(301)), null, 'over 300 characters is refused');
  assert.equal(translate.validatesSource('x'.repeat(300)), 'x'.repeat(300), '300 characters is allowed');
});

test('the URL builder pins the endpoint and encodes only the validated phrase and curated pair', () => {
  const url = translate.buildsQueryUrl('good morning', 0);
  assert.ok(url.indexOf('https://api.mymemory.translated.net/get?') === 0, 'the endpoint is pinned');
  assert.equal(url.split('?').length - 1, 1, 'exactly one query string');
  assert.ok(url.indexOf('q=good%20morning') !== -1, 'the phrase is percent-encoded');
  assert.ok(url.indexOf('langpair=en%7Ces') !== -1, 'the pair code comes from the curated table');
  assert.throws(() => translate.buildsQueryUrl('', 0), /phrase/, 'an empty phrase never builds URLs');
  assert.throws(() => translate.buildsQueryUrl('bad\nnewline', 0), /phrase/, 'dirty phrases never build URLs');
  assert.throws(() => translate.buildsQueryUrl('hello', 99), /curated/, 'free-form pair codes never reach the endpoint');
  assert.throws(() => translate.buildsQueryUrl('hello', -1), /curated/, 'negative pair indexes never build URLs');
});

test('a healthy envelope parses fully with an optional match score', () => {
  const parsed = translate.parsesTranslation(samplePayload());
  assert.equal(parsed.translation, 'buenos días');
  assert.equal(parsed.translationDisplay.truncated, false);
  assert.equal(parsed.matchPresent, true);
  assert.equal(parsed.match, 0.87);
});

test('a dirty or missing match score is dropped, not fatal', () => {
  const dropped = translate.parsesTranslation(samplePayload({ responseData: { translatedText: 'hola', match: 'high' } }));
  assert.equal(dropped.matchPresent, false);
  assert.equal(dropped.match, null);
  const absent = translate.parsesTranslation(samplePayload({ responseData: { translatedText: 'hola' } }));
  assert.equal(absent.matchPresent, false);
  const negative = translate.parsesTranslation(samplePayload({ responseData: { translatedText: 'hola', match: 1.5 } }));
  assert.equal(negative.matchPresent, false);
});

test('dirty envelopes are rejected fail-closed', () => {
  assert.throws(() => translate.parsesTranslation(null), /malformed/);
  assert.throws(() => translate.parsesTranslation([]), /malformed/);
  assert.throws(() => translate.parsesTranslation('ok'), /malformed/);
  assert.throws(() => translate.parsesTranslation(samplePayload({ responseStatus: 400 })), /HTTP 400/);
  assert.throws(() => translate.parsesTranslation(samplePayload({ responseStatus: '200' })), /malformed/);
  assert.throws(() => translate.parsesTranslation(samplePayload({ quotaFinished: true })), /quota/);
  assert.throws(() => translate.parsesTranslation(samplePayload({ responseData: null })), /malformed/);
  assert.throws(() => translate.parsesTranslation(samplePayload({ responseData: { translatedText: '   ' } })), /malformed/);
  assert.throws(() => translate.parsesTranslation(samplePayload({ responseData: { translatedText: 42 } })), /malformed/);
  assert.throws(() => translate.parsesTranslation(samplePayload({ responseData: { translatedText: 'x'.repeat(2001) } })), /malformed/);
});

test('translation truncation is honest at the display cap', () => {
  const parsed = translate.parsesTranslation(samplePayload({ responseData: { translatedText: 'y'.repeat(1500) } }));
  assert.equal(parsed.translationDisplay.truncated, true);
  assert.equal(parsed.translationDisplay.text.length, translate.maxTranslationDisplay);
  assert.equal(parsed.translation.length, 1500, 'the stored translation keeps the raw bounded text');
});

test('classifiesError maps every failure class to a friendly line', () => {
  assert.equal(translate.classifiesError(new Error('The free daily translation quota for this network is used up. Try again later.')), 'The free daily translation quota for this network is used up. Try again later.');
  assert.equal(translate.classifiesError(new Error('HTTP 429')), 'The public translation API limited this request. Try again in a moment.');
  assert.equal(translate.classifiesError(new Error('HTTP 503')), 'The translation API had a server problem. Try again in a moment.');
  assert.equal(translate.classifiesError(new Error('The translation request timed out.')), 'The request timed out. Check your connection and try again.');
  assert.equal(translate.classifiesError(new Error('The translation response was malformed.')), 'The translation data could not be read. Try again in a moment.');
  assert.equal(translate.classifiesError(new Error('The translation data was too large to read safely. Try again later.')), 'The translation data was too large to read safely. Try again later.');
  assert.equal(translate.classifiesError(new Error('fetch is unavailable in this environment.')), 'The translator is unavailable in this environment.');
  assert.equal(translate.classifiesError(new Error('Please enter a phrase of 1 to 300 readable characters to translate.')), null, 'input refusals are already friendly');
});

function makeTextResponse(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 255;
  return {
    ok: true,
    status: 200,
    headers: { get: () => String(text.length) },
    body: {
      getReader: () => {
        let done = false;
        return {
          read: async () => {
            if (done) return { done: true };
            done = true;
            return { done: false, value: bytes };
          },
          cancel: async () => {}
        };
      },
      cancel: async () => {}
    }
  };
}

function stubFetch(payload, options) {
  const calls = [];
  const impl = function (url, init) {
    calls.push({ url: url, init: init });
    if (options && options.fail) return Promise.reject(options.fail);
    return Promise.resolve(makeTextResponse(JSON.stringify(payload)));
  };
  return { impl: impl, calls: calls };
}

test('fetchesTranslation performs one pinned bounded request and honors a happy path', async () => {
  const stub = stubFetch(samplePayload());
  const result = await translate.fetchesTranslation(stub.impl, 'good morning', 0);
  assert.equal(stub.calls.length, 1);
  assert.ok(stub.calls[0].url.indexOf('https://api.mymemory.translated.net/get?') === 0);
  assert.equal(stub.calls[0].init.cache, 'no-store');
  assert.equal(stub.calls[0].init.credentials, 'omit');
  assert.equal(stub.calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(stub.calls[0].init.redirect, 'error');
  assert.equal(stub.calls[0].init.headers.Accept, 'application/json');
  assert.equal(result.translation, 'buenos días');
});

test('fetchesTranslation refuses dirty input before any network call', async () => {
  const stub = stubFetch(samplePayload());
  await assert.rejects(() => translate.fetchesTranslation(stub.impl, '   ', 0), /phrase/);
  await assert.rejects(() => translate.fetchesTranslation(stub.impl, 'hello', 99), /curated/);
  assert.equal(stub.calls.length, 0, 'no request is made for refused input');
});

test('fetchesTranslation reports unavailable fetch and network failures honestly', async () => {
  await assert.rejects(() => translate.fetchesTranslation(null, 'hello', 0), /unavailable/);
  const stub = stubFetch(null, { fail: new Error('HTTP 429') });
  await assert.rejects(() => translate.fetchesTranslation(stub.impl, 'hello', 0), /HTTP 429/);
  const quotaStub = stubFetch(samplePayload({ quotaFinished: true }));
  await assert.rejects(() => translate.fetchesTranslation(quotaStub.impl, 'hello', 0), /quota/);
});
