'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let westeros;
if (typeof require === 'function') {
  westeros = require('../westeros-logic.js');
}
if (!westeros) westeros = globalThis.DaymarkWesteros;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'westeros-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'westeros-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the westeros module pins the keyless HTTPS codex endpoint', () => {
  assert.equal(westeros.endpoint, 'https://anapioficeandfire.com');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in westeros-logic.js');
  assert.equal(westeros.characterPathPrefix, '/api/characters/');
  assert.equal(westeros.maxCharacterId, 2135);
});

test('the westeros module exports the documented pure surface', () => {
  for (const name of ['buildsCharacterUrl', 'parsesCharacter', 'classifiesError', 'fetchesCharacter']) {
    assert.equal(typeof westeros[name], 'function', name + ' must be a function');
  }
  assert.equal(westeros.maxPayloadBytes, 256 * 1024);
  assert.equal(westeros.defaultTimeoutMs, 10000);
});

test('the westeros modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the westeros modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the westeros modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the westeros modules');
  }
});

test('the westeros card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in westeros-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in westeros-logic.js');
});

test('the westeros request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in westeros-logic.js: the URL is pinned host + drawn integer id');
  assert.equal(westeros.buildsCharacterUrl(583), 'https://anapioficeandfire.com/api/characters/583',
    'the URL builder returns the pinned host plus the range-checked id');
  assert.throws(() => westeros.buildsCharacterUrl(99999),
    /pinned codex range/, 'ids outside the pinned range are refused before any URL exists');
});

test('the westeros caps stay honest and bounded', () => {
  assert.equal(westeros.maxPayloadBytes, 256 * 1024);
  assert.equal(westeros.defaultTimeoutMs, 10000);
  assert.equal(westeros.maxDrawAttempts, 4);
  assert.equal(westeros.maxListItems, 8);
  assert.equal(westeros.maxShownListItems, 3);
});

test('the westeros request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('every rendered link is pinned to the codex host', () => {
  assert.ok(logicSource.indexOf('https://anapioficeandfire.com/api/characters/') !== -1,
    'source links pin the anapioficeandfire.com host');
  assert.throws(() => {
    westeros.parsesCharacter({
      url: '//anapioficeandfire.com/api/characters/583',
      name: 'Jon Snow'
    }, 583);
  }, /malformed/, 'a protocol-relative record URL is refused outright');
  assert.throws(() => {
    westeros.parsesCharacter({
      url: 'https://anapioficeandfire.com/api/characters/583',
      name: 'Jon Snow'
    }, 584);
  }, /malformed/, 'a record URL for a different id is refused outright');
});

test('the westeros test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/westeros-logic.test.js',
    'tests/westeros-ui.test.js',
    'tests/westeros-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both westeros modules after the Magic card', () => {
  const logicTag = '<script src="westeros-logic.js" defer></script>';
  const uiTag = '<script src="westeros-ui.js" defer></script>';
  const magicUiTag = '<script src="magic-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const magicUiAt = indexSource.indexOf(magicUiTag);
  assert.ok(magicUiAt !== -1, 'magic-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'westeros-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'westeros-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate westeros-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate westeros-ui tag');
  assert.ok(logicAt > magicUiAt, 'westeros tags come after the Magic card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'westeros-ui tag follows westeros-logic directly');
});
