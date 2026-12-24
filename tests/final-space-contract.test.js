'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let finalSpace;
if (typeof require === 'function') {
  finalSpace = require('../final-space-logic.js');
}
if (!finalSpace) finalSpace = globalThis.DaymarkFinalSpace;

let ui;
if (typeof require === 'function') {
  ui = require('../final-space-ui.js');
}
if (!ui) ui = globalThis.DaymarkFinalSpaceUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'final-space-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'final-space-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the final space module pins the keyless HTTPS Final Space API endpoint', () => {
  assert.ok(finalSpace.endpoint.lastIndexOf('https://finalspaceapi.com/api/v0/character/', 0) === 0);
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in final-space-logic.js');
  assert.equal(finalSpace.sourcePageUrl, 'https://finalspaceapi.com');
});

test('the final space module exports the documented pure surface', () => {
  for (const name of ['parsesCharacter', 'parsesCharacters', 'picksCharacter', 'classifiesError', 'fetchesCharacter']) {
    assert.equal(typeof finalSpace[name], 'function', name + ' must be a function');
  }
  assert.equal(finalSpace.maxPayloadBytes, 256 * 1024);
  assert.equal(finalSpace.defaultTimeoutMs, 10000);
});

test('the final space modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the final space modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the final space modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the final space modules');
  }
});

test('the final space card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in final-space-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in final-space-logic.js');
});

test('the final space request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in final-space-logic.js: the request URL is a pinned constant');
  const endpoints = (logicSource.match(/https:\/\/[a-z0-9./-]+/g) || [])
    .filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(endpoints.indexOf('https://finalspaceapi.com/api/v0/character/') !== -1,
    'the pinned character endpoint is present');
  for (const endpoint of endpoints) {
    const allowed = endpoint.lastIndexOf('https://finalspaceapi.com', 0) === 0;
    assert.ok(allowed, 'no foreign network host in final-space-logic.js: ' + endpoint);
  }
});

test('the final space card renders images only from the pinned same-host avatar prefix', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") !== -1, 'the avatar is rendered from the pinned prefix');
  assert.ok(uiSource.indexOf('image.src = character.avatarUrl') !== -1, 'the src comes from the validated field');
  assert.ok(uiSource.indexOf("loading = 'lazy'") !== -1, 'the avatar is lazy');
  assert.ok(uiSource.indexOf("referrerPolicy = 'no-referrer'") !== -1, 'the avatar is no-referrer');
  assert.ok(logicSource.indexOf("imagePrefix: 'https://finalspaceapi.com/api/character/avatar/'") !== -1,
    'the only accepted image prefix lives on the pinned API host');
});

test('the final space modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/final-space-logic.test.js', 'tests/final-space-ui.test.js', 'tests/final-space-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the final space scripts are wired into index.html right after the cocktail card', () => {
  const logicTag = '<script src="final-space-logic.js" defer></script>';
  const uiTag = '<script src="final-space-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the final space logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the final space ui tag is present');
  const cocktailUiTag = '<script src="cocktail-ui.js" defer></script>';
  const cocktailPosition = indexSource.indexOf(cocktailUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(cocktailPosition !== -1, 'the cocktail-ui tag is still present');
  assert.ok(logicPosition === cocktailPosition + cocktailUiTag.length + 1,
    'the final space logic tag follows the cocktail ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the final space ui tag follows the final space logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the final space card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'final-space-card');
  assert.ok(indexSource.indexOf('final-space-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('final-space-card') !== -1, 'the ui module owns the card id');
});

test('the final space fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf("maxPayloadBytes: 256 * 1024") !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the final space modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('finalspaceapi.com') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});
