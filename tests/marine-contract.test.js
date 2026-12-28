'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let marine;
if (typeof require === 'function') {
  marine = require('../marine-logic.js');
}
if (!marine) marine = globalThis.DaymarkMarine;

let ui;
if (typeof require === 'function') {
  ui = require('../marine-ui.js');
}
if (!ui) ui = globalThis.DaymarkMarineUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'marine-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'marine-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the marine module pins the keyless HTTPS Open-Meteo Marine endpoint', () => {
  assert.equal(marine.endpointPrefix, 'https://marine-api.open-meteo.com/v1/marine');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in marine-logic.js');
  assert.equal(marine.siteUrl, 'https://open-meteo.com/');
});

test('the marine module exports the documented pure surface', () => {
  for (const name of ['listsSpots', 'findsSpot', 'buildsForecastUrl', 'parsesHourStamp',
    'parsesNumber', 'parsesHourly', 'picksUpcomingHour', 'parsesForecast',
    'describesCompass', 'classifiesError', 'fetchesForecast']) {
    assert.equal(typeof marine[name], 'function', name + ' must be a function');
  }
  assert.equal(marine.maxPayloadBytes, 256 * 1024);
  assert.equal(marine.defaultTimeoutMs, 10000);
  assert.equal(marine.maxHoursScan, 48);
  assert.equal(marine.spots.length, 8);
});

test('the marine modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the marine modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the marine modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the marine modules');
  }
});

test('the marine card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in marine-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in marine-logic.js');
});

test('the marine request carries no user text input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in marine-logic.js: coordinates come from a pinned local whitelist');
  const found = logicSource.match(new RegExp('https://[a-z0-9./-]+', 'g')) || [];
  const cleaned = found.filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(cleaned.indexOf('https://marine-api.open-meteo.com/v1/marine') !== -1,
    'the pinned marine endpoint prefix is present');
  for (const endpoint of cleaned) {
    const allowed = endpoint.lastIndexOf('https://marine-api.open-meteo.com', 0) === 0
      || endpoint === 'https://open-meteo.com'
      || endpoint === 'https://open-meteo.com/';
    assert.ok(allowed, 'no foreign network host in marine-logic.js: ' + endpoint);
  }
});

test('the marine card is text-only by design', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") === -1,
    'the card must not render any image element: it renders only text');
  assert.ok(uiSource.indexOf('marine-spot') !== -1, 'the pinned spot select still renders');
  assert.ok(uiSource.indexOf('Wave height') !== -1, 'the wave-height line still renders');
});

test('the marine modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/marine-logic.test.js', 'tests/marine-ui.test.js', 'tests/marine-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the marine scripts are wired into index.html right after the nasa card', () => {
  const logicTag = '<script src="marine-logic.js" defer></script>';
  const uiTag = '<script src="marine-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the marine logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the marine ui tag is present');
  const nasaUiTag = '<script src="nasa-ui.js" defer></script>';
  const anchorPosition = indexSource.indexOf(nasaUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(anchorPosition !== -1, 'the nasa-ui tag is still present');
  assert.ok(logicPosition === anchorPosition + nasaUiTag.length + 1,
    'the marine logic tag follows the nasa ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the marine ui tag follows the marine logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the marine card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'marine-card');
  assert.ok(indexSource.indexOf('marine-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('marine-card') !== -1, 'the ui module owns the card id');
});

test('the marine fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf('maxPayloadBytes: 256 * 1024') !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the marine modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('marine-api.open-meteo.com') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});

test('the marine calendar validator is real', () => {
  assert.deepEqual(marine.parsesHourStamp('2024-02-29T00:00'), {
    stamp: '2024-02-29T00:00', minutesOfDay: 0, dayNumber: 20240229
  }, 'a leap day survives');
  assert.equal(marine.parsesHourStamp('2026-02-29T00:00'), null, 'a fake leap day is refused');
  assert.equal(marine.parsesHourStamp('2026-04-31T00:00'), null, 'a fake Apr 31 is refused');
});
