'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let gutenberg;
if (typeof require === 'function') {
  gutenberg = require('../gutenberg-logic.js');
}
if (!gutenberg) gutenberg = globalThis.DaymarkGutenberg;

// A trimmed copy of the LIVE probed envelope shape for search words
// "sherlock" (gutendex.com answers with { count, next, previous, results },
// already ordered most-downloaded first).
const REAL_SHAPE = {
  count: 209,
  next: 'https://gutendex.com/books/?search=sherlock&page=2&languages=en&sort=popular',
  previous: null,
  results: [
    {
      id: 1661,
      title: 'The Adventures of Sherlock Holmes',
      authors: [{ name: 'Doyle, Arthur Conan', birth_year: 1859, death_year: 1930 }],
      subjects: ['Holmes, Sherlock (Fictitious character) -- Fiction', 'Private investigators -- England -- Fiction', 'Mystery fiction'],
      bookshelves: ['Best Books Ever Listings', 'Detective Fiction'],
      languages: ['en'],
      copyright: false,
      media_type: 'Text',
      formats: {
        'text/html': 'https://www.gutenberg.org/ebooks/1661.html.images',
        'application/epub+zip': 'https://www.gutenberg.org/ebooks/1661.epub3.images',
        'image/jpeg': 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg',
        'text/plain; charset=utf-8': 'https://www.gutenberg.org/ebooks/1661.txt.utf-8'
      },
      download_count: 91000
    },
    {
      id: 108,
      title: 'A Modest Proposal',
      authors: [{ name: 'Swift, Jonathan', birth_year: 1667, death_year: 1745 }],
      subjects: ['Political satire, English', 'Ireland -- Politics and government -- 18th century'],
      bookshelves: ['Harvard Classics'],
      languages: ['en'],
      copyright: false,
      media_type: 'Text',
      formats: {
        'text/plain; charset=utf-8': 'https://www.gutenberg.org/ebooks/108.txt.utf-8'
      },
      download_count: 12000
    }
  ]
};

function bookFor(id, title) {
  return {
    id: id,
    title: title,
    authors: [{ name: 'Doyle, Arthur Conan', birth_year: 1859, death_year: 1930 }],
    subjects: ['Detective fiction'],
    bookshelves: ['Best Books Ever Listings'],
    languages: ['en'],
    copyright: false,
    media_type: 'Text',
    formats: {
      'image/jpeg': 'https://www.gutenberg.org/cache/epub/' + String(id) + '/pg' + String(id) + '.cover.medium.jpg',
      'text/plain; charset=utf-8': 'https://www.gutenberg.org/ebooks/' + String(id) + '.txt.utf-8'
    },
    download_count: 1000
  };
}

test('the module pins the keyless HTTPS Gutendex endpoint', () => {
  assert.equal(gutenberg.endpoint, 'https://gutendex.com/books/');
  assert.ok(
    gutenberg.endpoint.indexOf('https://') === 0,
    'the endpoint must be HTTPS'
  );
  assert.equal(gutenberg.pinnedHostPrefix, 'https://www.gutenberg.org/');
});

test('the module exports the documented pure surface', () => {
  for (const name of [
    'normalizesQuery',
    'formatsCount',
    'buildsSearchUrl',
    'parsesGutenberg',
    'classifiesError',
    'fetchesBooks'
  ]) {
    assert.equal(typeof gutenberg[name], 'function', name + ' must be a function');
  }
  assert.equal(gutenberg.maxPayloadBytes, 256 * 1024);
  assert.equal(gutenberg.defaultTimeoutMs, 10000);
});

test('normalizesQuery sanitizes search words before any fetch', () => {
  assert.equal(gutenberg.normalizesQuery('  Sherlock   Holmes '), 'Sherlock Holmes');
  assert.equal(gutenberg.normalizesQuery("Alice's Adventures"), "Alice's Adventures");
  assert.equal(gutenberg.normalizesQuery('War & Peace'), null, 'ampersand is refused');
  assert.equal(gutenberg.normalizesQuery('<script>'), null, 'angle brackets are refused');
  assert.equal(gutenberg.normalizesQuery(''), null);
  assert.equal(gutenberg.normalizesQuery('   '), null);
  assert.equal(gutenberg.normalizesQuery('a'.repeat(81)), null, 'over-long input is refused');
  assert.equal(gutenberg.normalizesQuery(null), null);
  assert.equal(gutenberg.normalizesQuery(7), null);
  assert.equal(gutenberg.normalizesQuery('line\nbreak'), null, 'control chars are refused');
});

test('formatsCount is deterministic, grouped, and locale-free', () => {
  assert.equal(gutenberg.formatsCount(209), '209');
  assert.equal(gutenberg.formatsCount(91000), '91,000');
  assert.equal(gutenberg.formatsCount(1234567), '1,234,567');
  assert.equal(gutenberg.formatsCount(0), '0');
  assert.equal(gutenberg.formatsCount(-5), '');
  assert.equal(gutenberg.formatsCount(NaN), '');
  assert.equal(gutenberg.formatsCount('12'), '');
});

test('buildsSearchUrl builds the pinned request with encoded search words', () => {
  assert.equal(
    gutenberg.buildsSearchUrl('Sherlock Holmes'),
    'https://gutendex.com/books/?search=Sherlock%20Holmes&languages=en&sort=popular'
  );
  assert.equal(
    gutenberg.buildsSearchUrl("Alice's Adventures"),
    'https://gutendex.com/books/?search=Alice\'s%20Adventures&languages=en&sort=popular'
  );
});

test('buildsSearchUrl refuses dirty search words before any fetch', () => {
  assert.throws(() => gutenberg.buildsSearchUrl('War & Peace'), /letters/);
  assert.throws(() => gutenberg.buildsSearchUrl(''), /letters/);
  assert.throws(() => gutenberg.buildsSearchUrl(null), /letters/);
  assert.throws(() => gutenberg.buildsSearchUrl('a'.repeat(81)), /letters/);
});

test('parsesGutenberg accepts the real envelope shape and keeps catalog order', () => {
  const parsed = gutenberg.parsesGutenberg(REAL_SHAPE, 'sherlock');
  assert.equal(parsed.query, 'sherlock');
  assert.equal(parsed.totalMatches, 209);
  assert.equal(parsed.count, 2);
  assert.equal(parsed.shown, 2);
  assert.equal(parsed.noMatches, false);
  assert.equal(parsed.books[0].id, 1661);
  assert.equal(parsed.books[0].title, 'The Adventures of Sherlock Holmes');
  assert.equal(parsed.books[0].author, 'Doyle, Arthur Conan');
  assert.equal(parsed.books[0].authorYears, ' (1859-1930)');
  assert.equal(parsed.books[0].copyright, false);
  assert.equal(parsed.books[0].downloadCount, 91000);
  assert.equal(parsed.books[0].coverUrl, 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg');
  assert.equal(parsed.books[0].textUrl, 'https://www.gutenberg.org/ebooks/1661.txt.utf-8');
  assert.deepEqual(parsed.books[0].subjects, [
    'Holmes, Sherlock (Fictitious character) -- Fiction',
    'Private investigators -- England -- Fiction',
    'Mystery fiction'
  ]);
  assert.equal(parsed.anyTruncated, false);
});

test('parsesGutenberg drops dirty optional fields without rejecting the payload', () => {
  const payload = JSON.parse(JSON.stringify(REAL_SHAPE));
  payload.results[0].subjects = ['Clean subject', 'Dirty\x01subject', 42, null, 'Another clean subject'];
  payload.results[0].formats['image/jpeg'] = 'https://evil.example.com/cover.jpg';
  payload.results[0].formats['text/plain; charset=utf-8'] = 'not-a-url';
  const parsed = gutenberg.parsesGutenberg(payload, 'sherlock');
  assert.deepEqual(parsed.books[0].subjects, ['Clean subject', 'Another clean subject']);
  assert.equal(parsed.books[0].coverUrl, null, 'off-host cover is dropped');
  assert.equal(parsed.books[0].textUrl, null, 'off-host text link is dropped');
  assert.equal(parsed.count, 2, 'the payload itself still parses');
});

test('parsesGutenberg answers an empty result list honestly', () => {
  const empty = {
    count: 0,
    next: null,
    previous: null,
    results: []
  };
  const parsed = gutenberg.parsesGutenberg(empty, 'zzzqqq');
  assert.equal(parsed.noMatches, true);
  assert.equal(parsed.count, 0);
  assert.equal(parsed.totalMatches, 0);
});

test('parsesGutenberg caps the shown books at five', () => {
  const payload = {
    count: 7,
    next: null,
    previous: null,
    results: [bookFor(1, 'One'), bookFor(2, 'Two'), bookFor(3, 'Three'),
      bookFor(4, 'Four'), bookFor(5, 'Five'), bookFor(6, 'Six'), bookFor(7, 'Seven')]
  };
  const parsed = gutenberg.parsesGutenberg(payload, 'classics');
  assert.equal(parsed.count, 7);
  assert.equal(parsed.shown, gutenberg.maxShown);
});

test('parsesGutenberg accepts null author years and an empty author list', () => {
  const payload = JSON.parse(JSON.stringify(REAL_SHAPE));
  payload.results[0].authors[0].birth_year = null;
  payload.results[0].authors[0].death_year = null;
  let parsed = gutenberg.parsesGutenberg(payload, 'sherlock');
  assert.equal(parsed.books[0].authorYears, '');
  payload.results[0].authors = [];
  parsed = gutenberg.parsesGutenberg(payload, 'sherlock');
  assert.equal(parsed.books[0].author, '');
  assert.equal(parsed.books[0].authorYears, '');
});

test('parsesGutenberg rejects drifted or dirty envelopes, fail-closed', () => {
  assert.throws(() => gutenberg.parsesGutenberg(null, 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg([], 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg('books', 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { count: 'many' }), 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { count: -1 }), 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: 'rows' }), 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: new Array(33).fill(bookFor(1, 'X')) }), 'sherlock'),
    /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [null] }), 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [bookFor(0, 'Zero id')] }), 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [bookFor(1.5, 'Fractional id')] }), 'sherlock'),
    /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [bookFor(1, 'Dirty\x01title')] }), 'sherlock'),
    /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [bookFor(1, '')] }), 'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { copyright: 'no' })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { download_count: 'many' })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { download_count: -3 })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { authors: 'one' })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { authors: [{ name: 'Dirty\x01Author' }] })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { authors: [{ name: 'A', birth_year: 1930, death_year: 1859 }] })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { authors: [{ name: 'A', birth_year: 'old' }] })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { languages: ['english'] })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { languages: 'en' })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(
    Object.assign({}, REAL_SHAPE, { results: [Object.assign(bookFor(1, 'T'), { subjects: 'one' })] }),
    'sherlock'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(REAL_SHAPE, 'War & Peace'), /malformed/);
  assert.throws(() => gutenberg.parsesGutenberg(REAL_SHAPE, ''), /malformed/);
});

test('parsesGutenberg truncates over-long titles and subjects honestly', () => {
  const longTitle = 'The Very Long Complete Title Of A Book'.repeat(4);
  const payload = {
    count: 1,
    next: null,
    previous: null,
    results: [bookFor(1, longTitle)]
  };
  let parsed = gutenberg.parsesGutenberg(payload, 'long');
  assert.equal(parsed.books[0].title.length, gutenberg.maxTitleChars + 3);
  assert.ok(parsed.books[0].title.endsWith('...'));
  assert.equal(parsed.anyTruncated, true);
  payload.results[0].title = 'Short title';
  payload.results[0].subjects = ['A subject line that runs long enough to need an honest display truncation in the card'];
  parsed = gutenberg.parsesGutenberg(payload, 'long');
  assert.equal(parsed.books[0].subjects[0].length, gutenberg.maxSubjectChars + 3);
  assert.equal(parsed.anyTruncated, true);
});

test('classifiesError maps HTTP and network failures to friendly, honest text', () => {
  assert.match(gutenberg.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(gutenberg.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(gutenberg.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(gutenberg.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(gutenberg.classifiesError(new Error('The classics request timed out.')), /timed out/);
  assert.match(gutenberg.classifiesError(new Error('The classics response was malformed.')), /could not be read/);
  assert.match(gutenberg.classifiesError(new Error('too large to read safely')), /too large/);
  assert.match(gutenberg.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable/);
  assert.equal(gutenberg.classifiesError(new Error('some other failure')), null);
  assert.equal(gutenberg.classifiesError(null), null);
});

test('fetchesBooks rejects a missing fetch without touching the network', async () => {
  await assert.rejects(
    () => gutenberg.fetchesBooks(null, 'sherlock'),
    /unavailable in this environment/
  );
  await assert.rejects(
    () => gutenberg.fetchesBooks(undefined, 'sherlock'),
    /unavailable in this environment/
  );
});

test('fetchesBooks refuses dirty search words before calling fetch', async () => {
  let fetchCalls = 0;
  const countingFetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  await assert.rejects(
    () => gutenberg.fetchesBooks(countingFetch, 'War & Peace'),
    /letters/
  );
  assert.equal(fetchCalls, 0, 'no fetch may happen for dirty search words');
});

test('fetchesBooks builds the URL, reads the bounded body, and parses', async () => {
  let seenUrl = '';
  let seenInit = null;
  const payload = JSON.stringify(REAL_SHAPE);
  const fetchImpl = (url, init) => {
    seenUrl = url;
    seenInit = init;
    return Promise.resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          let served = false;
          return {
            read() {
              if (served) return Promise.resolve({ done: true, value: undefined });
              served = true;
              return Promise.resolve({ done: false, value: new TextEncoder().encode(payload) });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  };
  const parsed = await gutenberg.fetchesBooks(fetchImpl, 'sherlock');
  assert.equal(
    seenUrl,
    'https://gutendex.com/books/?search=sherlock&languages=en&sort=popular'
  );
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(seenInit.referrerPolicy, 'no-referrer');
  assert.equal(seenInit.redirect, 'error');
  assert.equal(seenInit.headers['Accept'], 'application/json');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.books[0].id, 1661);
});

test('fetchesBooks maps an HTTP failure to the friendly message honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 503, body: null });
  await assert.rejects(
    () => gutenberg.fetchesBooks(fetchImpl, 'sherlock'),
    (error) => error.message.indexOf('server problem') !== -1
      && error.originalMessage === 'HTTP 503'
  );
});

test('fetchesBooks rejects a malformed JSON body as unreadable', async () => {
  const fetchImpl = () => Promise.resolve({
    ok: true,
    status: 200,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: new TextEncoder().encode('not json at all') });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  });
  await assert.rejects(
    () => gutenberg.fetchesBooks(fetchImpl, 'sherlock'),
    /could not be read/
  );
});
