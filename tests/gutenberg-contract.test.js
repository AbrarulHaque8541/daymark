'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let gutenberg;
if (typeof require === 'function') {
  gutenberg = require('../gutenberg-logic.js');
}
if (!gutenberg) gutenberg = globalThis.DaymarkGutenberg;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'gutenberg-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'gutenberg-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the gutenberg module pins the keyless HTTPS Gutendex endpoint', () => {
  assert.equal(gutenberg.endpoint, 'https://gutendex.com/books/');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in gutenberg-logic.js');
});

test('the gutenberg module exports the documented pure surface', () => {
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

test('the gutenberg modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the gutenberg modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the gutenberg modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the gutenberg modules');
  }
});

test('the gutenberg card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in gutenberg-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in gutenberg-logic.js');
});

test('the gutenberg caps stay honest and bounded', () => {
  assert.equal(gutenberg.maxQueryRawChars, 80);
  assert.equal(gutenberg.maxQueryChars, 60);
  assert.equal(gutenberg.maxResults, 32);
  assert.equal(gutenberg.maxShown, 5);
  assert.equal(gutenberg.maxPayloadBytes, 256 * 1024);
  assert.equal(gutenberg.defaultTimeoutMs, 10000);
  assert.equal(gutenberg.maxTitleRawChars, 300);
  assert.equal(gutenberg.maxTitleChars, 120);
  assert.equal(gutenberg.maxAuthorRawChars, 200);
  assert.equal(gutenberg.maxAuthorChars, 80);
  assert.equal(gutenberg.maxSubjects, 8);
  assert.equal(gutenberg.maxAuthors, 10);
  assert.equal(gutenberg.maxLanguages, 4);
});

test('the gutenberg request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('only sanitized search words can reach the URL builder', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') !== -1,
    'search words must be URL-encoded before they reach the endpoint');
  assert.ok(logicSource.indexOf("raw.replace(/\\s+/g, ' ')") !== -1,
    'inner whitespace must be collapsed before matching');
  for (const bad of ['<', '>', '&', '"', '/', '\\', '%', '+']) {
    assert.equal(gutenberg.normalizesQuery('bad' + bad + 'input'), null,
      'the ' + bad + ' character must be refused before any fetch');
  }
});

test('book and author text is cleaned and bounded before rendering', () => {
  assert.ok(logicSource.indexOf('hasBadControlChars') !== -1,
    'control characters must be refused');
  assert.ok(logicSource.indexOf("api.pinnedHostPrefix") !== -1,
    'cover and text links must be pinned to the Project Gutenberg host');
});

test('the gutenberg test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/gutenberg-logic.test.js',
    'tests/gutenberg-ui.test.js',
    'tests/gutenberg-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both gutenberg modules after the World Bank card', () => {
  const logicTag = '<script src="gutenberg-logic.js" defer></script>';
  const uiTag = '<script src="gutenberg-ui.js" defer></script>';
  const worldbankUiTag = '<script src="worldbank-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const worldbankAt = indexSource.indexOf(worldbankUiTag);
  assert.ok(worldbankAt !== -1, 'worldbank-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'gutenberg-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'gutenberg-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate gutenberg-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate gutenberg-ui tag');
  assert.ok(logicAt > worldbankAt, 'gutenberg tags come after the World Bank card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'gutenberg-ui tag follows gutenberg-logic directly');
});
