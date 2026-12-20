'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let fruit;
if (typeof require === 'function') {
  fruit = require('../fruit-logic.js');
}
if (!fruit) fruit = globalThis.DaymarkFruit;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'fruit-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'fruit-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the fruit module pins the keyless HTTPS fruityvice endpoint', () => {
  assert.equal(fruit.endpoint, 'https://www.fruityvice.com');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in fruit-logic.js');
  assert.equal(fruit.fruitPathPrefix, '/api/fruit/');
});

test('the fruit module exports the documented pure surface', () => {
  for (const name of ['buildsFruitUrl', 'parsesFruit', 'classifiesError', 'fetchesFruit']) {
    assert.equal(typeof fruit[name], 'function', name + ' must be a function');
  }
  assert.equal(fruit.maxPayloadBytes, 256 * 1024);
  assert.equal(fruit.defaultTimeoutMs, 10000);
});

test('the fruit modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the fruit modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the fruit modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the fruit modules');
  }
});

test('the fruit card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in fruit-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in fruit-logic.js');
});

test('the fruit request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in fruit-logic.js: the URL is pinned host + whitelisted name');
  assert.equal(fruit.buildsFruitUrl('banana'), 'https://www.fruityvice.com/api/fruit/banana',
    'the URL builder returns the pinned host plus the whitelist-checked name');
  assert.throws(() => fruit.buildsFruitUrl('not-a-fruit'),
    /pinned whitelist/, 'names outside the pinned whitelist are refused before any URL exists');
});

test('the fruit caps stay honest and bounded', () => {
  assert.equal(fruit.maxPayloadBytes, 256 * 1024);
  assert.equal(fruit.defaultTimeoutMs, 10000);
  assert.equal(fruit.maxDrawAttempts, 4);
  assert.equal(fruit.maxNutrition, 2000);
  assert.ok(Array.isArray(fruit.fruits) && fruit.fruits.length >= 20 && fruit.fruits.length <= 40,
    'the pinned whitelist stays a bounded, curated list');
});

test('the fruit request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('every rendered link is pinned to the fruityvice host', () => {
  assert.ok(logicSource.indexOf('https://www.fruityvice.com/api/fruit/') !== -1,
    'source links pin the fruityvice.com host');
  assert.throws(() => {
    fruit.parsesFruit({
      name: 'Plantain',
      id: 2
    }, 'banana');
  }, /malformed/, 'a mismatched fruit name is refused outright');
  assert.throws(() => {
    fruit.parsesFruit({
      name: 'Banana',
      id: 2.5
    }, 'banana');
  }, /malformed/, 'a non-integer id is refused outright');
});

test('the fruit test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/fruit-logic.test.js',
    'tests/fruit-ui.test.js',
    'tests/fruit-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both fruit modules after the Westeros card', () => {
  const logicTag = '<script src="fruit-logic.js" defer></script>';
  const uiTag = '<script src="fruit-ui.js" defer></script>';
  const westerosUiTag = '<script src="westeros-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const westerosUiAt = indexSource.indexOf(westerosUiTag);
  assert.ok(westerosUiAt !== -1, 'westeros-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'fruit-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'fruit-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate fruit-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate fruit-ui tag');
  assert.ok(logicAt > westerosUiAt, 'fruit tags come after the Westeros card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'fruit-ui tag follows fruit-logic directly');
});
