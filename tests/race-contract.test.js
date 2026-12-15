'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let race;
if (typeof require === 'function') {
  race = require('../race-logic.js');
}
if (!race) race = globalThis.DaymarkRace;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'race-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'race-ui.js'), 'utf8');

test('the race module pins the keyless HTTPS Ergast-compatible endpoint', () => {
  assert.equal(race.endpoint, 'https://api.jolpi.ca/ergast/f1/current.json?limit=40');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in race-logic.js');
  assert.ok(race.docUrl.indexOf('https://api.jolpi.ca/') === 0, 'the doc link must stay on the public mirror host');
});

test('the race module exports the documented pure surface', () => {
  for (const name of ['buildsSeasonUrl', 'parsesCalendar', 'picksNextRace', 'describesRace', 'classifiesError', 'fetchesNextRace']) {
    assert.equal(typeof race[name], 'function', name + ' must be a function');
  }
  assert.equal(race.maxPayloadBytes, 256 * 1024);
  assert.equal(race.defaultTimeoutMs, 10000);
});

test('the race modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the race modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the race modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the race modules');
  }
});

test('the card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in race-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in race-logic.js');
});

test('the request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('no free text can reach the endpoint', () => {
  const url = race.buildsSeasonUrl();
  assert.equal(url, race.endpoint, 'the URL is a pinned constant');
  assert.equal(url.indexOf('limit=40') !== -1, true, 'the read stays bounded');
});

test('the calendar read stays bounded and the timeout stays honest', () => {
  assert.equal(race.maxRaces, 40);
  assert.equal(race.maxNameChars, 80);
  assert.equal(race.maxPlaceChars, 60);
});

test('the tests and wiring are registered in the repo', () => {
  const required = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  for (const name of ['tests/race-logic.test.js', 'tests/race-ui.test.js', 'tests/race-contract.test.js']) {
    assert.ok(required.split('\n').indexOf(name) !== -1, name + ' must be registered in REQUIRED_NODE_TEST_FILES.txt');
  }
  const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(indexSource.split('race-logic.js').length - 1, 1, 'exactly one race-logic.js script tag');
  assert.equal(indexSource.split('race-ui.js').length - 1, 1, 'exactly one race-ui.js script tag');
});
