'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let cocktail;
if (typeof require === 'function') {
  cocktail = require('../cocktail-logic.js');
}
if (!cocktail) cocktail = globalThis.DaymarkCocktail;

let ui;
if (typeof require === 'function') {
  ui = require('../cocktail-ui.js');
}
if (!ui) ui = globalThis.DaymarkCocktailUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'cocktail-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'cocktail-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the cocktail module pins the keyless HTTPS TheCocktailDB endpoint', () => {
  assert.ok(cocktail.endpoint.lastIndexOf('https://www.thecocktaildb.com/api/json/v1/1/random.php', 0) === 0);
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in cocktail-logic.js');
  assert.equal(cocktail.sourcePageUrl, 'https://www.thecocktaildb.com');
});

test('the cocktail module exports the documented pure surface', () => {
  for (const name of ['parsesCocktail', 'classifiesError', 'fetchesRandomCocktail']) {
    assert.equal(typeof cocktail[name], 'function', name + ' must be a function');
  }
  assert.equal(cocktail.maxPayloadBytes, 256 * 1024);
  assert.equal(cocktail.defaultTimeoutMs, 10000);
});

test('the cocktail modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the cocktail modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the cocktail modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the cocktail modules');
  }
});

test('the cocktail card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in cocktail-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in cocktail-logic.js');
});

test('the cocktail request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in cocktail-logic.js: the request URL is a pinned constant');
  const endpoints = (logicSource.match(/https:\/\/[a-z0-9./-]+/g) || [])
    .filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(endpoints.indexOf('https://www.thecocktaildb.com/api/json/v1/1/random.php') !== -1,
    'the pinned random endpoint is present');
  for (const endpoint of endpoints) {
    const allowed = endpoint.lastIndexOf('https://www.thecocktaildb.com', 0) === 0;
    assert.ok(allowed, 'no foreign network host in cocktail-logic.js: ' + endpoint);
  }
});

test('the cocktail card renders images only from the pinned same-host media prefix', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") !== -1, 'the thumbnail is rendered from the pinned prefix');
  assert.ok(uiSource.indexOf("image.src = cocktail.thumbUrl") !== -1, 'the src comes from the validated field');
  assert.ok(uiSource.indexOf("loading = 'lazy'") !== -1, 'the thumbnail is lazy');
  assert.ok(uiSource.indexOf("referrerPolicy = 'no-referrer'") !== -1, 'the thumbnail is no-referrer');
  assert.ok(logicSource.indexOf("imagePrefix: 'https://www.thecocktaildb.com/images/media/drink/'") !== -1,
    'the only accepted image prefix lives on the pinned API host');
});

test('the cocktail modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/cocktail-logic.test.js', 'tests/cocktail-ui.test.js', 'tests/cocktail-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the cocktail scripts are wired into index.html right after the openalex card', () => {
  const logicTag = '<script src="cocktail-logic.js" defer></script>';
  const uiTag = '<script src="cocktail-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the cocktail logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the cocktail ui tag is present');
  const openalexUiTag = '<script src="openalex-ui.js" defer></script>';
  const openalexPosition = indexSource.indexOf(openalexUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(openalexPosition !== -1, 'the openalex-ui tag is still present');
  assert.ok(logicPosition === openalexPosition + openalexUiTag.length + 1,
    'the cocktail logic tag follows the openalex ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the cocktail ui tag follows the cocktail logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the cocktail card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'cocktail-card');
  assert.ok(indexSource.indexOf('cocktail-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('cocktail-card') !== -1, 'the ui module owns the card id');
});

test('the cocktail fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf("maxPayloadBytes: 256 * 1024") !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});
