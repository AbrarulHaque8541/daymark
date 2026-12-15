'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const chuck = require('../chuck-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'chuck-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'chuck-ui.js'), 'utf8');

test('the chuck module pins the keyless HTTPS chucknorris.io endpoint', () => {
  assert.equal(chuck.endpoint, 'https://api.chucknorris.io/jokes/random');
  assert.equal(chuck.pinnedCategory, 'dev');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in chuck-logic.js');
});

test('the chuck module exports the documented pure surface', () => {
  for (const name of ['buildsJokeUrl', 'parsesJoke', 'classifiesError', 'fetchesJoke']) {
    assert.equal(typeof chuck[name], 'function', name + ' must be a function');
  }
  assert.equal(chuck.maxPayloadBytes, 256 * 1024);
  assert.equal(chuck.defaultTimeoutMs, 10000);
});

test('the chuck modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the chuck modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the chuck modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the chuck modules');
  }
});

test('the chuck card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in chuck-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in chuck-logic.js');
});

test('the chuck caps stay honest and bounded', () => {
  assert.equal(chuck.maxJokeRawChars, 600);
  assert.equal(chuck.maxJokeChars, 300);
  assert.equal(chuck.maxIdRawChars, 120);
  assert.equal(chuck.maxIdChars, 40);
  assert.equal(chuck.maxCategoryRawChars, 60);
  assert.equal(chuck.maxCategories, 16);
  assert.equal(chuck.pinnedUrlPrefix, 'https://api.chucknorris.io/jokes/');
});

test('the chuck request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the chuck card takes no user text input', () => {
  assert.ok(uiSource.indexOf('<input') === -1, 'no text input in chuck-ui.js');
  assert.ok(uiSource.indexOf('createElement(\'input\')') === -1, 'no input element in chuck-ui.js');
});
