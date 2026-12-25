'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let openlibrary;
if (typeof require === 'function') {
  openlibrary = require('../openlibrary-logic.js');
}
if (!openlibrary) openlibrary = globalThis.DaymarkOpenLibrary;

function makeBody(text) {
  const bytes = new TextEncoder().encode(text);
  let sent = false;
  return {
    getReader() {
      return {
        read() {
          if (sent) return Promise.resolve({ done: true });
          sent = true;
          return Promise.resolve({ done: false, value: bytes });
        },
        cancel() { return Promise.resolve(); }
      };
    },
    cancel() { return Promise.resolve(); }
  };
}

function cleanWork(overrides) {
  const base = {
    key: '/works/OL362427W',
    title: 'Romeo and Juliet',
    authors: [{ key: '/authors/OL9388A', name: 'William Shakespeare' }],
    first_publish_year: 1597,
    edition_count: 986,
    cover_id: 8257991
  };
  return Object.assign({}, base, overrides || {});
}

test('picksSubject only ever returns a pinned whitelist subject', () => {
  for (let i = 0; i < 200; i += 1) {
    const subject = openlibrary.picksSubject(() => i / 200);
    assert.ok(openlibrary.subjects.indexOf(subject) !== -1, 'subject must be whitelisted: ' + subject);
  }
});

test('picksSubject maps the rng draw onto the whitelist', () => {
  assert.equal(openlibrary.picksSubject(() => 0), openlibrary.subjects[0]);
  const lastIndex = openlibrary.picksSubject(() => 0.999999);
  assert.equal(lastIndex, openlibrary.subjects[openlibrary.subjects.length - 1]);
  assert.ok(openlibrary.subjects.indexOf(openlibrary.picksSubject(null)) !== -1,
    'the Math.random fallback still stays inside the whitelist');
});

test('buildsEndpoint accepts only whitelist subjects on the pinned host', () => {
  const url = openlibrary.buildsEndpoint('fantasy');
  assert.ok(url.lastIndexOf('https://openlibrary.org/subjects/fantasy.json?limit=12', 0) === 0);
  assert.equal(openlibrary.buildsEndpoint('nuclear-secrets'), null);
  assert.equal(openlibrary.buildsEndpoint(''), null);
  assert.equal(openlibrary.buildsEndpoint(undefined), null);
  assert.equal(openlibrary.buildsEndpoint('fantasy/../../admin'), null);
});

test('parsesWorkKey accepts only strict /works/OL{digits}W keys', () => {
  assert.equal(openlibrary.parsesWorkKey('/works/OL362427W'), '/works/OL362427W');
  assert.equal(openlibrary.parsesWorkKey('/works/OL1W'), '/works/OL1W');
  assert.equal(openlibrary.parsesWorkKey('//works/OL1W'), null);
  assert.equal(openlibrary.parsesWorkKey('https://openlibrary.org/works/OL1W'), null);
  assert.equal(openlibrary.parsesWorkKey('/works/OLX1W'), null);
  assert.equal(openlibrary.parsesWorkKey('/works/OL1A'), null);
  assert.equal(openlibrary.parsesWorkKey('/works/OL1'), null);
  assert.equal(openlibrary.parsesWorkKey('/authors/OL1W'), null);
  assert.equal(openlibrary.parsesWorkKey('/works/OL' + '9'.repeat(11) + 'W'), null);
  assert.equal(openlibrary.parsesWorkKey(null), null);
  assert.equal(openlibrary.parsesWorkKey(7), null);
});

test('parsesWork accepts a clean entry with the required core', () => {
  const work = openlibrary.parsesWork(cleanWork());
  assert.equal(work.key, '/works/OL362427W');
  assert.equal(work.title, 'Romeo and Juliet');
  assert.equal(work.firstPublishYear, 1597);
  assert.equal(work.editionCount, 986);
  assert.equal(work.coverUrl, 'https://covers.openlibrary.org/b/id/8257991-M.jpg');
});

test('parsesWork requires a clean key and bounded title', () => {
  assert.equal(openlibrary.parsesWork(cleanWork({ key: '/works/BOGUS' })), null);
  assert.equal(openlibrary.parsesWork(cleanWork({ title: '' })), null);
  assert.equal(openlibrary.parsesWork(cleanWork({ title: ' ' + 'x' })), null);
  assert.equal(openlibrary.parsesWork(cleanWork({ title: 'x'.repeat(301) })), null);
  assert.equal(openlibrary.parsesWork(cleanWork({ title: 'line\nbreak' })), null);
  assert.equal(openlibrary.parsesWork(null), null);
  assert.equal(openlibrary.parsesWork('text'), null);
  assert.equal(openlibrary.parsesWork([]), null);
});

test('parsesWork degrades dirty optional fields instead of dropping the entry', () => {
  const work = openlibrary.parsesWork(cleanWork({
    authors: [{ name: '' }, 'not-an-object'],
    first_publish_year: 1597.5,
    edition_count: 'many',
    cover_id: 0
  }));
  assert.equal(work.authors, null);
  assert.equal(work.firstPublishYear, null);
  assert.equal(work.editionCount, null);
  assert.equal(work.coverUrl, null);
  const partial = openlibrary.parsesWork(cleanWork({
    authors: [{ name: '' }, 'not-an-object', { name: 'Lewis Carroll' }]
  }));
  assert.deepEqual(partial.authors, ['Lewis Carroll'],
    'one clean author survives even when siblings are dirty');
});

test('parsesAuthors keeps at most three clean names and drops dirty entries', () => {
  const authors = openlibrary.parsesAuthors([
    { name: 'William Shakespeare' },
    { name: ' padded ' },
    { name: 'Lewis Carroll' },
    { name: 'Mary Shelley' },
    { name: 'Nobody' }
  ]);
  assert.deepEqual(authors, ['William Shakespeare', 'Lewis Carroll', 'Mary Shelley']);
  assert.equal(openlibrary.parsesAuthors([{ name: '' }]), null);
  assert.equal(openlibrary.parsesAuthors('nope'), null);
  assert.equal(openlibrary.parsesAuthors(null), null);
  assert.equal(openlibrary.parsesAuthors(undefined), null);
});

test('parsesCoverUrl is built only onto the pinned covers prefix', () => {
  assert.equal(openlibrary.parsesCoverUrl(1), 'https://covers.openlibrary.org/b/id/1-M.jpg');
  assert.equal(openlibrary.parsesCoverUrl(8257991), 'https://covers.openlibrary.org/b/id/8257991-M.jpg');
  assert.equal(openlibrary.parsesCoverUrl(0), null);
  assert.equal(openlibrary.parsesCoverUrl(-5), null);
  assert.equal(openlibrary.parsesCoverUrl(12.5), null);
  assert.equal(openlibrary.parsesCoverUrl('8257991'), null);
  assert.equal(openlibrary.parsesCoverUrl(1000000000001), null);
  assert.equal(openlibrary.parsesCoverUrl(null), null);
});

test('parsesWorks drops dirty entries with an honest count', () => {
  const parsed = openlibrary.parsesWorks({
    works: [
      cleanWork(),
      cleanWork({ key: '/works/BAD' }),
      cleanWork({ title: 42 })
    ]
  });
  assert.equal(parsed.works.length, 1);
  assert.equal(parsed.dropped, 2);
  assert.equal(parsed.total, undefined);
});

test('parsesWorks refuses malformed envelopes and zero survivors', () => {
  assert.throws(() => openlibrary.parsesWorks(null), /malformed/);
  assert.throws(() => openlibrary.parsesWorks({ works: 'nope' }), /malformed/);
  assert.throws(() => openlibrary.parsesWorks({ works: [] }), /malformed/);
  assert.throws(() => openlibrary.parsesWorks({ works: [{ key: '/works/BAD', title: 'x' }] }), /no readable books/);
  const thirteen = [];
  for (let i = 0; i < 13; i += 1) thirteen.push(cleanWork());
  assert.throws(() => openlibrary.parsesWorks({ works: thirteen }), /malformed/);
});

test('picksWork is deterministic under an injectable rng and bounded', () => {
  const works = [{ title: 'a' }, { title: 'b' }, { title: 'c' }];
  assert.equal(openlibrary.picksWork(works, () => 0).title, 'a');
  assert.equal(openlibrary.picksWork(works, () => 0.5).title, 'b');
  assert.equal(openlibrary.picksWork(works, () => 0.999).title, 'c');
  assert.equal(openlibrary.picksWork(works, () => 5).title, 'a');
  assert.equal(openlibrary.picksWork(works, () => NaN).title, 'a');
  assert.throws(() => openlibrary.picksWork([], () => 0), /malformed/);
  assert.throws(() => openlibrary.picksWork('nope', null), /malformed/);
});

test('classifiesError maps failure classes to friendly messages', () => {
  assert.ok(openlibrary.classifiesError(new Error('HTTP 429')).indexOf('limited') !== -1);
  assert.ok(openlibrary.classifiesError(new Error('HTTP 404')).indexOf('rejected') !== -1);
  assert.ok(openlibrary.classifiesError(new Error('HTTP 503')).indexOf('server problem') !== -1);
  assert.ok(openlibrary.classifiesError(new Error('request timed out')).indexOf('timed out') !== -1);
  assert.ok(openlibrary.classifiesError(new Error('data was too large')).indexOf('too large') !== -1);
  assert.ok(openlibrary.classifiesError(new Error('response was malformed')).indexOf('could not be read') !== -1);
  assert.ok(openlibrary.classifiesError(new Error('fetch is unavailable in this environment.')).indexOf('unavailable in this environment') !== -1);
  assert.equal(openlibrary.classifiesError(new Error('mystery')), null);
  assert.equal(openlibrary.classifiesError(null), null);
});

test('fetchesWork loads a real book from a stubbed fetch on the pinned URL', async () => {
  const calls = [];
  const response = {
    ok: true,
    status: 200,
    body: makeBody(JSON.stringify({
      name: 'fantasy',
      works: [cleanWork(), cleanWork({ key: '/works/BOGUS' })]
    }))
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url: url, init: init });
    return response;
  };
  const work = await openlibrary.fetchesWork(fetchImpl, () => 0);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.lastIndexOf('https://openlibrary.org/subjects/adventure.json?limit=12', 0) === 0);
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].init.redirect, 'error');
  assert.ok(work.title, 'a work is returned');
  assert.equal(work.dropped, 1);
  assert.equal(work.total, 1);
  assert.equal(typeof work.subject, 'string');
  assert.ok(openlibrary.subjects.indexOf(work.subject) !== -1);
});

test('fetchesWork refuses non-200 responses with a typed friendly error', async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, body: makeBody('') });
  let caught = null;
  try {
    await openlibrary.fetchesWork(fetchImpl, () => 0);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('rejected') !== -1);
  assert.equal(caught.originalMessage, 'HTTP 404');
});

test('fetchesWork refuses a fetch-less environment with a typed error', async () => {
  let caught = null;
  try {
    await openlibrary.fetchesWork(null, () => 0);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('unavailable in this environment') !== -1);
});
