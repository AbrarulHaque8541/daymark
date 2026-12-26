'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let hogwarts;
if (typeof require === 'function') {
  hogwarts = require('../hogwarts-logic.js');
}
if (!hogwarts) hogwarts = globalThis.DaymarkHogwarts;

let ui;
if (typeof require === 'function') {
  ui = require('../hogwarts-ui.js');
}
if (!ui) ui = globalThis.DaymarkHogwartsUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'hogwarts-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'hogwarts-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the hogwarts module pins the keyless HTTPS HP-API endpoint', () => {
  assert.equal(hogwarts.endpoint, 'https://hp-api.onrender.com/api/characters');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in hogwarts-logic.js');
  assert.equal(hogwarts.sourcePageUrl, 'https://hp-api.onrender.com');
});

test('the hogwarts module exports the documented pure surface', () => {
  for (const name of ['parsesHouse', 'parsesCharacter', 'parsesCharacters', 'picksCharacter', 'classifiesError', 'fetchesHogwarts']) {
    assert.equal(typeof hogwarts[name], 'function', name + ' must be a function');
  }
  assert.equal(hogwarts.maxPayloadBytes, 256 * 1024);
  assert.equal(hogwarts.defaultTimeoutMs, 10000);
});

test('the hogwarts house whitelist is pinned and non-trivial', () => {
  assert.ok(Array.isArray(hogwarts.houses) && hogwarts.houses.length === 4,
    'the house whitelist is exactly the four Hogwarts houses');
  for (const house of hogwarts.houses) {
    assert.ok(/^[A-Za-z]+$/.test(house), 'houses are plain words: ' + house);
  }
  assert.equal(hogwarts.parsesHouse('Durmstrang'), null,
    'no off-whitelist house can ever be rendered');
});

test('the hogwarts modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the hogwarts modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the hogwarts modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the hogwarts modules');
  }
});

test('the hogwarts card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in hogwarts-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in hogwarts-logic.js');
});

test('the hogwarts request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in hogwarts-logic.js: the request URL is a pinned constant');
  const found = logicSource.match(new RegExp('https://[a-z0-9./-]+', 'g')) || [];
  const cleaned = found.filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(cleaned.indexOf('https://hp-api.onrender.com/api/characters') !== -1,
    'the pinned roster endpoint is present');
  for (const endpoint of cleaned) {
    assert.ok(endpoint.lastIndexOf('https://hp-api.onrender.com', 0) === 0,
      'no foreign network host in hogwarts-logic.js: ' + endpoint);
  }
});

test('the hogwarts card is deliberately text-only', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") === -1,
    'the card never renders an image element: portraits live on a third-party CDN');
  assert.ok(logicSource.indexOf('imagePrefix') === -1,
    'the logic module never produces a portrait URL');
  assert.ok(uiSource.indexOf('hogwarts-title') !== -1, 'the text profile still renders');
});

test('the hogwarts modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/hogwarts-logic.test.js', 'tests/hogwarts-ui.test.js', 'tests/hogwarts-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the hogwarts scripts are wired into index.html right after the digimon card', () => {
  const logicTag = '<script src="hogwarts-logic.js" defer></script>';
  const uiTag = '<script src="hogwarts-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the hogwarts logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the hogwarts ui tag is present');
  const digimonUiTag = '<script src="digimon-ui.js" defer></script>';
  const anchorPosition = indexSource.indexOf(digimonUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(anchorPosition !== -1, 'the digimon-ui tag is still present');
  assert.ok(logicPosition === anchorPosition + digimonUiTag.length + 1,
    'the hogwarts logic tag follows the digimon ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the hogwarts ui tag follows the hogwarts logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the hogwarts polish stylesheet is linked after the digimon polish link', () => {
  const digimonLink = '<link rel="stylesheet" href="digimon-polish.css">';
  const hogwartsLink = '<link rel="stylesheet" href="hogwarts-polish.css">';
  assert.ok(indexSource.indexOf(hogwartsLink) !== -1, 'the hogwarts polish link is present');
  const anchorPosition = indexSource.indexOf(digimonLink);
  assert.ok(anchorPosition !== -1, 'the digimon polish link is still present');
  assert.ok(indexSource.indexOf(hogwartsLink) === anchorPosition + digimonLink.length + 1,
    'the hogwarts polish link follows the digimon polish link immediately');
  assert.equal(indexSource.split(hogwartsLink).length - 1, 1, 'no duplicated polish link');
});

test('the hogwarts card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'hogwarts-card');
  assert.ok(indexSource.indexOf('hogwarts-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('hogwarts-card') !== -1, 'the ui module owns the card id');
});

test('the hogwarts fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf('maxPayloadBytes: 256 * 1024') !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the hogwarts modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('hp-api.onrender.com') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});
