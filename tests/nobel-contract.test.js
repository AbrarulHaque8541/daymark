'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let nobel;
if (typeof require === 'function') {
  nobel = require('../nobel-logic.js');
}
if (!nobel) nobel = globalThis.DaymarkNobel;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'nobel-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'nobel-ui.js'), 'utf8');

test('the Nobel module pins the keyless HTTPS Nobel Prize endpoint', () => {
  assert.equal(nobel.endpoint, 'https://api.nobelprize.org/2.1/nobelPrizes');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in nobel-logic.js');
  assert.ok(nobel.docUrl.indexOf('https://www.nobelprize.org/') === 0, 'the profile link must stay on the Nobel host');
});

test('the Nobel module exports the documented pure surface', () => {
  for (const name of ['buildsYearUrl', 'drawsYear', 'parsesPrizes', 'choosesSpotlight', 'classifiesError', 'fetchesSpotlight']) {
    assert.equal(typeof nobel[name], 'function', name + ' must be a function');
  }
  assert.equal(nobel.maxPayloadBytes, 256 * 1024);
  assert.equal(nobel.defaultTimeoutMs, 10000);
});

test('the Nobel modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the Nobel modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the Nobel modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the Nobel modules');
  }
});

test('the card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in nobel-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in nobel-logic.js');
});

test('the caps stay honest and bounded', () => {
  assert.equal(nobel.minYear, 1901);
  assert.equal(nobel.maxYear, 2025);
  assert.equal(nobel.maxPrizes, 20);
  assert.equal(nobel.maxLaureates, 4);
  assert.equal(nobel.maxNameChars, 120);
  assert.equal(nobel.maxNameDisplay, 80);
  assert.equal(nobel.maxCategoryChars, 80);
  assert.equal(nobel.maxMotivationChars, 600);
  assert.equal(nobel.maxMotivationDisplay, 300);
  assert.equal(nobel.maxAttempts, 4);
});

test('the request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the URL builder never lets free text reach the Nobel endpoint', () => {
  const url = nobel.buildsYearUrl(1921);
  assert.ok(url.indexOf('?nobelPrizeYear=1921') !== -1, 'the year parameter is pinned');
  assert.equal(url.split('&').length - 1, 1, 'exactly the format parameter beside the year');
  assert.throws(() => nobel.buildsYearUrl('drop table; --'), /range/, 'non-numeric years never build URLs');
});

test('the rendered profile link stays on the pinned Nobel host', () => {
  const parsed = nobel.parsesPrizes({
    nobelPrizes: [
      {
        awardYear: '1921',
        category: { en: 'Physics' },
        laureates: [
          { id: '18', knownName: { en: 'Albert Einstein' }, fullName: { en: 'Albert Einstein' }, motivation: { en: 'for his services to Theoretical Physics' } }
        ]
      }
    ]
  }, 1921);
  const spotlight = nobel.choosesSpotlight(parsed, () => 0);
  assert.equal(spotlight.profileUrl, 'https://www.nobelprize.org/', 'the only rendered link is the pinned Nobel host');
});

test('the tests and wiring are registered in the repo', () => {
  const required = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  for (const name of ['tests/nobel-logic.test.js', 'tests/nobel-ui.test.js', 'tests/nobel-contract.test.js']) {
    assert.ok(required.split('\n').indexOf(name) !== -1, name + ' must be registered in REQUIRED_NODE_TEST_FILES.txt');
  }
  const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(indexSource.split('nobel-logic.js').length - 1, 1, 'exactly one nobel-logic.js script tag');
  assert.equal(indexSource.split('nobel-ui.js').length - 1, 1, 'exactly one nobel-ui.js script tag');
});
