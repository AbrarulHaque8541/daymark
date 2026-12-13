'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let crossref;
if (typeof require === 'function') {
  crossref = require('../crossref-logic.js');
}
if (!crossref) crossref = globalThis.DaymarkCrossref;

function sampleWork(overrides) {
  const base = {
    DOI: '10.1038/s41586-020-2649-2',
    title: ['A deep learning approach to antibiotic discovery'],
    author: [
      { given: 'Jonathan M.', family: 'Stokes' },
      { given: 'Chaitra', family: 'Yang' },
      { given: 'Kyle', family: 'Lynn' }
    ],
    issued: { 'date-parts': [[2020, 2, 20]] },
    'container-title': ['Nature'],
    URL: 'https://doi.org/10.1038/s41586-020-2649-2'
  };
  if (!overrides) return base;
  return Object.assign({}, base, overrides);
}

function samplePayload(items) {
  return { status: 'ok', message: { items: items } };
}

test('the module pins the keyless HTTPS Crossref endpoint', () => {
  assert.equal(crossref.endpoint, 'https://api.crossref.org/works');
  assert.ok(crossref.docUrl.indexOf('https://www.crossref.org/') === 0, 'the doc link must stay on the Crossref host');
});

test('the module exports the documented pure surface', () => {
  for (const name of ['buildsQueryUrl', 'drawsTopicIndex', 'drawsPageSlot', 'parsesWorks', 'choosesSpotlight', 'classifiesError', 'fetchesSpotlight']) {
    assert.equal(typeof crossref[name], 'function', name + ' must be a function');
  }
  assert.equal(crossref.maxPayloadBytes, 256 * 1024);
  assert.equal(crossref.defaultTimeoutMs, 10000);
});

test('the curated topic table is family-safe and bounded', () => {
  assert.ok(Array.isArray(crossref.topics) && crossref.topics.length >= 4 && crossref.topics.length <= 12);
  for (const topic of crossref.topics) {
    assert.equal(typeof topic.label, 'string');
    assert.equal(typeof topic.query, 'string');
    assert.ok(topic.query.length >= 3 && topic.query.length <= 40);
  }
});

test('the URL builder pins every parameter and never lets free text reach the endpoint', () => {
  const url = crossref.buildsQueryUrl(0, 3);
  assert.ok(url.indexOf('https://api.crossref.org/works?query=astronomy') === 0, 'the topic query is pinned');
  assert.ok(url.indexOf('&filter=type%3Ajournal-article') !== -1, 'the journal-article filter is pinned');
  assert.ok(url.indexOf('&rows=20&offset=60') !== -1, 'the page slot maps to a pinned offset');
  assert.ok(url.indexOf('&select=DOI%2Ctitle%2Cauthor%2Cissued%2Ccontainer-title%2CURL') !== -1, 'the select list is pinned');
  assert.throws(() => crossref.buildsQueryUrl('drop table; --', 0), /curated/, 'free text never builds URLs');
  assert.throws(() => crossref.buildsQueryUrl(0, 999), /range/, 'out-of-range page slots never build URLs');
  assert.throws(() => crossref.buildsQueryUrl(-1, 0), /curated/, 'negative topics never build URLs');
});

test('the rng draws are validated and bounded', () => {
  assert.equal(crossref.drawsTopicIndex(() => 0.999), crossref.topics.length - 1);
  assert.equal(crossref.drawsPageSlot(() => 0), 0);
  assert.equal(crossref.drawsPageSlot(() => 0.999), 19);
  const fallbackA = crossref.drawsTopicIndex();
  const fallbackB = crossref.drawsPageSlot();
  assert.ok(Number.isInteger(fallbackA) && fallbackA >= 0 && fallbackA < crossref.topics.length, 'a non-function rng falls back to Math.random');
  assert.ok(Number.isInteger(fallbackB) && fallbackB >= 0 && fallbackB <= 19, 'a non-function rng falls back to Math.random');
  assert.throws(() => crossref.drawsTopicIndex(() => 1), /malformed/, 'a roll of 1 throws instead of degrading');
  assert.throws(() => crossref.drawsPageSlot(() => 1.2), /malformed/, 'an out-of-range roll throws');
});

test('a healthy work row parses fully', () => {
  const parsed = crossref.parsesWorks(samplePayload([sampleWork()]));
  assert.equal(parsed.items.length, 1);
  const work = parsed.items[0];
  assert.equal(work.doi, '10.1038/s41586-020-2649-2');
  assert.equal(work.title, 'A deep learning approach to antibiotic discovery');
  assert.equal(work.year, 2020);
  assert.equal(work.journal, 'Nature');
  assert.deepEqual(work.authors, ['Jonathan M. Stokes', 'Chaitra Yang', 'Kyle Lynn']);
});

test('dirty works are rejected fail-closed', () => {
  const bad = [
    sampleWork({ DOI: 'not-a-doi' }),
    sampleWork({ DOI: '10.1038/has space' }),
    sampleWork({ DOI: '10.1038/s41586-020-2649-2', URL: 'https://evil.example/10.1038/s41586-020-2649-2' }),
    sampleWork({ title: [] }),
    sampleWork({ title: ['   '] }),
    sampleWork({ issued: { 'date-parts': [[1399, 1, 1]] } }),
    sampleWork({ issued: { 'date-parts': [[3000, 1, 1]] } }),
    sampleWork({ issued: { 'date-parts': [['recently']] } })
  ];
  for (const work of bad) {
    assert.throws(() => crossref.parsesWorks(samplePayload([work])), /malformed/, JSON.stringify(work.DOI || work.title));
  }
});

test('a dirty optional container-title is dropped, not fatal', () => {
  const parsed = crossref.parsesWorks(samplePayload([sampleWork({ 'container-title': [42] })]));
  assert.equal(parsed.items[0].journal, null);
});

test('a dirty author entry is dropped, not fatal, and an all-dirty list degrades honestly', () => {
  const mixed = crossref.parsesWorks(samplePayload([sampleWork({
    author: [{ given: 'Ada', family: 'Lovelace' }, { family: '   ' }, 42]
  })]));
  assert.deepEqual(mixed.items[0].authors, ['Ada Lovelace']);
  const none = crossref.parsesWorks(samplePayload([sampleWork({ author: [{ given: '' }] })]));
  assert.deepEqual(none.items[0].authors, []);
});

test('an over-large or non-ok envelope is rejected', () => {
  assert.throws(() => crossref.parsesWorks({ status: 'error' }), /malformed/);
  assert.throws(() => crossref.parsesWorks(null), /malformed/);
  assert.throws(() => crossref.parsesWorks(samplePayload(new Array(21).fill(sampleWork()))), /malformed/);
  assert.throws(() => crossref.parsesWorks({ status: 'ok', message: { items: sampleWork() } }), /malformed/);
});

test('an empty items array is an honest empty result, not an error', () => {
  const parsed = crossref.parsesWorks(samplePayload([]));
  assert.deepEqual(parsed.items, []);
});

test('choosesSpotlight draws a bounded spotlight with honest caps', () => {
  const works = [];
  for (let i = 0; i < 5; i += 1) {
    const authors = [];
    for (let j = 0; j < 6; j += 1) authors.push({ given: 'Author ' + String(j), family: 'Number ' + String(i) + String(j) });
    works.push(sampleWork({ DOI: '10.1000/spot-' + String(i), URL: 'https://doi.org/10.1000/spot-' + String(i), title: ['Paper number ' + String(i)], author: authors }));
  }
  const parsed = crossref.parsesWorks(samplePayload(works));
  const spotlight = crossref.choosesSpotlight(parsed, () => 0.4, 2);
  assert.equal(spotlight.topic, 'Machine learning');
  assert.equal(spotlight.shownAuthors.length, 3);
  assert.equal(spotlight.omittedAuthors, 3);
  assert.equal(spotlight.url, 'https://doi.org/' + spotlight.doi);
  assert.ok(spotlight.url.indexOf('https://doi.org/') === 0, 'the only rendered link is the DOI resolver');
  assert.throws(() => crossref.choosesSpotlight(parsed, () => 0.4, 99), /curated/, 'an out-of-range topic throws');
  assert.equal(crossref.choosesSpotlight({ items: [] }, () => 0.4, 0), null, 'an empty page yields null');
});

test('title and journal truncation is honest', () => {
  const longTitle = 'A'.repeat(450);
  const parsed = crossref.parsesWorks(samplePayload([sampleWork({
    title: [longTitle],
    'container-title': ['B'.repeat(180)]
  })]));
  const spotlight = crossref.choosesSpotlight(parsed, () => 0, 0);
  assert.equal(spotlight.titleDisplay.truncated, true);
  assert.equal(spotlight.titleDisplay.text.length, crossref.maxTitleDisplay);
  assert.equal(spotlight.journalDisplay.truncated, true);
  assert.equal(spotlight.journalDisplay.text.length, crossref.maxJournalDisplay);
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

test('fetchesSpotlight performs one pinned bounded request and honors a happy path', async () => {
  const stub = stubFetch(samplePayload([sampleWork()]));
  const rolls = [0, 0.5, 0];
  let at = 0;
  const rng = () => rolls[(at += 1) - 1];
  const spotlight = await crossref.fetchesSpotlight(stub.impl, rng);
  assert.equal(stub.calls.length, 1);
  assert.ok(stub.calls[0].url.indexOf('https://api.crossref.org/works?') === 0);
  assert.equal(stub.calls[0].init.cache, 'no-store');
  assert.equal(spotlight.topic, crossref.topics[0].label);
  assert.equal(spotlight.doi, '10.1038/s41586-020-2649-2');
});

test('fetchesSpotlight reports unavailable fetch and network failures honestly', async () => {
  await assert.rejects(() => crossref.fetchesSpotlight(null), /unavailable/);
  const stub = stubFetch(null, { fail: new Error('HTTP 429') });
  await assert.rejects(() => crossref.fetchesSpotlight(stub.impl), /HTTP 429/);
  await assert.rejects(() => crossref.fetchesSpotlight(stubFetch(samplePayload([])).impl), /No matching Crossref records/);
});
