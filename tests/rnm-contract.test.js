'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rnm = require('../rnm-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'rnm-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'rnm-ui.js'), 'utf8');

test('the rnm module pins the keyless HTTPS Rick and Morty endpoint', () => {
  assert.equal(rnm.endpoint, 'https://rickandmortyapi.com/api/character/');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in rnm-logic.js');
});

test('the rnm module exports the documented pure surface', () => {
  for (const name of ['buildsCharacterUrl', 'parsesCharacter', 'picksRandomId', 'classifiesError', 'fetchesCharacter']) {
    assert.equal(typeof rnm[name], 'function', name + ' must be a function');
  }
  assert.equal(rnm.maxPayloadBytes, 256 * 1024);
  assert.equal(rnm.defaultTimeoutMs, 10000);
});

test('the rnm modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the rnm modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the rnm modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the rnm modules');
  }
});

test('the rnm card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in rnm-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in rnm-logic.js');
});

test('the rnm caps stay honest and bounded', () => {
  assert.equal(rnm.minCharacterId, 1);
  assert.equal(rnm.maxCharacterId, 826);
  assert.equal(rnm.maxNameChars, 100);
  assert.equal(rnm.maxDetailChars, 60);
  assert.equal(rnm.maxTypeChars, 60);
  assert.equal(rnm.maxPlaceChars, 120);
  assert.equal(rnm.maxEpisodes, 80);
});

test('the rnm request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the rnm links, places and portrait stay pinned to the same API host', () => {
  assert.equal(rnm.locationPrefix, 'https://rickandmortyapi.com/api/location/');
  assert.equal(rnm.episodePrefix, 'https://rickandmortyapi.com/api/episode/');
  assert.equal(rnm.imagePrefix, 'https://rickandmortyapi.com/api/character/avatar/');
  assert.ok(uiSource.indexOf("setAttribute('loading', 'lazy')") !== -1, 'the portrait must load lazily');
  assert.ok(uiSource.indexOf("setAttribute('referrerpolicy', 'no-referrer')") !== -1, 'the portrait must be fetched without a referrer');
});
