'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let digimon;
if (typeof require === 'function') {
  digimon = require('../digimon-logic.js');
}
if (!digimon) digimon = globalThis.DaymarkDigimon;

let ui;
if (typeof require === 'function') {
  ui = require('../digimon-ui.js');
}
if (!ui) ui = globalThis.DaymarkDigimonUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'digimon-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'digimon-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the digimon module pins the keyless HTTPS Digimon endpoint', () => {
  assert.equal(digimon.endpoint, 'https://digimon-api.vercel.app/api/digimon');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in digimon-logic.js');
  assert.equal(digimon.sourcePageUrl, 'https://digimon-api.vercel.app');
});

test('the digimon module exports the documented pure surface', () => {
  for (const name of ['parsesLevel', 'parsesImageUrl', 'parsesDigimon', 'parsesDigimons', 'picksDigimon', 'classifiesError', 'fetchesDigimon']) {
    assert.equal(typeof digimon[name], 'function', name + ' must be a function');
  }
  assert.equal(digimon.maxPayloadBytes, 256 * 1024);
  assert.equal(digimon.defaultTimeoutMs, 10000);
});

test('the digimon level whitelist is pinned and non-trivial', () => {
  assert.ok(Array.isArray(digimon.levels) && digimon.levels.length >= 8,
    'the level whitelist covers the real Digimon evolution stages');
  for (const level of digimon.levels) {
    assert.ok(/^[A-Za-z ]+$/.test(level), 'levels are plain words: ' + level);
  }
  assert.equal(digimon.parsesLevel('Legend'), null,
    'no off-whitelist level can ever be rendered');
});

test('the digimon modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the digimon modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the digimon modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the digimon modules');
  }
});

test('the digimon card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in digimon-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in digimon-logic.js');
});

test('the digimon request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in digimon-logic.js: the request URL is a pinned constant');
  const found = logicSource.match(new RegExp('https://[a-z0-9./-]+', 'g')) || [];
  const cleaned = found.filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(cleaned.indexOf('https://digimon-api.vercel.app/api/digimon') !== -1,
    'the pinned roster endpoint is present');
  for (const endpoint of cleaned) {
    const allowed = endpoint.lastIndexOf('https://digimon-api.vercel.app', 0) === 0
      || endpoint.lastIndexOf('https://digimon.shadowsmith.com', 0) === 0;
    assert.ok(allowed, 'no foreign network host in digimon-logic.js: ' + endpoint);
  }
});

test('the digimon card renders portraits only from the pinned provider prefix', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") !== -1, 'the portrait is rendered from the pinned prefix');
  assert.ok(uiSource.indexOf('image.src = digimon.imageUrl') !== -1, 'the src comes from the validated field');
  assert.ok(uiSource.indexOf("loading = 'lazy'") !== -1, 'the portrait is lazy');
  assert.ok(uiSource.indexOf("referrerPolicy = 'no-referrer'") !== -1, 'the portrait is no-referrer');
  assert.ok(logicSource.indexOf("imagePrefix: 'https://digimon.shadowsmith.com/img/'") !== -1,
    'the only produced image prefix lives on the provider host');
  assert.ok(logicSource.indexOf('parsesImageUrl') !== -1,
    'the image URL is validated against the pinned prefix, never trusted from the API');
});

test('the digimon modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/digimon-logic.test.js', 'tests/digimon-ui.test.js', 'tests/digimon-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the digimon scripts are wired into index.html right after the openlibrary card', () => {
  const logicTag = '<script src="digimon-logic.js" defer></script>';
  const uiTag = '<script src="digimon-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the digimon logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the digimon ui tag is present');
  const openlibraryUiTag = '<script src="openlibrary-ui.js" defer></script>';
  const anchorPosition = indexSource.indexOf(openlibraryUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(anchorPosition !== -1, 'the openlibrary-ui tag is still present');
  assert.ok(logicPosition === anchorPosition + openlibraryUiTag.length + 1,
    'the digimon logic tag follows the openlibrary ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the digimon ui tag follows the digimon logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the digimon card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'digimon-card');
  assert.ok(indexSource.indexOf('digimon-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('digimon-card') !== -1, 'the ui module owns the card id');
});

test('the digimon fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf('maxPayloadBytes: 256 * 1024') !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the digimon modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('digimon-api.vercel.app') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});
