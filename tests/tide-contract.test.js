'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let tide;
if (typeof require === 'function') {
  tide = require('../tide-logic.js');
}
if (!tide) tide = globalThis.DaymarkTide;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'tide-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'tide-ui.js'), 'utf8');

test('the tide module pins the keyless HTTPS NOAA CO-OPS endpoint', () => {
  assert.equal(tide.endpoint, 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in tide-logic.js');
  assert.ok(tide.docUrl.indexOf('https://api.tidesandcurrents.noaa.gov/') === 0, 'the doc link must stay on the NOAA host');
});

test('the tide module exports the documented pure surface', () => {
  for (const name of ['buildsTideUrl', 'buildsDateStamp', 'parsesTides', 'classifiesError', 'fetchesTides']) {
    assert.equal(typeof tide[name], 'function', name + ' must be a function');
  }
  assert.equal(tide.maxPayloadBytes, 256 * 1024);
  assert.equal(tide.defaultTimeoutMs, 10000);
});

test('the tide modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the tide modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the tide modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the tide modules');
  }
});

test('the tide card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in tide-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in tide-logic.js');
});

test('the tide caps stay honest and bounded', () => {
  assert.equal(tide.maxRows, 60);
  assert.equal(tide.maxShown, 12);
  assert.equal(tide.maxStationIdChars, 7);
  assert.equal(tide.stationChoices.length, 8);
  assert.ok(tide.stationChoices.some((choice) => choice.id === tide.defaultStation), 'the default station must be on the whitelist');
});

test('the tide request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the tide URL builder never lets free text reach the NOAA endpoint', () => {
  const url = tide.buildsTideUrl(tide.defaultStation, '20261212');
  assert.ok(url.indexOf('?product=predictions') !== -1, 'the product parameter is pinned');
  assert.equal(url.split('station=').length - 1, 1, 'exactly one station parameter');
  for (const choice of tide.stationChoices) {
    const perStation = tide.buildsTideUrl(choice.id, '20261212');
    assert.ok(perStation.indexOf('station=' + choice.id + '&') !== -1, 'the station id must pass through verbatim');
  }
  assert.throws(() => tide.buildsTideUrl('../../etc', '20261212'), /station/);
  assert.throws(() => tide.buildsTideUrl(tide.defaultStation, '20261212;DROP'), /date/);
});

test('the tide tests and wiring are registered in the repo', () => {
  const required = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  for (const name of ['tests/tide-logic.test.js', 'tests/tide-ui.test.js', 'tests/tide-contract.test.js']) {
    assert.ok(required.split('\n').indexOf(name) !== -1, name + ' must be registered in REQUIRED_NODE_TEST_FILES.txt');
  }
  const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(indexSource.split('tide-logic.js').length - 1, 1, 'exactly one tide-logic.js script tag');
  assert.equal(indexSource.split('tide-ui.js').length - 1, 1, 'exactly one tide-ui.js script tag');
});
