'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let asteroid;
if (typeof require === 'function') {
  asteroid = require('../asteroid-logic.js');
}
if (!asteroid) asteroid = globalThis.DaymarkAsteroid;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'asteroid-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'asteroid-ui.js'), 'utf8');

test('the asteroid module pins the keyless HTTPS NASA/JPL endpoint', () => {
  assert.equal(asteroid.endpoint, 'https://ssd-api.jpl.nasa.gov/cad.api');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in asteroid-logic.js');
  assert.ok(asteroid.docUrl.indexOf('https://ssd-api.jpl.nasa.gov/') === 0, 'the doc link must stay on the JPL host');
});

test('the asteroid module exports the documented pure surface', () => {
  for (const name of ['buildsCloseApproachUrl', 'parsesCloseApproaches', 'classifiesError', 'fetchesCloseApproaches']) {
    assert.equal(typeof asteroid[name], 'function', name + ' must be a function');
  }
  assert.equal(asteroid.maxPayloadBytes, 256 * 1024);
  assert.equal(asteroid.defaultTimeoutMs, 10000);
});

test('the asteroid modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the asteroid modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the asteroid modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the asteroid modules');
  }
});

test('the asteroid card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in asteroid-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in asteroid-logic.js');
});

test('the asteroid caps stay honest and bounded', () => {
  assert.equal(asteroid.maxRows, 500);
  assert.equal(asteroid.maxShown, 5);
  assert.equal(asteroid.maxDesignationChars, 20);
  assert.deepStrictEqual(asteroid.distanceChoices, ['0.05', '0.1', '0.2']);
  assert.equal(asteroid.defaultDistanceChoice, '0.05');
});

test('the asteroid request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the asteroid object links stay pinned to the JPL small-body database host', () => {
  assert.ok(asteroid.objectUrlPrefix.indexOf('https://ssd.jpl.nasa.gov/') === 0, 'object links must stay on the JPL host');
  const url = asteroid.buildsCloseApproachUrl('0.05');
  assert.ok(url.indexOf('?dist-max=') !== -1, 'the only query parameter is the pinned distance filter');
  assert.equal(url.indexOf('&'), -1, 'no extra query parameters on the pinned request');
});

test('the asteroid tests and wiring are registered in the repo', () => {
  const required = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  for (const name of ['tests/asteroid-logic.test.js', 'tests/asteroid-ui.test.js', 'tests/asteroid-contract.test.js']) {
    assert.ok(required.split('\n').indexOf(name) !== -1, name + ' must be registered in REQUIRED_NODE_TEST_FILES.txt');
  }
  const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(indexSource.split('asteroid-logic.js').length - 1, 1, 'exactly one asteroid-logic.js script tag');
  assert.equal(indexSource.split('asteroid-ui.js').length - 1, 1, 'exactly one asteroid-ui.js script tag');
});
