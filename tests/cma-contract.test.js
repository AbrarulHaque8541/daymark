'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let cma;
if (typeof require === 'function') {
  cma = require('../cma-logic.js');
}
if (!cma) cma = globalThis.DaymarkCma;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'cma-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'cma-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the cma module pins the keyless HTTPS Cleveland Museum of Art endpoint', () => {
  assert.equal(cma.endpoint, 'https://openaccess-api.clevelandart.org/api/artworks/');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in cma-logic.js');
});

test('the cma module exports the documented pure surface', () => {
  for (const name of [
    'normalizesQuery',
    'formatsCount',
    'buildsSearchUrl',
    'parsesCma',
    'classifiesError',
    'fetchesArtworks'
  ]) {
    assert.equal(typeof cma[name], 'function', name + ' must be a function');
  }
  assert.equal(cma.maxPayloadBytes, 256 * 1024);
  assert.equal(cma.defaultTimeoutMs, 10000);
});

test('the cma modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the cma modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the cma modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the cma modules');
  }
});

test('the cma card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in cma-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in cma-logic.js');
});

test('the cma caps stay honest and bounded', () => {
  assert.equal(cma.maxQueryRawChars, 80);
  assert.equal(cma.maxQueryChars, 60);
  assert.equal(cma.maxResults, 24);
  assert.equal(cma.maxShown, 5);
  assert.equal(cma.maxPayloadBytes, 256 * 1024);
  assert.equal(cma.defaultTimeoutMs, 10000);
  assert.equal(cma.maxTitleRawChars, 300);
  assert.equal(cma.maxTitleChars, 120);
  assert.equal(cma.maxCreatorRawChars, 200);
  assert.equal(cma.maxCreatorChars, 80);
  assert.equal(cma.maxTombstoneRawChars, 700);
  assert.equal(cma.maxTombstoneChars, 240);
  assert.equal(cma.maxImageLinkChars, 300);
});

test('the cma request is privacy-safe by construction', () => {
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
    assert.equal(cma.normalizesQuery('bad' + bad + 'input'), null,
      'the ' + bad + ' character must be refused before any fetch');
  }
});

test('artwork text is cleaned and bounded before rendering', () => {
  assert.ok(logicSource.indexOf('hasBadControlChars') !== -1,
    'control characters must be refused');
  assert.ok(logicSource.indexOf('api.imageHostPrefix') !== -1,
    'web images must be pinned to the CMA open-access CDN');
  assert.ok(logicSource.indexOf(cma.requiredLicense) !== -1,
    'only CC0-licensed artworks may ever render');
});

test('the cma test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/cma-logic.test.js',
    'tests/cma-ui.test.js',
    'tests/cma-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both cma modules after the free classics card', () => {
  const logicTag = '<script src="cma-logic.js" defer></script>';
  const uiTag = '<script src="cma-ui.js" defer></script>';
  const gutenbergUiTag = '<script src="gutenberg-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const gutenbergAt = indexSource.indexOf(gutenbergUiTag);
  assert.ok(gutenbergAt !== -1, 'gutenberg-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'cma-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'cma-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate cma-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate cma-ui tag');
  assert.ok(logicAt > gutenbergAt, 'cma tags come after the free classics card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'cma-ui tag follows cma-logic directly');
});
