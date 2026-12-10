'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const swapi = require('../swapi-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'swapi-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'swapi-ui.js'), 'utf8');

test('the swapi module pins the keyless HTTPS Star Wars endpoint', () => {
  assert.equal(swapi.endpoint, 'https://swapi.dev/api/people/');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in swapi-logic.js');
});

test('the swapi module exports the documented pure surface', () => {
  for (const name of ['buildsPeopleUrl', 'parsesPerson', 'picksRandomId', 'classifiesError', 'fetchesPerson']) {
    assert.equal(typeof swapi[name], 'function', name + ' must be a function');
  }
  assert.equal(swapi.maxPayloadBytes, 256 * 1024);
  assert.equal(swapi.defaultTimeoutMs, 10000);
});

test('the swapi modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the swapi modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the swapi modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the swapi modules');
  }
});

test('the swapi card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in swapi-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in swapi-logic.js');
});

test('the swapi caps stay honest and bounded', () => {
  assert.equal(swapi.minPeopleId, 1);
  assert.equal(swapi.maxPeopleId, 82);
  assert.equal(swapi.maxNameChars, 100);
  assert.equal(swapi.maxDetailChars, 40);
  assert.equal(swapi.maxColorChars, 60);
  assert.equal(swapi.maxHomeworldChars, 120);
  assert.equal(swapi.maxFilms, 20);
});

test('the swapi request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the swapi homeworld and film links stay pinned to the SWAPI host', () => {
  assert.equal(swapi.homeworldPrefix, 'https://swapi.dev/api/planets/');
  assert.equal(swapi.filmUrlPrefix, 'https://swapi.dev/api/films/');
  assert.ok(uiSource.indexOf('referrerpolicy') === -1, 'the swapi card renders links only, no cross-host images');
});
