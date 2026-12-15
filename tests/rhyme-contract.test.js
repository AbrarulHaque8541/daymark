'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rhyme = require('../rhyme-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'rhyme-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'rhyme-ui.js'), 'utf8');

test('the rhyme module pins the keyless HTTPS Datamuse endpoint', () => {
  assert.equal(rhyme.endpoint, 'https://api.datamuse.com/words');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in rhyme-logic.js');
});

test('the rhyme module exports the documented pure surface', () => {
  for (const name of ['normalizesWord', 'buildsRhymeUrl', 'parsesRhymes', 'classifiesError', 'fetchesRhymes']) {
    assert.equal(typeof rhyme[name], 'function', name + ' must be a function');
  }
  assert.equal(rhyme.maxPayloadBytes, 256 * 1024);
  assert.equal(rhyme.defaultTimeoutMs, 10000);
});

test('the rhyme modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the rhyme modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the rhyme modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the rhyme modules');
  }
});

test('the rhyme card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in rhyme-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in rhyme-logic.js');
});

test('the rhyme caps stay honest and bounded', () => {
  assert.equal(rhyme.maxResultsParam, 50);
  assert.equal(rhyme.maxWordInputChars, 40);
  assert.equal(rhyme.maxRhymesShown, 10);
  assert.equal(rhyme.maxRhymeEntries, 200);
  assert.equal(rhyme.maxWordRawChars, 120);
  assert.equal(rhyme.maxWordChars, 60);
});

test('the rhyme request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});
