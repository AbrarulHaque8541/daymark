'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let uni;
if (typeof require === 'function') {
  uni = require('../uni-logic.js');
}
if (!uni) uni = globalThis.DaymarkUni;

let ui;
if (typeof require === 'function') {
  ui = require('../uni-ui.js');
}
if (!ui) ui = globalThis.DaymarkUniUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'uni-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'uni-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the uni module pins the keyless HTTPS universities endpoint', () => {
  assert.equal(uni.endpoint, 'https://universities.hipolabs.com/search?country=');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in uni-logic.js');
  assert.equal(uni.sourcePageUrl, 'https://github.com/Hipo/universities');
});

test('the uni module exports the documented pure surface', () => {
  for (const name of ['parsesList', 'picksCountry', 'picksWindow', 'classifiesError', 'fetchesUniversities']) {
    assert.equal(typeof uni[name], 'function', name + ' must be a function');
  }
  assert.equal(uni.maxPayloadBytes, 256 * 1024);
  assert.equal(uni.defaultTimeoutMs, 10000);
});

test('the uni modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the uni modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the uni modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the uni modules');
  }
});

test('the uni card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in uni-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in uni-logic.js');
});

test('the uni request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in uni-logic.js: the request URL is a pinned constant + whitelisted country');
  assert.ok(Array.isArray(uni.countries) && uni.countries.length >= 8,
    'the country draw comes from a pinned whitelist');
});

test('the uni caps stay honest and bounded', () => {
  assert.equal(uni.maxListEntries, 1000);
  assert.equal(uni.maxNameChars, 120);
  assert.equal(uni.maxDomainChars, 100);
  assert.equal(uni.maxDomains, 5);
  assert.equal(uni.maxRendered, 6);
  assert.equal(uni.maxPayloadBytes, 256 * 1024);
  assert.equal(uni.defaultTimeoutMs, 10000);
});

test('the uni card is registered in the app markup and REQUIRED list', () => {
  assert.ok(indexSource.indexOf('<script src="uni-logic.js" defer></script>') !== -1,
    'uni-logic.js is loaded from index.html');
  assert.ok(indexSource.indexOf('<script src="uni-ui.js" defer></script>') !== -1,
    'uni-ui.js is loaded from index.html');
  const dndPosition = indexSource.indexOf('<script src="dnd-ui.js" defer></script>');
  const uniPosition = indexSource.indexOf('<script src="uni-logic.js" defer></script>');
  assert.ok(dndPosition !== -1 && uniPosition > dndPosition,
    'the uni tags follow the dnd tags');
  const requiredLines = requiredList.split('\n').map((line) => line.trim()).filter(Boolean);
  assert.ok(requiredLines.indexOf('tests/uni-logic.test.js') !== -1, 'uni-logic.test.js is registered');
  assert.ok(requiredLines.indexOf('tests/uni-ui.test.js') !== -1, 'uni-ui.test.js is registered');
  assert.ok(requiredLines.indexOf('tests/uni-contract.test.js') !== -1, 'uni-contract.test.js is registered');
});

test('the uni parser is fail-closed on the required core', () => {
  const good = {
    name: 'Abo Akademi University', country: 'Finland', alpha_two_code: 'FI',
    domains: ['abo.fi'], web_pages: ['https://www.abo.fi/']
  };
  assert.equal(uni.parsesList([good], 'Finland').length, 1);
  assert.throws(() => uni.parsesList([Object.assign({}, good, { name: '' })], 'Finland'), /malformed/i);
  assert.throws(() => uni.parsesList([Object.assign({}, good, { country: 'Sweden' })], 'Finland'), /malformed/i);
  assert.throws(() => uni.parsesList([Object.assign({}, good, { alpha_two_code: 'SE' })], 'Finland'), /malformed/i);
  assert.throws(() => uni.parsesList([Object.assign({}, good, { domains: 'abo.fi' })], 'Finland'), /malformed/i);
  assert.throws(() => uni.parsesList([Object.assign({}, good, { domains: ['http://evil.example'] })], 'Finland'), /malformed/i);
});

test('the uni draw stays inside the pinned whitelist under any rng', () => {
  for (const seed of [0, 0.13, 0.5, 0.77, 0.999]) {
    const country = uni.picksCountry(() => seed);
    assert.ok(uni.countries.some((c) => c.name === country.name && c.code === country.code));
  }
});

test('the uni card mounts after the spell codex card and is text-only', () => {
  assert.ok(uiSource.indexOf("'dnd-card'") !== -1, 'the uni card anchors after the dnd card');
  assert.equal(ui.CARD_ID, 'uni-card');
  assert.ok(uiSource.indexOf("createElement('img')") === -1, 'a text-only card creates no img element');
  assert.ok(uiSource.indexOf("createElement('iframe')") === -1, 'no iframes in the uni card');
});

test('the uni card requests carry safe settings', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store caching');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omitted');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no referrer');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirects refused');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'Accept: application/json');
  assert.ok(logicSource.indexOf('maxBytes: api.maxPayloadBytes') !== -1, 'bounded read enforced');
});
