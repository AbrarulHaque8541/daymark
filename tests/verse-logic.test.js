'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let verse;
if (typeof require === 'function') {
  verse = require('../verse-logic.js');
}
if (!verse) verse = globalThis.DaymarkVerse;

// A trimmed copy of the LIVE probed envelope shape (bible-api.com answers
// with { reference, verses[], text, translation_id, translation_name,
// translation_note }).
const REAL_VERSE = {
  book_id: 'JHN',
  book_name: 'John',
  chapter: 3,
  verse: 16,
  text: 'For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.'
};
const REAL_SHAPE = {
  reference: 'John 3:16',
  verses: [REAL_VERSE],
  text: 'For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.',
  translation_id: 'web',
  translation_name: 'World English Bible',
  translation_note: 'Public Domain'
};

function envelope(verses, overrides) {
  return Object.assign({
    reference: 'John 3:16',
    verses: verses,
    text: 'combined',
    translation_id: 'web',
    translation_name: 'World English Bible',
    translation_note: 'Public Domain'
  }, overrides || {});
}
function verseFor(overrides) {
  return Object.assign({}, REAL_VERSE, overrides || {});
}

test('the module pins the keyless HTTPS bible-api.com endpoint', () => {
  assert.equal(verse.endpoint, 'https://bible-api.com');
  assert.ok(verse.endpoint.indexOf('https://') === 0, 'the endpoint must be HTTPS');
  assert.equal(verse.sourcePageUrl, 'https://bible-api.com/');
  assert.equal(verse.translationTail, '?translation=');
});

test('the module pins exactly the three live-probed public-domain translations', () => {
  const ids = verse.translations.map((t) => t.id);
  assert.deepEqual(ids, ['web', 'kjv', 'bbe']);
  for (const translation of verse.translations) {
    assert.equal(typeof translation.name, 'string');
    assert.ok(translation.name.length > 0);
  }
});

test('the module exports the documented pure surface', () => {
  for (const name of ['sanitizesQuery', 'buildsVerseUrl', 'parsesPassage', 'classifiesError', 'fetchesPassage']) {
    assert.equal(typeof verse[name], 'function', name + ' must be a function');
  }
  assert.equal(verse.maxPayloadBytes, 256 * 1024);
  assert.equal(verse.defaultTimeoutMs, 10000);
  assert.equal(verse.maxVerses, 20);
  assert.equal(verse.maxQueryChars, 60);
});

test('sanitizesQuery refuses control characters before any collapsing', () => {
  assert.equal(verse.sanitizesQuery('john\n3:16'), null, 'a raw newline is refused, not collapsed');
  assert.equal(verse.sanitizesQuery('jo\u0000hn'), null);
  assert.equal(verse.sanitizesQuery('jo\u007Fhn'), null);
});

test('sanitizesQuery collapses whitespace and enforces the 1-60 clean bound', () => {
  assert.equal(verse.sanitizesQuery('  john   3:16  '), 'john 3:16');
  assert.equal(verse.sanitizesQuery(''), null);
  assert.equal(verse.sanitizesQuery('   '), null);
  assert.equal(verse.sanitizesQuery('a'.repeat(61)), null);
  assert.equal(verse.sanitizesQuery('a'.repeat(60)), 'a'.repeat(60));
  assert.equal(verse.sanitizesQuery(null), null);
  assert.equal(verse.sanitizesQuery(42), null);
  assert.equal(verse.sanitizesQuery('psa\u00FCm'), null, 'non-ASCII is refused, never half-encoded');
});

test('buildsVerseUrl percent-encodes the sanitized reference with a whitelisted translation', () => {
  assert.equal(
    verse.buildsVerseUrl('john 3:16', 'web'),
    'https://bible-api.com/john%203%3A16?translation=web'
  );
  assert.equal(
    verse.buildsVerseUrl("psalm 23:1-2", 'kjv'),
    "https://bible-api.com/psalm%2023%3A1-2?translation=kjv"
  );
  assert.throws(() => verse.buildsVerseUrl('bad ref\n', 'web'), /not sanitized/);
  assert.throws(() => verse.buildsVerseUrl('', 'web'), /not sanitized/);
  assert.throws(() => verse.buildsVerseUrl('john 3:16', 'niv'), /not recognized/);
  assert.throws(() => verse.buildsVerseUrl('john 3:16', 'kjo\nb'), /not recognized/);
  assert.throws(() => verse.buildsVerseUrl('john 3:16', 42), /not recognized/);
});

test('parsesPassage accepts the real envelope shape', () => {
  const parsed = verse.parsesPassage(REAL_SHAPE);
  assert.equal(parsed.reference, 'John 3:16');
  assert.equal(parsed.verses.length, 1);
  assert.equal(parsed.verses[0].bookId, 'JHN');
  assert.equal(parsed.verses[0].bookName, 'John');
  assert.equal(parsed.verses[0].chapter, 3);
  assert.equal(parsed.verses[0].verse, 16);
  assert.ok(parsed.verses[0].text.indexOf('For God so loved the world') === 0);
  assert.equal(parsed.translationId, 'web');
  assert.equal(parsed.translationName, 'World English Bible');
  assert.equal(parsed.translationNote, 'Public Domain');
});

test('parsesPassage accepts the live-probed multi-verse kjv shape', () => {
  const parsed = verse.parsesPassage({
    reference: 'Psalms 23:1-2',
    verses: [
      { book_id: 'PSA', book_name: 'Psalms', chapter: 23, verse: 1, text: 'The LORD\nis my shepherd; I shall not want.' },
      { book_id: 'PSA', book_name: 'Psalms', chapter: 23, verse: 2, text: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' }
    ],
    translation_id: 'kjv',
    translation_name: 'King James Version',
    translation_note: 'Public Domain'
  });
  assert.equal(parsed.verses.length, 2);
  assert.equal(parsed.translationId, 'kjv');
  assert.ok(parsed.verses[0].text.indexOf('my shepherd') !== -1);
});

test('parsesPassage degrades a dirty optional translation note without rejecting', () => {
  const parsed = verse.parsesPassage(envelope([REAL_VERSE], { translation_note: 99 }));
  assert.equal(parsed.translationNote, null, 'a dirty note is honestly unknown');
  const absent = verse.parsesPassage(envelope([REAL_VERSE], { translation_note: undefined }));
  assert.equal(absent.translationNote, null);
});

test('parsesPassage rejects a drifted envelope or verse entry, fail-closed', () => {
  assert.throws(() => verse.parsesPassage(null), /malformed/);
  assert.throws(() => verse.parsesPassage([]), /malformed/);
  assert.throws(() => verse.parsesPassage('verse'), /malformed/);
  assert.throws(() => verse.parsesPassage({}), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([REAL_VERSE], { reference: '' })), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([REAL_VERSE], { reference: 'r'.repeat(121) })), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([])), /malformed/, 'an empty passage is malformed, not a no-match');
  assert.throws(() => verse.parsesPassage(envelope([REAL_VERSE], { verses: 'two' })), /malformed/);
  const tooMany = [];
  for (let i = 0; i < 21; i += 1) tooMany.push(verseFor({ verse: i + 1 }));
  assert.throws(() => verse.parsesPassage(envelope(tooMany)), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ book_id: 'jhn' })])), /malformed/, 'lowercase book ids are refused');
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ book_id: 'JH N' })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ chapter: 0 })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ chapter: 501 })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ verse: 0 })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ book_name: '' })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ text: '' })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ text: 't'.repeat(1501) })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([verseFor({ book_name: 42 })])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([null])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope(['junk'])), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([REAL_VERSE], { translation_id: '' })), /malformed/);
  assert.throws(() => verse.parsesPassage(envelope([REAL_VERSE], { translation_name: 99 })), /malformed/);
});

test('classifiesError maps HTTP and network failures to friendly, honest text', () => {
  assert.match(verse.classifiesError(new Error('HTTP 404')), /could not be found/);
  assert.match(verse.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(verse.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(verse.classifiesError(new Error('HTTP 401')), /rejected the request/);
  assert.match(verse.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(verse.classifiesError(new Error('The verse request timed out.')), /timed out/);
  assert.match(verse.classifiesError(new Error('The verse response was malformed.')), /could not be read/);
  assert.match(verse.classifiesError(new Error('too large to read safely')), /too large/);
  assert.match(verse.classifiesError(new Error('The verse reference was not sanitized.')), /letters, numbers/);
  assert.match(verse.classifiesError(new Error('The verse translation was not recognized.')), /listed translations/);
  assert.match(verse.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable/);
  assert.equal(verse.classifiesError(new Error('some other failure')), null);
  assert.equal(verse.classifiesError(null), null);
});

test('fetchesPassage rejects a missing fetch without touching the network', async () => {
  await assert.rejects(() => verse.fetchesPassage(null, 'john 3:16', 'web'), /unavailable in this environment/);
  await assert.rejects(() => verse.fetchesPassage(undefined, 'john 3:16', 'web'), /unavailable in this environment/);
});

test('fetchesPassage refuses an unsanitizable reference before any network call', async () => {
  let fetchCalls = 0;
  const fetchImpl = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  await assert.rejects(() => verse.fetchesPassage(fetchImpl, 'bad\nref', 'web'), /letters, numbers, spaces/);
  await assert.rejects(() => verse.fetchesPassage(fetchImpl, '', 'web'), /letters, numbers, spaces/);
  assert.equal(fetchCalls, 0, 'no network call may happen for a refused reference');
});

test('fetchesPassage refuses a non-whitelisted translation before any network call', async () => {
  let fetchCalls = 0;
  const fetchImpl = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  await assert.rejects(() => verse.fetchesPassage(fetchImpl, 'john 3:16', 'niv'), /not recognized/);
  assert.equal(fetchCalls, 0, 'no network call may happen for a refused translation');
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

test('fetchesPassage uses the sanitized pinned URL and privacy-safe fetch init', async () => {
  let seenUrl = '';
  let seenInit = null;
  const fetchImpl = (url, init) => { seenUrl = url; seenInit = init; return Promise.resolve(streamResponse(JSON.stringify(REAL_SHAPE))); };
  const parsed = await verse.fetchesPassage(fetchImpl, '  john   3:16  ', 'kjv');
  assert.equal(seenUrl, 'https://bible-api.com/john%203%3A16?translation=kjv');
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(seenInit.referrerPolicy, 'no-referrer');
  assert.equal(seenInit.redirect, 'error');
  assert.equal(seenInit.headers['Accept'], 'application/json');
  assert.equal(parsed.verses.length, 1);
});

test('fetchesPassage maps an HTTP failure to the friendly message honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 503, body: null });
  await assert.rejects(
    () => verse.fetchesPassage(fetchImpl, 'john 3:16', 'web'),
    (error) => error.message.indexOf('server problem') !== -1 && error.originalMessage === 'HTTP 503'
  );
});

test('fetchesPassage maps the API 404 for an unknown passage honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 404, body: null });
  await assert.rejects(
    () => verse.fetchesPassage(fetchImpl, 'notabook 999', 'web'),
    (error) => error.message.indexOf('could not be found') !== -1 && error.originalMessage === 'HTTP 404'
  );
});

test('fetchesPassage rejects a malformed JSON body as unreadable', async () => {
  const fetchImpl = () => Promise.resolve(streamResponse('not json at all'));
  await assert.rejects(() => verse.fetchesPassage(fetchImpl, 'john 3:16', 'web'), /could not be read/);
});

test('fetchesPassage rejects a drifted envelope shape as malformed', async () => {
  const emptyVerses = () => Promise.resolve(streamResponse(JSON.stringify(envelope([]))));
  await assert.rejects(() => verse.fetchesPassage(emptyVerses, 'john 3:16', 'web'), /could not be read/);
  const drifted = () => Promise.resolve(streamResponse('{"reference":"","verses":[]}'));
  await assert.rejects(() => verse.fetchesPassage(drifted, 'john 3:16', 'web'), /could not be read/);
});
