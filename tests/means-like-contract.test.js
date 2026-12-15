'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const meansLike = require('../means-like-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'means-like-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'means-like-ui.js'), 'utf8');

test('the means-like module pins the keyless HTTPS Datamuse endpoint', () => {
  assert.equal(meansLike.endpoint, 'https://api.datamuse.com/words');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in means-like-logic.js');
});

test('the means-like module exports the documented pure surface', () => {
  for (const name of ['normalizesWord', 'buildsMeansLikeUrl', 'parsesMeansLike', 'classifiesError', 'fetchesMeansLike']) {
    assert.equal(typeof meansLike[name], 'function', name + ' must be a function');
  }
  assert.equal(meansLike.maxPayloadBytes, 256 * 1024);
  assert.equal(meansLike.defaultTimeoutMs, 10000);
});

test('the means-like modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the means-like modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the means-like modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the means-like modules');
  }
});

test('the means-like card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in means-like-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in means-like-logic.js');
});

test('the means-like caps stay honest and bounded', () => {
  assert.equal(meansLike.maxResultsParam, 50);
  assert.equal(meansLike.maxWordInputChars, 40);
  assert.equal(meansLike.maxWordsShown, 10);
  assert.equal(meansLike.maxMeansLikeEntries, 200);
  assert.equal(meansLike.maxWordRawChars, 120);
  assert.equal(meansLike.maxWordChars, 60);
  assert.equal(meansLike.maxTagsPerEntry, 8);
  assert.equal(meansLike.maxTagRawChars, 40);
});

test('the means-like request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});
