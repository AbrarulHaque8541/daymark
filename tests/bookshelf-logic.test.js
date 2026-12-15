'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../bookshelf-logic.js');
}
if (!logic) logic = globalThis.DaymarkBookshelf;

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

function samplePayload() {
  return {
    key: '/subjects/classics',
    name: 'classics',
    work_count: 3,
    works: [
      { key: '/works/OL111W', title: 'First Shelf Book', authors: [{ name: 'Alice Author' }], first_publish_year: 1901 },
      { key: '/works/OL222W', title: 'Second Shelf Book', authors: [{ name: 'Bob Author' }], first_publish_year: 1922 },
      { key: '/works/OL333W', title: 'Third Shelf Book', authors: [], first_publish_year: null }
    ]
  };
}

test('endpointUrl pins the keyless HTTPS Open Library subjects API', () => {
  assert.strictEqual(logic.endpointUrl, 'https://openlibrary.org/subjects/');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
});

test('the subject table stays curated and family-safe', () => {
  assert.deepStrictEqual(logic.subjects.map((s) => s.id), [
    'classics', 'adventure', 'mystery', 'poetry', 'science-fiction', 'fairy-tales'
  ]);
});

test('normalizesSubject accepts table ids, defaults empty values and refuses junk', () => {
  assert.strictEqual(logic.normalizesSubject(null), 'classics');
  assert.strictEqual(logic.normalizesSubject(undefined), 'classics');
  assert.strictEqual(logic.normalizesSubject(''), 'classics');
  assert.strictEqual(logic.normalizesSubject('   '), 'classics');
  assert.strictEqual(logic.normalizesSubject('  Mystery '), 'mystery');
  assert.strictEqual(logic.normalizesSubject('SCIENCE-FICTION'), 'science-fiction');
  assert.strictEqual(logic.normalizesSubject('fairy-tales'), 'fairy-tales');
  assert.strictEqual(logic.normalizesSubject('bogus'), null);
  assert.strictEqual(logic.normalizesSubject(42), null);
  assert.strictEqual(logic.normalizesSubject(['classics']), null);
});

test('buildsSubjectUrl builds the pinned keyless request and refuses unknown shelves', () => {
  assert.strictEqual(logic.buildsSubjectUrl('poetry'), 'https://openlibrary.org/subjects/poetry.json?limit=48&details=false');
  assert.strictEqual(logic.buildsSubjectUrl(''), 'https://openlibrary.org/subjects/classics.json?limit=48&details=false');
  assert.throws(() => logic.buildsSubjectUrl('bogus'), /Unknown bookshelf subject/);
});

test('parsesWorks spotlights the work chosen by the injected rng', () => {
  const record = logic.parsesWorks(samplePayload(), 'classics', () => 0.5);
  assert.strictEqual(record.subject, 'classics');
  assert.strictEqual(record.title, 'Second Shelf Book');
  assert.strictEqual(record.author, 'Bob Author');
  assert.strictEqual(record.firstPublishYear, 1922);
  assert.strictEqual(record.link, 'https://openlibrary.org/works/OL222W');
  assert.strictEqual(record.workCount, 3);
  assert.strictEqual(record.titleTruncated, false);
  assert.strictEqual(record.authorTruncated, false);
  assert.strictEqual(record.linkTruncated, false);
});

test('parsesWorks tolerates null authors, empty author lists and null years', () => {
  const record = logic.parsesWorks(samplePayload(), 'classics', () => 0.99);
  assert.strictEqual(record.title, 'Third Shelf Book');
  assert.strictEqual(record.author, null);
  assert.strictEqual(record.firstPublishYear, null);
});

test('parsesWorks defaults the rng to the platform random and validates its output', () => {
  const record = logic.parsesWorks(samplePayload(), 'classics');
  assert.ok(record.title.length > 0);
  assert.ok(record.workCount === 3);
  assert.throws(() => logic.parsesWorks(samplePayload(), 'classics', () => 1.2), /malformed/);
  assert.throws(() => logic.parsesWorks(samplePayload(), 'classics', () => NaN), /malformed/);
  assert.throws(() => logic.parsesWorks(samplePayload(), 'classics', () => -0.5), /malformed/);
});

test('parsesWorks rejects malformed envelopes and dirty works', () => {
  assert.throws(() => logic.parsesWorks(null, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks('nope', 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks([], 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W' }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ title: 'x' }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: 'OL1W', title: 'x' }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL 1/W', title: 'x' }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: '' }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: 'a' + String.fromCharCode(7) + 'b' }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: 'x', authors: 'nope' }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: 'x', authors: [{ name: '' }] }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: 'x', first_publish_year: 900 }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: 'x', first_publish_year: 2101 }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: 'x', first_publish_year: 1922.5 }] }, 'classics'), /malformed/);
  assert.throws(() => logic.parsesWorks({ works: [{ key: '/works/OL1W', title: 'x' }, 'junk'] }, 'classics'), /malformed/);
});

test('parsesWorks rejects an oversized shelf instead of reading it all', () => {
  const huge = { works: [] };
  for (let i = 0; i < logic.maxWorks + 1; i += 1) {
    huge.works.push({ key: '/works/OL' + String(i) + 'W', title: 'Book ' + String(i) });
  }
  assert.throws(() => logic.parsesWorks(huge, 'classics'), /malformed/);
});

test('parsesWorks truncates oversized titles, authors and links honestly', () => {
  const payload = {
    works: [
      {
        key: '/works/OL999W',
        title: 'T'.repeat(260),
        authors: [{ name: 'A'.repeat(200) }],
        first_publish_year: 1888
      }
    ]
  };
  const record = logic.parsesWorks(payload, 'classics', () => 0);
  assert.strictEqual(record.titleTruncated, true);
  assert.ok(record.title.endsWith('...'));
  assert.ok(record.title.length <= logic.maxTitleChars + 3);
  assert.strictEqual(record.authorTruncated, true);
  assert.ok(record.author.length <= logic.maxAuthorChars + 3);
  assert.strictEqual(record.linkTruncated, false);
  assert.strictEqual(record.link, 'https://openlibrary.org/works/OL999W');
});

test('classifyError explains limits, outages and timeouts in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The bookshelf request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The bookshelf response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The bookshelf response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('Unknown bookshelf subject. Pick one of the listed shelves.')), null);
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesBooks calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesBooks(fetchImpl, 'mystery', () => 0.5);
  assert.strictEqual(requested, 'https://openlibrary.org/subjects/mystery.json?limit=48&details=false');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.requestedUrl, requested);
  assert.strictEqual(record.subject, 'mystery');
});

test('an HTTP 403 response surfaces the honest limit message', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesBooks(failing, 'classics'), /limited this request/);
});

test('an HTTP 503 response surfaces the server-problem message', async () => {
  const failing = async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesBooks(failing, 'classics'), /server problem/);
});

test('a non-JSON body is reported as unreadable', async () => {
  const weird = async () => okResponse('<html>not json</html>');
  await assert.rejects(() => logic.fetchesBooks(weird, 'classics'), /could not be read|malformed/);
});

test('a dirty shelf body is rejected after a successful fetch', async () => {
  const dirty = async () => okResponse('{"works":[{"key":"junk"}]}');
  await assert.rejects(() => logic.fetchesBooks(dirty, 'classics'), /could not be read/);
});

test('missing fetch degrades with an honest message', async () => {
  await assert.rejects(() => logic.fetchesBooks(null, 'classics'), /unavailable in this environment/);
});
