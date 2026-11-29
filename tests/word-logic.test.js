'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../word-logic.js');
}
if (!logic) logic = globalThis.DaymarkWord;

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

const sampleEntry = () => ([{
  word: 'serendipity',
  phonetic: '/ˌsɛɹənˈdɪpɪti/',
  phonetics: [
    { text: '/ˌsɛɹənˈdɪpɪti/', audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/serendipity-au.mp3' },
    { text: '/ˌsɛɹənˈdɪpɪti/', audio: '' }
  ],
  meanings: [{
    partOfSpeech: 'noun',
    definitions: [{
      definition: 'The occurrence of events by chance in a happy or beneficial way.',
      example: 'A fortunate stroke of serendipity brought the two friends together.'
    }]
  }],
  sourceUrls: ['https://commons.wikimedia.org/w/index.php?curid=75857831', 'https://example.org/other']
}]);

test('normalizeLookupWord treats empty values as word of the day', () => {
  assert.strictEqual(logic.normalizesLookupWord(null), '');
  assert.strictEqual(logic.normalizesLookupWord(undefined), '');
  assert.strictEqual(logic.normalizesLookupWord(''), '');
  assert.strictEqual(logic.normalizesLookupWord('   '), '');
});

test('normalizeLookupWord accepts plain words case-insensitively and trims', () => {
  assert.strictEqual(logic.normalizesLookupWord(' Serendipity '), 'serendipity');
  assert.strictEqual(logic.normalizesLookupWord('WORD'), 'word');
  assert.strictEqual(logic.normalizesLookupWord("don't"), "don't");
  assert.strictEqual(logic.normalizesLookupWord('well-known'), 'well-known');
});

test('normalizeLookupWord fails closed on junk, symbols and length limits', () => {
  assert.strictEqual(logic.normalizesLookupWord('word1'), null);
  assert.strictEqual(logic.normalizesLookupWord('a'), null);
  assert.strictEqual(logic.normalizesLookupWord('x'.repeat(41)), null);
  assert.strictEqual(logic.normalizesLookupWord('two words'), null);
  assert.strictEqual(logic.normalizesLookupWord('-dash-'), null);
  assert.strictEqual(logic.normalizesLookupWord("'tick'"), null);
  assert.strictEqual(logic.normalizesLookupWord('café'), null);
});

test('picksWordForDate is deterministic for a UTC date', () => {
  const first = logic.picksWordForDate('2026-11-28');
  const second = logic.picksWordForDate('2026-11-28');
  assert.strictEqual(first, second);
  assert.ok(logic.wordList.indexOf(first) !== -1, 'pick comes from the curated list');
});

test('picksWordForDate is stable across the whole day and moves across days', () => {
  assert.strictEqual(logic.picksWordForDate('2026-11-28T23:59:59Z'), logic.picksWordForDate('2026-11-28T00:00:00Z'));
  assert.notStrictEqual(logic.picksWordForDate('2026-11-28'), logic.picksWordForDate('2026-11-29'));
});

test('picksWordForDate accepts a Date and fails closed on junk', () => {
  assert.strictEqual(logic.picksWordForDate(new Date(Date.UTC(2026, 0, 1))), logic.picksWordForDate('2026-01-01'));
  assert.strictEqual(logic.picksWordForDate('not-a-date'), null);
  assert.strictEqual(logic.picksWordForDate(null), null);
});

test('picksWordForDate cycles through the whole list without repeats inside one cycle', () => {
  const len = logic.wordList.length;
  const seen = new Set();
  for (let day = 0; day < len; day += 1) {
    const iso = new Date(Date.UTC(2026, 0, 1) + day * 86400000).toISOString().slice(0, 10);
    seen.add(logic.picksWordForDate(iso));
  }
  assert.strictEqual(seen.size, len);
});

test('buildWordUrl uses the word of the day endpoint for empty lookups', () => {
  const url = logic.buildsWordUrl('');
  assert.ok(url.indexOf('https://api.dictionaryapi.dev/api/v2/entries/en/') === 0, 'url was: ' + url);
  const word = url.split('/').pop();
  assert.ok(logic.wordList.indexOf(decodeURIComponent(word)) !== -1, 'word of the day comes from the curated list');
});

test('buildWordUrl encodes the requested word and fails closed on junk', () => {
  assert.strictEqual(logic.buildsWordUrl('Serendipity'), 'https://api.dictionaryapi.dev/api/v2/entries/en/serendipity');
  assert.throws(() => logic.buildsWordUrl('two words'), /not recognized/);
  assert.throws(() => logic.buildsWordUrl('word1'), /not recognized/);
});

test('truncateWithHonesty reports only real truncations', () => {
  assert.deepStrictEqual(logic.truncatesWithHonesty('short', 10), { text: 'short', truncated: false });
  assert.deepStrictEqual(logic.truncatesWithHonesty('x'.repeat(11), 10), { text: 'x'.repeat(10), truncated: true });
});

test('parsesEntry extracts the full honest record', () => {
  const record = logic.parsesEntry(sampleEntry());
  assert.strictEqual(record.word, 'serendipity');
  assert.strictEqual(record.phonetic, '/ˌsɛɹənˈdɪpɪti/');
  assert.ok(record.audio.indexOf('https://api.dictionaryapi.dev/media/') === 0);
  assert.strictEqual(record.partOfSpeech, 'noun');
  assert.strictEqual(record.definition, 'The occurrence of events by chance in a happy or beneficial way.');
  assert.strictEqual(record.definitionTruncated, false);
  assert.ok(record.example.indexOf('A fortunate stroke') === 0);
  assert.strictEqual(record.sourceUrl, 'https://commons.wikimedia.org/w/index.php?curid=75857831');
  assert.strictEqual(record.siteUrl, 'https://dictionaryapi.dev/');
});

test('parsesEntry handles a minimal envelope without phonetics, example or sources', () => {
  const record = logic.parsesEntry([{ word: 'calm', meanings: [{ partOfSpeech: 'adjective', definitions: [{ definition: 'Not showing violent emotion.' }] }] }]);
  assert.strictEqual(record.word, 'calm');
  assert.strictEqual(record.phonetic, '');
  assert.strictEqual(record.audio, '');
  assert.strictEqual(record.example, '');
  assert.strictEqual(record.sourceUrl, '');
});

test('parsesEntry truncates long fields with honest flags', () => {
  const payload = sampleEntry();
  payload[0].meanings[0].definitions[0].definition = 'd'.repeat(500);
  payload[0].meanings[0].definitions[0].example = 'e'.repeat(300);
  const record = logic.parsesEntry(payload);
  assert.strictEqual(record.definition.length, 400);
  assert.strictEqual(record.definitionTruncated, true);
  assert.strictEqual(record.example.length, 200);
  assert.strictEqual(record.exampleTruncated, true);
});

test('parsesEntry drops non-HTTPS audio and source links', () => {
  const payload = sampleEntry();
  payload[0].phonetics = [{ text: '/x/', audio: 'http://insecure.example/a.mp3' }];
  payload[0].sourceUrls = ['http://insecure.example/entry'];
  const record = logic.parsesEntry(payload);
  assert.strictEqual(record.audio, '');
  assert.strictEqual(record.sourceUrl, '');
});

test('parsesEntry fails closed on malformed envelopes', () => {
  assert.throws(() => logic.parsesEntry(null), /malformed/);
  assert.throws(() => logic.parsesEntry({}), /malformed/);
  assert.throws(() => logic.parsesEntry([]), /malformed/);
  assert.throws(() => logic.parsesEntry([{}]), /malformed/);
  assert.throws(() => logic.parsesEntry([{ word: 'calm', meanings: [] }]), /malformed/);
  assert.throws(() => logic.parsesEntry([{ meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'x' }] }] }]), /malformed/);
});

test('classifyWordError maps every failure mode to a friendly message', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('not in the free dictionary'));
  assert.ok(logic.classifiesError(new Error('HTTP 429')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 418')).includes('rejected the request'));
  assert.ok(logic.classifiesError(new Error('HTTP 503')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The dictionary request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The dictionary response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The dictionary response was too large to read safely. Try again later.')).includes('too large'));
  assert.ok(logic.classifiesError(new Error('The word was not recognized.')).includes('2 to 40 letters'));
  assert.ok(logic.classifiesError(new Error('fetch is unavailable in this environment.')).includes('unavailable in this environment'));
  assert.strictEqual(logic.classifiesError(new Error('something novel')), null);
});

test('fetchWord resolves the word of the day end to end', async () => {
  const calls = [];
  const payloadText = JSON.stringify(sampleEntry());
  const record = await logic.fetchesWord(async (url, init) => {
    calls.push({ url, init });
    return okResponse(payloadText);
  }, '');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(record.word, 'serendipity');
  assert.strictEqual(record.requestedWord, '');
  assert.ok(record.url.indexOf('https://api.dictionaryapi.dev/') === 0);
});

test('fetchWord requests the typed word and stamps requestedWord', async () => {
  const calls = [];
  const payloadText = JSON.stringify(sampleEntry());
  const record = await logic.fetchesWord(async (url) => {
    calls.push(url);
    return okResponse(payloadText);
  }, 'Serendipity');
  assert.strictEqual(calls[0], 'https://api.dictionaryapi.dev/api/v2/entries/en/serendipity');
  assert.strictEqual(record.requestedWord, 'serendipity');
});

test('fetchWord throws a friendly error for a missing word (HTTP 404)', async () => {
  let caught = null;
  try {
    await logic.fetchesWord(async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{"title":"No Definitions Found"}']) }), 'zzzqqq');
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('not in the free dictionary') !== -1, 'message was: ' + caught);
});

test('fetchWord throws honestly when fetch is unavailable', async () => {
  let caught = null;
  try { await logic.fetchesWord(null, ''); } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('unavailable in this environment') !== -1, 'message was: ' + caught);
});

test('fetchWord fails closed on malformed JSON payloads', async () => {
  let caught = null;
  try {
    await logic.fetchesWord(async () => okResponse('not json at all'), '');
  } catch (error) { caught = error.message; }
  assert.ok(caught && caught.indexOf('could not be read') !== -1, 'message was: ' + caught);
});
