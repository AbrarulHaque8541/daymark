'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let worldbank;
if (typeof require === 'function') {
  worldbank = require('../worldbank-logic.js');
}
if (!worldbank) worldbank = globalThis.DaymarkWorldBank;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'worldbank-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'worldbank-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the worldbank module pins the keyless HTTPS World Bank endpoint', () => {
  assert.equal(worldbank.endpoint, 'https://api.worldbank.org/v2');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in worldbank-logic.js');
});

test('the worldbank module exports the documented pure surface', () => {
  for (const name of [
    'normalizesCountryKey',
    'normalizesIndicatorKey',
    'formatsValue',
    'buildsIndicatorUrl',
    'parsesWorldBank',
    'classifiesError',
    'fetchesIndicator'
  ]) {
    assert.equal(typeof worldbank[name], 'function', name + ' must be a function');
  }
  assert.equal(worldbank.maxPayloadBytes, 256 * 1024);
  assert.equal(worldbank.defaultTimeoutMs, 10000);
});

test('the worldbank modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the worldbank modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the worldbank modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the worldbank modules');
  }
});

test('the worldbank card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in worldbank-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in worldbank-logic.js');
});

test('the worldbank caps stay honest and bounded', () => {
  assert.equal(worldbank.yearsRequested, 6);
  assert.equal(worldbank.perPageParam, 6);
  assert.equal(worldbank.maxRows, 6);
  assert.equal(worldbank.maxHistoryShown, 5);
  assert.equal(worldbank.maxPayloadBytes, 256 * 1024);
  assert.equal(worldbank.defaultTimeoutMs, 10000);
  assert.equal(worldbank.maxIndicatorNameRawChars, 300);
  assert.equal(worldbank.maxIndicatorNameChars, 100);
  assert.equal(worldbank.maxCountryNameRawChars, 80);
  assert.equal(worldbank.maxCountryNameChars, 60);
});

test('the worldbank request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('only whitelisted country and indicator codes can reach the URL builder', () => {
  assert.ok(logicSource.indexOf("value.trim().toUpperCase()") !== -1,
    'keys are normalized case-insensitively before matching');
  for (const code of worldbank.countries.map((c) => c.code)) {
    assert.match(code, /^[A-Z]{3}$/, 'country codes must be exact ISO-3 tokens');
  }
  for (const code of worldbank.indicators.map((i) => i.code)) {
    assert.match(code, /^[A-Z0-9.]+$/, 'indicator codes must be exact API tokens');
  }
});

test('the worldbank test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/worldbank-logic.test.js',
    'tests/worldbank-ui.test.js',
    'tests/worldbank-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both worldbank modules after the dev joke card', () => {
  const logicTag = '<script src="worldbank-logic.js" defer></script>';
  const uiTag = '<script src="worldbank-ui.js" defer></script>';
  const chuckUiTag = '<script src="chuck-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const chuckAt = indexSource.indexOf(chuckUiTag);
  assert.ok(chuckAt !== -1, 'chuck-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'worldbank-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'worldbank-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate worldbank-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate worldbank-ui tag');
  assert.ok(logicAt > chuckAt, 'worldbank tags come after the dev joke card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'worldbank-ui tag follows worldbank-logic directly');
});
