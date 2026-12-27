'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let nasa;
if (typeof require === 'function') {
  nasa = require('../nasa-logic.js');
}
if (!nasa) nasa = globalThis.DaymarkNasa;

let ui;
if (typeof require === 'function') {
  ui = require('../nasa-ui.js');
}
if (!ui) ui = globalThis.DaymarkNasaUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'nasa-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'nasa-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the nasa module pins the keyless HTTPS NASA image library endpoint', () => {
  assert.equal(nasa.endpoint, 'https://images-api.nasa.gov/search?q=nebula&media_type=image');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in nasa-logic.js');
  assert.equal(nasa.sourcePageUrl, 'https://images.nasa.gov');
});

test('the nasa module exports the documented pure surface', () => {
  for (const name of ['parsesStamp', 'parsesEntry', 'parsesCollection', 'sortsEntries', 'classifiesError', 'fetchesEntries']) {
    assert.equal(typeof nasa[name], 'function', name + ' must be a function');
  }
  assert.equal(nasa.maxPayloadBytes, 256 * 1024);
  assert.equal(nasa.defaultTimeoutMs, 10000);
  assert.equal(nasa.maxEntries, 8);
  assert.equal(nasa.maxScan, 100);
});

test('the nasa modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the nasa modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the nasa modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the nasa modules');
  }
});

test('the nasa card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in nasa-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in nasa-logic.js');
});

test('the nasa request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in nasa-logic.js: the request URL is a pinned constant');
  const found = logicSource.match(new RegExp('https://[a-z0-9./-]+', 'g')) || [];
  const cleaned = found.filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(cleaned.indexOf('https://images-api.nasa.gov/search') !== -1,
    'the pinned search endpoint prefix is present');
  for (const endpoint of cleaned) {
    const allowed = endpoint.lastIndexOf('https://images-api.nasa.gov', 0) === 0
      || endpoint.lastIndexOf('https://images-assets.nasa.gov', 0) === 0
      || endpoint === 'https://images.nasa.gov';
    assert.ok(allowed, 'no foreign network host in nasa-logic.js: ' + endpoint);
  }
});

test('the nasa card only renders images on the pinned first-party asset host', () => {
  assert.equal(nasa.imagePrefix, 'https://images-assets.nasa.gov/');
  assert.ok(uiSource.indexOf("doc.createElement('img')") !== -1,
    'the card renders its validated image element');
  assert.ok(uiSource.indexOf('referrerpolicy') !== -1 && uiSource.indexOf('no-referrer') !== -1,
    'the image is loaded without a referrer');
  assert.ok(uiSource.indexOf('entry.image') !== -1,
    'the image comes from the parsed entry, never from raw API bytes');
  assert.ok(uiSource.indexOf('nasa-title') !== -1, 'the text spotlight still renders');
});

test('the nasa modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/nasa-logic.test.js', 'tests/nasa-ui.test.js', 'tests/nasa-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the nasa scripts are wired into index.html right after the rockets card', () => {
  const logicTag = '<script src="nasa-logic.js" defer></script>';
  const uiTag = '<script src="nasa-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the nasa logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the nasa ui tag is present');
  const rocketsUiTag = '<script src="rockets-ui.js" defer></script>';
  const anchorPosition = indexSource.indexOf(rocketsUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(anchorPosition !== -1, 'the rockets-ui tag is still present');
  assert.ok(logicPosition === anchorPosition + rocketsUiTag.length + 1,
    'the nasa logic tag follows the rockets ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the nasa ui tag follows the nasa logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the nasa card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'nasa-card');
  assert.ok(indexSource.indexOf('nasa-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('nasa-card') !== -1, 'the ui module owns the card id');
});

test('the nasa fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf('maxPayloadBytes: 256 * 1024') !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the nasa modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('images-api.nasa.gov') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});

test('the nasa calendar validator is real', () => {
  assert.equal(nasa.parsesStamp('2024-02-29T00:00:00Z'), '2024-02-29T00:00:00Z', 'a leap day survives');
  assert.equal(nasa.parsesStamp('2026-02-29T00:00:00Z'), null, 'a fake leap day is refused');
  assert.equal(nasa.parsesStamp('2026-11-31T00:00:00Z'), null, 'a fake Nov 31 is refused');
  assert.equal(nasa.parsesStamp('1958-10-01T00:00:00Z'), '1958-10-01T00:00:00Z', 'the archive founding year survives');
});
