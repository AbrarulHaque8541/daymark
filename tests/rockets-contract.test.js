'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let rockets;
if (typeof require === 'function') {
  rockets = require('../rockets-logic.js');
}
if (!rockets) rockets = globalThis.DaymarkRockets;

let ui;
if (typeof require === 'function') {
  ui = require('../rockets-ui.js');
}
if (!ui) ui = globalThis.DaymarkRocketsUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'rockets-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'rockets-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the rockets module pins the keyless HTTPS Launch Library 2 endpoint', () => {
  assert.equal(rockets.endpoint, 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=8&hide_recent_previous=true');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in rockets-logic.js');
  assert.equal(rockets.sourcePageUrl, 'https://ll.thespacedevs.com');
});

test('the rockets module exports the documented pure surface', () => {
  for (const name of ['parsesNet', 'parsesLaunch', 'parsesLaunches', 'sortsLaunches', 'classifiesError', 'fetchesLaunches']) {
    assert.equal(typeof rockets[name], 'function', name + ' must be a function');
  }
  assert.equal(rockets.maxPayloadBytes, 256 * 1024);
  assert.equal(rockets.defaultTimeoutMs, 10000);
  assert.equal(rockets.maxEntries, 8);
});

test('the rockets modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the rockets modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the rockets modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the rockets modules');
  }
});

test('the rockets card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in rockets-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in rockets-logic.js');
});

test('the rockets request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in rockets-logic.js: the request URL is a pinned constant');
  const found = logicSource.match(new RegExp('https://[a-z0-9./-]+', 'g')) || [];
  const cleaned = found.filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(cleaned.indexOf('https://ll.thespacedevs.com/2.2.0/launch/upcoming/') !== -1,
    'the pinned upcoming-launches endpoint prefix is present');
  for (const endpoint of cleaned) {
    assert.ok(endpoint.lastIndexOf('https://ll.thespacedevs.com', 0) === 0,
      'no foreign network host in rockets-logic.js: ' + endpoint);
  }
});

test('the rockets card is deliberately text-only', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") === -1,
    'the card never renders an image element: artwork lives on a third-party CDN');
  assert.ok(logicSource.indexOf('imagePrefix') === -1,
    'the logic module never produces an artwork URL');
  assert.ok(uiSource.indexOf('rockets-title') !== -1, 'the text schedule still renders');
});

test('the rockets modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/rockets-logic.test.js', 'tests/rockets-ui.test.js', 'tests/rockets-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the rockets scripts are wired into index.html right after the hogwarts card', () => {
  const logicTag = '<script src="rockets-logic.js" defer></script>';
  const uiTag = '<script src="rockets-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the rockets logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the rockets ui tag is present');
  const hogwartsUiTag = '<script src="hogwarts-ui.js" defer></script>';
  const anchorPosition = indexSource.indexOf(hogwartsUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(anchorPosition !== -1, 'the hogwarts-ui tag is still present');
  assert.ok(logicPosition === anchorPosition + hogwartsUiTag.length + 1,
    'the rockets logic tag follows the hogwarts ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the rockets ui tag follows the rockets logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the rockets card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'rockets-card');
  assert.ok(indexSource.indexOf('rockets-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('rockets-card') !== -1, 'the ui module owns the card id');
});

test('the rockets fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf('maxPayloadBytes: 256 * 1024') !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the rockets modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('ll.thespacedevs.com') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});

test('the rockets calendar validator is real', () => {
  assert.equal(rockets.parsesNet('2024-02-29T00:00:00Z'), '2024-02-29T00:00:00Z', 'a leap day survives');
  assert.equal(rockets.parsesNet('2026-02-29T00:00:00Z'), null, 'a fake leap day is refused');
  assert.equal(rockets.parsesNet('2026-11-31T00:00:00Z'), null, 'a fake Nov 31 is refused');
});
