'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let magic;
if (typeof require === 'function') {
  magic = require('../magic-logic.js');
}
if (!magic) magic = globalThis.DaymarkMagic;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'magic-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'magic-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the magic module pins the keyless HTTPS Scryfall endpoint', () => {
  assert.equal(magic.endpoint, 'https://api.scryfall.com');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in magic-logic.js');
  assert.equal(magic.randomCardPath, '/cards/random');
  assert.equal(magic.sourcePageUrl, 'https://scryfall.com/random');
});

test('the magic module exports the documented pure surface', () => {
  for (const name of ['buildsCardUrl', 'parsesCard', 'classifiesError', 'fetchesCard']) {
    assert.equal(typeof magic[name], 'function', name + ' must be a function');
  }
  assert.equal(magic.maxPayloadBytes, 256 * 1024);
  assert.equal(magic.defaultTimeoutMs, 10000);
});

test('the magic modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the magic modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the magic modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the magic modules');
  }
});

test('the magic card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in magic-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in magic-logic.js');
});

test('the magic request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in magic-logic.js: the URL is a pinned constant');
  assert.equal(magic.buildsCardUrl(), 'https://api.scryfall.com/cards/random',
    'the URL builder takes no arguments and returns the pinned URL');
});

test('the magic caps stay honest and bounded', () => {
  assert.equal(magic.maxPayloadBytes, 256 * 1024);
  assert.equal(magic.defaultTimeoutMs, 10000);
  assert.equal(magic.maxOracleChars, 1200);
  assert.equal(magic.maxShownOracleChars, 400);
});

test('the magic request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('every rendered link and image is pinned to Scryfall-owned hosts', () => {
  assert.ok(logicSource.indexOf('https://scryfall.com/card/') !== -1, 'card page links pin the scryfall.com host');
  assert.ok(logicSource.indexOf('https://cards.scryfall.io/') !== -1, 'card images pin the cards.scryfall.io host');
  assert.throws(() => {
    magic.parsesCard({
      object: 'card',
      id: 'b82a13bf-da32-4c12-a9dd-271d8ca45c21',
      name: 'Elder Brain',
      scryfall_uri: '//scryfall.com/card/clb/125/elder-brain'
    });
  }, /malformed/, 'a protocol-relative card page URI is refused outright');
});

test('the magic test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/magic-logic.test.js',
    'tests/magic-ui.test.js',
    'tests/magic-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both magic modules after the NHL card', () => {
  const logicTag = '<script src="magic-logic.js" defer></script>';
  const uiTag = '<script src="magic-ui.js" defer></script>';
  const nhlUiTag = '<script src="nhl-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const nhlUiAt = indexSource.indexOf(nhlUiTag);
  assert.ok(nhlUiAt !== -1, 'nhl-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'magic-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'magic-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate magic-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate magic-ui tag');
  assert.ok(logicAt > nhlUiAt, 'magic tags come after the NHL card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'magic-ui tag follows magic-logic directly');
});
