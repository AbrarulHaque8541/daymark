'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let epic;
if (typeof require === 'function') {
  epic = require('../epic-logic.js');
}
if (!epic) epic = globalThis.DaymarkEpic;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'epic-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'epic-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the epic module pins the keyless HTTPS NASA EPIC endpoint', () => {
  assert.equal(epic.endpoint, 'https://epic.gsfc.nasa.gov/api/natural');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in epic-logic.js');
  assert.equal(epic.archivePrefix, 'https://epic.gsfc.nasa.gov/archive/natural/');
});

test('the epic module exports the documented pure surface', () => {
  for (const name of ['buildsArchiveUrl', 'parsesEpic', 'classifiesError', 'fetchesEpic']) {
    assert.equal(typeof epic[name], 'function', name + ' must be a function');
  }
  assert.equal(epic.maxPayloadBytes, 256 * 1024);
  assert.equal(epic.defaultTimeoutMs, 10000);
});

test('the epic modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the epic modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the epic modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the epic modules');
  }
});

test('the epic card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in epic-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in epic-logic.js');
});

test('the epic request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in epic-logic.js: the metadata URL is a pinned constant');
  assert.equal(epic.endpoint, 'https://epic.gsfc.nasa.gov/api/natural');
  assert.throws(() => epic.buildsArchiveUrl('not-an-identifier'),
    /pinned format/, 'identifiers outside the pinned format are refused before any URL exists');
});

test('the epic caps stay honest and bounded', () => {
  assert.equal(epic.maxPayloadBytes, 256 * 1024);
  assert.equal(epic.defaultTimeoutMs, 10000);
  assert.equal(epic.maxEntries, 24);
  assert.equal(epic.maxCaptionChars, 500);
  assert.equal(epic.maxImageLinkChars, 300);
  assert.equal(epic.identifierDigits, 14);
});

test('the epic request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the derived image url is pinned to the official NASA EPIC archive schema', () => {
  assert.equal(
    epic.buildsArchiveUrl('20261218002713'),
    'https://epic.gsfc.nasa.gov/archive/natural/2026/12/18/jpg/epic_1b_20261218002713.jpg');
  assert.ok(uiSource.indexOf("'loading', 'lazy'") !== -1, 'the image renders lazily');
  assert.ok(uiSource.indexOf("'referrerpolicy', 'no-referrer'") !== -1,
    'the image renders with no referrer');
  assert.ok(logicSource.indexOf('https://epic.gsfc.nasa.gov/') !== -1,
    'source links pin the epic.gsfc.nasa.gov host');
});

test('the epic test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/epic-logic.test.js',
    'tests/epic-ui.test.js',
    'tests/epic-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both epic modules after the Fruit card', () => {
  const logicTag = '<script src="epic-logic.js" defer></script>';
  const uiTag = '<script src="epic-ui.js" defer></script>';
  const fruitUiTag = '<script src="fruit-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const fruitUiAt = indexSource.indexOf(fruitUiTag);
  assert.ok(fruitUiAt !== -1, 'fruit-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'epic-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'epic-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate epic-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate epic-ui tag');
  assert.ok(logicAt > fruitUiAt, 'epic tags come after the Fruit card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'epic-ui tag follows epic-logic directly');
});
