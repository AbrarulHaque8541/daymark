'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../openalex-logic.js');
}
if (!logic) logic = globalThis.DaymarkOpenAlex;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'openalex-logic.js'), 'utf8');

function author(name) {
  return { author: { id: 'https://openalex.org/A5000000001', display_name: name } };
}

function work(idNum, date, overrides) {
  const base = {
    id: 'https://openalex.org/W' + idNum,
    doi: 'https://doi.org/10.1000/daymark.' + idNum,
    title: 'A field study of daymark navigation aids',
    publication_date: date,
    cited_by_count: 5,
    open_access: { is_oa: true, oa_status: 'gold', oa_url: 'https://example.org/final.pdf' },
    authorships: [author('Ada Lovelace'), author('Grace Hopper')],
    primary_location: {
      is_oa: true,
      landing_page_url: 'https://example.org/landing',
      source: { id: 'https://openalex.org/S1', display_name: 'Journal of Daymark Studies' }
    }
  };
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete base[key];
      else base[key] = overrides[key];
    }
  }
  return base;
}

const D1 = '2026-12-21';
const D2 = '2026-12-22';
const D3 = '2026-12-23';

const ENVELOPE = {
  meta: { count: 3, per_page: 24 },
  results: [work(1001, D1), work(1002, D2), work(1003, D3, { doi: undefined })]
};

test('the openalex module pins the keyless HTTPS OpenAlex endpoint', () => {
  assert.ok(logic.endpoint.lastIndexOf('https://api.openalex.org/works?', 0) === 0);
  assert.equal(logic.sourcePageUrl, 'https://openalex.org');
  assert.ok(logicSource.indexOf("endpoint: 'https://api.openalex.org/works?filter=is_oa:true&sort=publication_date:desc&per_page=24") !== -1,
    'the endpoint is a single pinned constant');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in openalex-logic.js');
});

test('the openalex module exports the documented pure surface', () => {
  for (const name of ['parsesWorks', 'sortsWorks', 'classifiesError', 'fetchesFreshResearch']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
});

test('the openalex modules never persist anything on the device', () => {
  for (const needle of ['localStorage', 'sessionStorage', 'indexedDB']) {
    assert.ok(logicSource.indexOf(needle) === -1, 'no ' + needle + ' in openalex-logic.js');
  }
});

test('the openalex card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in openalex-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in openalex-logic.js');
});

test('the openalex request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in openalex-logic.js: the request URL is a pinned constant');
  assert.ok(logicSource.indexOf('Math.random') === -1,
    'no random draw in openalex-logic.js: the card renders the freshest works');
});

test('isStrictDate: rejects every non-strict shape', () => {
  const bad = [
    null, undefined, 42, '', '2026-12-21T00:00:00Z', '2026-12-21 00:00:00',
    '2026-13-21', '2026-00-21', '2026-02-30', '2027-02-29', '2026-12-32',
    '999-12-21', ' 2026-12-21', '2026-12-21 '
  ];
  const parsed = logic.parsesWorks({ results: [] });
  assert.deepEqual(parsed, { works: [], dropped: 0 }, 'an empty result set is honest, not fatal');
  for (const value of bad) {
    const probe = { results: [work(1, D1, { publication_date: value })] };
    assert.throws(() => logic.parsesWorks(probe), /malformed/,
      'a dirty publication date must be refused: ' + String(value));
  }
});

test('isStrictDate: accepts real calendar dates including leap years', () => {
  for (const good of ['2026-12-23', '2024-02-29', '2000-02-29', '1000-01-01']) {
    const clean = logic.parsesWorks({ results: [work(1, good)] }).works;
    assert.equal(clean.length, 1, 'accepted: ' + good);
    assert.equal(clean[0].date, good);
  }
});

test('parsesWorkId: only accepts the pinned OpenAlex work-id shape', () => {
  const good = logic.parsesWorks({ results: [work(4242, D1)] }).works[0];
  assert.equal(good.id, 'https://openalex.org/W4242');
  assert.equal(good.numericId, 4242);
  const bad = ['W4242', 'https://openalex.org/A4242', 'https://evil.example/W4242',
    'https://openalex.org/W4242x', 'https://openalex.org/W', 'https://openalex.org/W00000000000000000',
    null, 42];
  for (const value of bad) {
    const probe = { results: [work(1, D1, { id: value })] };
    assert.throws(() => logic.parsesWorks(probe), /malformed/, 'refused: ' + String(value));
  }
});

test('parsesWorks: accepts the real OpenAlex envelope shape', () => {
  const parsed = logic.parsesWorks(ENVELOPE);
  assert.equal(parsed.works.length, 3);
  assert.equal(parsed.dropped, 0);
  const first = parsed.works[0];
  assert.equal(first.id, 'https://openalex.org/W1001');
  assert.equal(first.title, 'A field study of daymark navigation aids');
  assert.equal(first.date, D1);
  assert.equal(first.doiUrl, 'https://doi.org/10.1000/daymark.1001');
  assert.deepEqual(first.authors, ['Ada Lovelace', 'Grace Hopper']);
  assert.equal(first.venue, 'Journal of Daymark Studies');
  assert.equal(first.citations, 5);
  const third = parsed.works[2];
  assert.equal(third.doiUrl, null, 'an absent doi degrades to null');
});

test('parsesWorks: drops dirty works but keeps clean survivors', () => {
  const results = [
    work(2001, D1),
    work(2002, D1, { id: 'https://openalex.org/X2002' }),
    work(2003, D1, { title: '' }),
    work(2004, D1, { publication_date: '2026-02-30' }),
    work(2005, D1, { open_access: { is_oa: false } }),
    work(2006, D1, { open_access: null }),
    work(2007, D1, { title: 'Bad' + String.fromCharCode(10) + 'Title' }),
    work(2008, D1, { id: 'https://openalex.org/W' })
  ];
  const parsed = logic.parsesWorks({ results: results });
  assert.equal(parsed.works.length, 1);
  assert.equal(parsed.dropped, 7);
});

test('parsesWorks: the required core fields are all enforced', () => {
  const probes = [
    { results: [null] },
    { results: [42] },
    { results: [work(1, D1, { title: null })] },
    { results: [work(1, D1, { title: 'x'.repeat(301) })] },
    { results: [work(1, D1, { open_access: 'yes' })] }
  ];
  for (const probe of probes) {
    assert.throws(() => logic.parsesWorks(probe), /malformed/, JSON.stringify(probe).slice(0, 80));
  }
  assert.throws(() => logic.parsesWorks({ results: [work(1, D1, { title: null })] }), /malformed/);
});

test('parsesWorks: dirty optional fields degrade to null instead of rejecting', () => {
  const dirty = work(3001, D1, {
    doi: 'https://evil.example/10.1000/nope',
    authorships: [{ author: { display_name: 'Bad' + String.fromCharCode(10) + 'Name' } }],
    primary_location: { source: { display_name: 'Bad' + String.fromCharCode(10) + 'Venue' } },
    cited_by_count: 'many'
  });
  const clean = logic.parsesWorks({ results: [dirty] }).works;
  assert.equal(clean.length, 1);
  assert.equal(clean[0].doiUrl, null, 'a foreign doi host degrades, not rejects');
  assert.equal(clean[0].authors, null, 'a dirty author list degrades, not rejects');
  assert.equal(clean[0].venue, null, 'a dirty venue degrades, not rejects');
  assert.equal(clean[0].citations, null, 'a dirty citation count degrades, not rejects');
  const sparse = work(3002, D1);
  sparse.doi = null;
  sparse.authorships = undefined;
  sparse.primary_location = undefined;
  sparse.cited_by_count = undefined;
  const cleanSparse = logic.parsesWorks({ results: [sparse] }).works[0];
  assert.equal(cleanSparse.doiUrl, null);
  assert.equal(cleanSparse.authors, null);
  assert.equal(cleanSparse.venue, null);
  assert.equal(cleanSparse.citations, null);
});

test('parsesWorks: the doi suffix is bounded and single-slash safe', () => {
  const accepted = logic.parsesWorks({ results: [
    work(4001, D1, { doi: 'https://doi.org/10.1000/a(b)c:d-e_f/g' })
  ] }).works[0];
  assert.equal(accepted.doiUrl, 'https://doi.org/10.1000/a(b)c:d-e_f/g');
  const bad = [
    'https://doi.org//' + 'x',
    'https://doi.org/10.1000/' + 'x'.repeat(170),
    'https://doi.org/10.10 00/x',
    'http://doi.org/10.1000/x',
    'https://evil.org/10.1000/x'
  ];
  for (const value of bad) {
    const probe = { results: [work(4002, D1, { doi: value })] };
    const clean = logic.parsesWorks({ results: [work(4002, D1)] }).works;
    assert.equal(logic.parsesWorks(probe).works[0].doiUrl, null, 'degraded: ' + value);
    assert.equal(clean.length, 1, 'the control survivor is untouched');
  }
});

test('parsesWorks: rejects foreign shapes and oversized lists', () => {
  assert.throws(() => logic.parsesWorks(null), /malformed/);
  assert.throws(() => logic.parsesWorks([work(1, D1)]), /malformed/);
  assert.throws(() => logic.parsesWorks('{}'), /malformed/);
  assert.throws(() => logic.parsesWorks({ results: new Array(25).fill(work(1, D1)) }), /malformed/);
  assert.throws(() => logic.parsesWorks({ results: [work(1, D1, { title: null })] }), /malformed/,
    'a result set with zero clean works is refused');
});

test('parsesWorks: an oversized author list degrades to null', () => {
  const many = [];
  for (let i = 0; i < 61; i += 1) many.push(author('Author ' + i));
  const clean = logic.parsesWorks({ results: [work(5001, D1, { authorships: many })] }).works[0];
  assert.equal(clean.authors, null, 'an oversized author list degrades honestly');
});

test('sortsWorks: orders by date then id, newest first, without mutating the input', () => {
  const input = logic.parsesWorks({ results: [work(3, D1), work(1, D3), work(2, D2)] }).works;
  const snapshot = JSON.stringify(input);
  const sorted = logic.sortsWorks(input);
  assert.deepEqual(sorted.map((w) => w.numericId), [1, 2, 3], 'the newest work leads');
  assert.equal(JSON.stringify(input), snapshot, 'the input order is preserved');
  assert.throws(() => logic.sortsWorks(null), /malformed/);
});

test('classifiesError: maps real failure classes to honest friendly messages', () => {
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(logic.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(logic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(logic.classifiesError(new Error('The OpenAlex request timed out.')), /timed out/);
  assert.match(logic.classifiesError(new Error('The OpenAlex data was too large to read safely. Try again later.')), /too large/);
  assert.match(logic.classifiesError(new Error('The OpenAlex response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable in this environment/);
  assert.equal(logic.classifiesError(new Error('mystery')), null);
  assert.equal(logic.classifiesError(null), null);
});

test('fetchesFreshResearch: hits only the pinned endpoint and returns the sorted works', async () => {
  const seenUrls = [];
  const seenInits = [];
  const fetchImpl = (url, init) => {
    seenUrls.push(url);
    seenInits.push(init);
    return Promise.resolve(makeTextResponse(JSON.stringify({
      meta: { count: 3 },
      results: [ENVELOPE.results[2], ENVELOPE.results[0], ENVELOPE.results[1]]
    })));
  };
  const draw = await logic.fetchesFreshResearch(fetchImpl);
  assert.equal(seenUrls.length, 1);
  assert.equal(seenUrls[0], logic.endpoint);
  assert.ok(seenUrls[0].lastIndexOf('https://api.openalex.org/works?', 0) === 0);
  assert.equal(seenInits[0].cache, 'no-store');
  assert.equal(seenInits[0].credentials, 'omit');
  assert.equal(seenInits[0].referrerPolicy, 'no-referrer');
  assert.equal(seenInits[0].redirect, 'error');
  assert.equal(seenInits[0].headers.Accept, 'application/json');
  assert.equal(draw.total, 3);
  assert.equal(draw.dropped, 0);
  assert.equal(draw.omitted, 0);
  assert.deepEqual(draw.shown.map((w) => w.numericId), [1003, 1002, 1001], 'the draw is newest-first');
  assert.equal(draw.sourceUrl, 'https://openalex.org');
});

test('fetchesFreshResearch: caps the rendered window honestly', async () => {
  const big = [];
  for (let i = 0; i < 20; i += 1) {
    big.push(work(6000 + i, '2026-12-' + String(1 + (i % 9)).padStart(2, '0')));
  }
  const draw = await logic.fetchesFreshResearch(() => Promise.resolve(makeTextResponse(JSON.stringify({ results: big }))));
  assert.equal(draw.total, 20);
  assert.equal(draw.shown.length, logic.maxRendered);
  assert.equal(draw.omitted, 20 - logic.maxRendered);
});

test('fetchesFreshResearch: renders an empty result set honestly', async () => {
  const draw = await logic.fetchesFreshResearch(() => Promise.resolve(makeTextResponse('{"results":[]}')));
  assert.equal(draw.total, 0);
  assert.equal(draw.shown.length, 0);
});

test('fetchesFreshResearch: maps real failure classes to honest friendly messages', async () => {
  const fail = (promise) => promise.then(() => null, (error) => error);
  const serverError = await fail(logic.fetchesFreshResearch(
    () => Promise.resolve({ ok: false, status: 503, body: null })));
  assert.match(serverError.message, /server problem/);
  assert.equal(serverError.originalMessage, 'HTTP 503', 'the raw status is preserved for tests');
  const notFound = await fail(logic.fetchesFreshResearch(
    () => Promise.resolve({ ok: false, status: 404, body: null })));
  assert.match(notFound.message, /rejected the request/);
  const malformed = await fail(logic.fetchesFreshResearch(
    () => Promise.resolve(makeTextResponse('not json'))));
  assert.match(malformed.message, /could not be read/);
  const foreign = await fail(logic.fetchesFreshResearch(
    () => Promise.resolve(makeTextResponse('[]'))));
  assert.match(foreign.message, /could not be read|malformed/i, 'a foreign shape is refused honestly');
  const allDirty = await fail(logic.fetchesFreshResearch(
    () => Promise.resolve(makeTextResponse(JSON.stringify({ results: [work(1, D1, { title: null })] })))));
  assert.match(allDirty.message, /could not be read|malformed/i, 'a result set with zero survivors is refused honestly');
  const noResponse = await fail(logic.fetchesFreshResearch(
    () => Promise.resolve(null)));
  assert.match(noResponse.message, /no response/);
  const noFetch = await fail(logic.fetchesFreshResearch(null));
  assert.match(noFetch.message, /unavailable in this environment/);
});

function makeTextResponse(text, status, ok) {
  const bytes = new TextEncoder().encode(text);
  return {
    ok: ok === undefined ? true : !!ok,
    status: status === undefined ? 200 : status,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: bytes });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}
