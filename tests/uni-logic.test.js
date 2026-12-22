'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../uni-logic.js');
}
if (!logic) logic = globalThis.DaymarkUni;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'uni-logic.js'), 'utf8');

function entry(name, country, code, domains, extras) {
  const base = {
    name: name,
    country: country,
    alpha_two_code: code,
    domains: domains,
    web_pages: ['https://www.' + domains[0] + '/']
  };
  if (extras) {
    for (const key of Object.keys(extras)) base[key] = extras[key];
  }
  return base;
}

const FINLAND_ENVELOPE = [
  entry('Abo Akademi University', 'Finland', 'FI', ['abo.fi'], { 'state-province': null }),
  entry('Central Ostrobothnia University of Applied Sciences', 'Finland', 'FI', ['cou.fi'], { 'state-province': null }),
  entry('Diaconia University of Applied Sciences', 'Finland', 'FI', ['diak.fi'], { 'state-province': 'Uusimaa' })
];

test('the uni module pins the keyless HTTPS universities endpoint', () => {
  assert.equal(logic.endpoint, 'https://universities.hipolabs.com/search?country=');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in uni-logic.js');
  assert.equal(logic.sourcePageUrl, 'https://github.com/Hipo/universities');
});

test('the uni module exports the documented pure surface', () => {
  for (const name of ['parsesList', 'picksCountry', 'picksWindow', 'classifiesError', 'fetchesUniversities']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
});

test('the uni country whitelist is pinned, unique and honest', () => {
  assert.ok(Array.isArray(logic.countries) && logic.countries.length >= 8, 'at least 8 pinned countries');
  const seen = Object.create(null);
  for (const country of logic.countries) {
    assert.equal(typeof country.name, 'string');
    assert.equal(country.name.length, country.name.trim().length, 'no padded country names');
    assert.match(country.name, /^[A-Z][a-z]+$/, 'single-word countries only, no URL-escaping needed');
    assert.match(country.code, /^[A-Z]{2}$/);
    assert.strictEqual(seen[country.name], undefined, 'no duplicate country names');
    seen[country.name] = true;
  }
});

test('the uni modules never persist anything on the device', () => {
  for (const needle of ['localStorage', 'sessionStorage', 'indexedDB']) {
    assert.ok(logicSource.indexOf(needle) === -1, 'no ' + needle + ' in uni-logic.js');
  }
});

test('the uni card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in uni-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in uni-logic.js');
});

test('the uni request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in uni-logic.js: the request URL is a pinned constant + whitelisted country');
});

test('parsesList: accepts the real universities envelope shape', () => {
  const clean = logic.parsesList(FINLAND_ENVELOPE, 'Finland');
  assert.equal(clean.length, 3);
  assert.equal(clean[0].name, 'Abo Akademi University');
  assert.deepEqual(clean[0].domains, ['abo.fi']);
  assert.deepEqual(clean[0].webPages, ['https://www.abo.fi/']);
  assert.equal(clean[2].stateProvince, 'Uusimaa');
});

test('parsesList: drops dirty entries but keeps clean survivors', () => {
  const envelope = [
    FINLAND_ENVELOPE[0],
    entry('Wrong Country University', 'Sweden', 'SE', ['wrong.se']),
    entry('Wrong Code University', 'Finland', 'NO', ['wrongcode.fi']),
    entry('Dirty\nName University', 'Finland', 'FI', ['dirty.fi']),
    entry('No Domains University', 'Finland', 'FI', []),
    entry('Url Domain University', 'Finland', 'FI', ['http://not-a-host.fi']),
    FINLAND_ENVELOPE[2]
  ];
  const clean = logic.parsesList(envelope, 'Finland');
  assert.equal(clean.length, 2);
  assert.equal(clean[0].name, 'Abo Akademi University');
  assert.equal(clean[1].name, 'Diaconia University of Applied Sciences');
});

test('parsesList: rejects foreign shapes, empty lists and oversized lists', () => {
  assert.throws(() => logic.parsesList(null, 'Finland'), /malformed/);
  assert.throws(() => logic.parsesList({}, 'Finland'), /malformed/);
  assert.throws(() => logic.parsesList([], 'Finland'), /malformed/);
  assert.throws(() => logic.parsesList(new Array(1001).fill(FINLAND_ENVELOPE[0]), 'Finland'), /malformed/);
  assert.throws(() => logic.parsesList(FINLAND_ENVELOPE, 'Brazil'), /malformed/, 'unknown whitelist country refused');
});

test('parsesList: the country and alpha-two echoes are REQUIRED', () => {
  assert.throws(() => logic.parsesList([entry('X University', 'finland', 'FI', ['x.fi'])], 'Finland'), /malformed|could not be read|university/i,
    'the country echo must match exactly');
  const envelope = [entry('X University', 'Finland', 'fi', ['x.fi'])];
  assert.throws(() => logic.parsesList(envelope, 'Finland'), /malformed|could not be read|university/i,
    'lowercase alpha-two codes are refused');
});

test('parsesList: dirty optional fields degrade to null instead of rejecting', () => {
  const dirty = entry('Dirty Optional University', 'Finland', 'FI', ['dirty.fi'], {
    web_pages: ['http://www.dirty.fi/', 'ftp://x'],
    'state-province': 'Region\nwith a newline'
  });
  const clean = logic.parsesList([dirty], 'Finland');
  assert.equal(clean.length, 1);
  assert.equal(clean[0].webPages, null, 'non-HTTPS pages are not rendered, not fatal');
  assert.equal(clean[0].stateProvince, null);
  const sparse = entry('Sparse University', 'Finland', 'FI', ['sparse.fi']);
  sparse.web_pages = undefined;
  const cleanSparse = logic.parsesList([sparse], 'Finland');
  assert.equal(cleanSparse[0].webPages, null);
  assert.equal(cleanSparse[0].stateProvince, null);
});

test('picksCountry: the draw is deterministic under an injectable rng', () => {
  assert.equal(logic.picksCountry(() => 0).name, logic.countries[0].name);
  assert.equal(logic.picksCountry(() => 0.999).name, logic.countries[logic.countries.length - 1].name);
  assert.ok(logic.countries.indexOf(logic.picksCountry(() => 0.5)) !== -1);
});

test('picksWindow: caps the rendered slice and wraps around the list', () => {
  const clean = logic.parsesList(FINLAND_ENVELOPE, 'Finland');
  const head = logic.picksWindow(clean, () => 0);
  assert.equal(head.shown.length, 3);
  assert.equal(head.start, 0);
  const tail = logic.picksWindow(clean, () => 0.999);
  assert.equal(tail.shown.length, 3);
  assert.deepEqual(tail.shown.map((e) => e.name), [clean[2].name, clean[0].name, clean[1].name],
    'the window wraps around the list instead of going out of bounds');
  const big = [];
  for (let i = 0; i < 40; i += 1) big.push(entry('University ' + i, 'Finland', 'FI', ['u' + i + '.fi']));
  const capped = logic.picksWindow(logic.parsesList(big, 'Finland'), () => 0);
  assert.equal(capped.shown.length, logic.maxRendered);
  assert.equal(capped.total, 40);
  assert.throws(() => logic.picksWindow([], () => 0), /malformed/);
});

test('fetchesUniversities: hits only the pinned endpoint with the drawn country', async () => {
  const seenUrls = [];
  const fetchImpl = (url) => {
    seenUrls.push(url);
    return Promise.resolve(makeTextResponse(JSON.stringify(FINLAND_ENVELOPE)));
  };
  const draw = await logic.fetchesUniversities(fetchImpl, () => 0);
  assert.equal(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://universities.hipolabs.com/search?country=' + logic.countries[0].name);
  assert.equal(draw.country, logic.countries[0].name);
  assert.equal(draw.total, 3);
  assert.equal(draw.shown.length, 3);
  assert.equal(draw.sourceUrl, 'https://github.com/Hipo/universities');
});

test('fetchesUniversities: maps real failure classes to honest friendly messages', async () => {
  const serverError = await logic.fetchesUniversities(
    () => Promise.resolve({ ok: false, status: 503, body: null }), () => 0
  ).then(() => null, (error) => error);
  assert.match(serverError.message, /server problem/);
  assert.equal(serverError.originalMessage, 'HTTP 503', 'the raw status is preserved for tests');
  const notFound = await logic.fetchesUniversities(
    () => Promise.resolve({ ok: false, status: 404, body: null }), () => 0
  ).then(() => null, (error) => error);
  assert.match(notFound.message, /rejected the request/);
  const malformed = await logic.fetchesUniversities(
    () => Promise.resolve(makeTextResponse('not json')), () => 0
  ).then(() => null, (error) => error);
  assert.match(malformed.message, /could not be read/);
  const empty = await logic.fetchesUniversities(
    () => Promise.resolve(makeTextResponse('[]')), () => 0
  ).then(() => null, (error) => error);
  assert.match(empty.message, /could not be read|malformed|university/i, 'an empty list is refused honestly');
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
