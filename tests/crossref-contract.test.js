'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let crossref;
if (typeof require === 'function') {
  crossref = require('../crossref-logic.js');
}
if (!crossref) crossref = globalThis.DaymarkCrossref;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'crossref-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'crossref-ui.js'), 'utf8');

test('the Crossref module pins the keyless HTTPS Crossref endpoint', () => {
  assert.equal(crossref.endpoint, 'https://api.crossref.org/works');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in crossref-logic.js');
  assert.ok(crossref.docUrl.indexOf('https://www.crossref.org/') === 0, 'the doc link must stay on the Crossref host');
});

test('the Crossref module exports the documented pure surface', () => {
  for (const name of ['buildsQueryUrl', 'drawsTopicIndex', 'drawsPageSlot', 'parsesWorks', 'choosesSpotlight', 'classifiesError', 'fetchesSpotlight']) {
    assert.equal(typeof crossref[name], 'function', name + ' must be a function');
  }
  assert.equal(crossref.maxPayloadBytes, 256 * 1024);
  assert.equal(crossref.defaultTimeoutMs, 10000);
});

test('the Crossref modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the Crossref modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the Crossref modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the Crossref modules');
  }
});

test('the card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in crossref-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in crossref-logic.js');
});

test('the caps stay honest and bounded', () => {
  assert.equal(crossref.rows, 20);
  assert.equal(crossref.maxPageSlot, 19);
  assert.equal(crossref.maxItems, 20);
  assert.equal(crossref.minYear, 1400);
  assert.equal(crossref.maxYear, 2100);
  assert.equal(crossref.maxDoiChars, 100);
  assert.equal(crossref.maxTitleChars, 500);
  assert.equal(crossref.maxTitleDisplay, 200);
  assert.equal(crossref.maxJournalChars, 200);
  assert.equal(crossref.maxJournalDisplay, 120);
  assert.equal(crossref.maxAuthorsShown, 3);
});

test('the request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the URL builder never lets free text reach the Crossref endpoint', () => {
  const url = crossref.buildsQueryUrl(0, 2);
  assert.ok(url.indexOf('https://api.crossref.org/works?') === 0, 'the endpoint is pinned');
  assert.equal(url.split('?').length - 1, 1, 'exactly one query string');
  assert.throws(() => crossref.buildsQueryUrl('"; DROP TABLE works; --', 0), /curated/, 'free text never builds URLs');
  assert.throws(() => crossref.buildsQueryUrl(0, -1), /range/, 'negative page slots never build URLs');
});

test('the rendered paper link stays on the pinned DOI resolver', () => {
  const parsed = crossref.parsesWorks({
    status: 'ok',
    message: { items: [{
      DOI: '10.5555/contract-pin',
      title: ['Pinned link check'],
      issued: { 'date-parts': [[2024, 1, 1]] },
      URL: 'https://doi.org/10.5555/contract-pin'
    }] }
  });
  const spotlight = crossref.choosesSpotlight(parsed, () => 0, 0);
  assert.equal(spotlight.url, 'https://doi.org/10.5555/contract-pin', 'the only rendered link is the DOI resolver on doi.org');
});

test('the tests and wiring are registered in the repo', () => {
  const required = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  for (const name of ['tests/crossref-logic.test.js', 'tests/crossref-ui.test.js', 'tests/crossref-contract.test.js']) {
    assert.ok(required.split('\n').indexOf(name) !== -1, name + ' must be registered in REQUIRED_NODE_TEST_FILES.txt');
  }
  const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(indexSource.split('crossref-logic.js').length - 1, 1, 'exactly one crossref-logic.js script tag');
  assert.equal(indexSource.split('crossref-ui.js').length - 1, 1, 'exactly one crossref-ui.js script tag');
});
