'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let yugioh;
if (typeof require === 'function') {
  yugioh = require('../yugioh-logic.js');
}
if (!yugioh) yugioh = globalThis.DaymarkYugioh;

let ui;
if (typeof require === 'function') {
  ui = require('../yugioh-ui.js');
}
if (!ui) ui = globalThis.DaymarkYugiohUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'yugioh-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'yugioh-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the yugioh module pins the keyless HTTPS Yu-Gi-Oh! Pro API endpoint', () => {
  assert.ok(yugioh.endpoint.lastIndexOf('https://db.ygoprodeck.com/api/v7/randomcard.php', 0) === 0);
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in yugioh-logic.js');
  assert.equal(yugioh.sourcePageUrl, 'https://ygoprodeck.com');
});

test('the yugioh module exports the documented pure surface', () => {
  for (const name of ['parsesCard', 'parsesCards', 'picksCard', 'classifiesError', 'fetchesCard']) {
    assert.equal(typeof yugioh[name], 'function', name + ' must be a function');
  }
  assert.equal(yugioh.maxPayloadBytes, 256 * 1024);
  assert.equal(yugioh.defaultTimeoutMs, 10000);
});

test('the yugioh modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the yugioh modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the yugioh modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the yugioh modules');
  }
});

test('the yugioh card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in yugioh-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in yugioh-logic.js');
});

test('the yugioh request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in yugioh-logic.js: the request URL is a pinned constant');
  const found = logicSource.match(new RegExp('https://[a-z0-9./-]+', 'g')) || [];
  const cleaned = found.filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(cleaned.indexOf('https://db.ygoprodeck.com/api/v7/randomcard.php') !== -1,
    'the pinned random card endpoint is present');
  for (const endpoint of cleaned) {
    const allowed = endpoint.lastIndexOf('https://db.ygoprodeck.com', 0) === 0
      || endpoint.lastIndexOf('https://images.ygoprodeck.com', 0) === 0
      || endpoint.lastIndexOf('https://ygoprodeck.com', 0) === 0;
    assert.ok(allowed, 'no foreign network host in yugioh-logic.js: ' + endpoint);
  }
});

test('the yugioh card renders images only from the pinned provider image prefix', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") !== -1, 'the artwork is rendered from the pinned prefix');
  assert.ok(uiSource.indexOf('image.src = card.imageUrl') !== -1, 'the src comes from the validated field');
  assert.ok(uiSource.indexOf("loading = 'lazy'") !== -1, 'the artwork is lazy');
  assert.ok(uiSource.indexOf("referrerPolicy = 'no-referrer'") !== -1, 'the artwork is no-referrer');
  assert.ok(logicSource.indexOf("imagePrefix: 'https://images.ygoprodeck.com/img/cards/'") !== -1,
    'the only accepted image prefix lives on the provider host');
});

test('the yugioh modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/yugioh-logic.test.js', 'tests/yugioh-ui.test.js', 'tests/yugioh-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the yugioh scripts are wired into index.html right after the final space card', () => {
  const logicTag = '<script src="yugioh-logic.js" defer></script>';
  const uiTag = '<script src="yugioh-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the yugioh logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the yugioh ui tag is present');
  const finalSpaceUiTag = '<script src="final-space-ui.js" defer></script>';
  const anchorPosition = indexSource.indexOf(finalSpaceUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(anchorPosition !== -1, 'the final-space-ui tag is still present');
  assert.ok(logicPosition === anchorPosition + finalSpaceUiTag.length + 1,
    'the yugioh logic tag follows the final space ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the yugioh ui tag follows the yugioh logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the yugioh card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'yugioh-card');
  assert.ok(indexSource.indexOf('yugioh-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('yugioh-card') !== -1, 'the ui module owns the card id');
});

test('the yugioh fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf('maxPayloadBytes: 256 * 1024') !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the yugioh modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('db.ygoprodeck.com') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});
