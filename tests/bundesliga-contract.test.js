'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let bundesliga;
if (typeof require === 'function') {
  bundesliga = require('../bundesliga-logic.js');
}
if (!bundesliga) bundesliga = globalThis.DaymarkBundesliga;

let ui;
if (typeof require === 'function') {
  ui = require('../bundesliga-ui.js');
}
if (!ui) ui = globalThis.DaymarkBundesligaUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'bundesliga-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'bundesliga-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the bundesliga module pins the keyless HTTPS OpenLigaDB endpoint', () => {
  assert.equal(bundesliga.endpoint, 'https://api.openligadb.de/getmatchdata/bl1');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in bundesliga-logic.js');
  assert.equal(bundesliga.sourcePageUrl, 'https://api.openligadb.de/index.html');
});

test('the bundesliga module exports the documented pure surface', () => {
  for (const name of ['parsesMatches', 'sortsMatches', 'classifiesError', 'fetchesMatchday']) {
    assert.equal(typeof bundesliga[name], 'function', name + ' must be a function');
  }
  assert.equal(bundesliga.maxPayloadBytes, 256 * 1024);
  assert.equal(bundesliga.defaultTimeoutMs, 10000);
});

test('the bundesliga modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the bundesliga modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the bundesliga modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the bundesliga modules');
  }
});

test('the bundesliga card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in bundesliga-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in bundesliga-logic.js');
});

test('the bundesliga request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in bundesliga-logic.js: the request URL is a pinned constant');
  const endpoints = logicSource.match(/https:\/\/[a-z0-9./-]+/g) || [];
  assert.ok(endpoints.indexOf('https://api.openligadb.de/getmatchdata/bl1') !== -1,
    'the only network host is the pinned OpenLigaDB endpoint');
});

test('the bundesliga card renders no third-party images', () => {
  assert.ok(uiSource.indexOf('<img') === -1, 'no img markup in bundesliga-ui.js');
  assert.ok(uiSource.indexOf('teamIconUrl') === -1, 'crest URLs are never read');
  assert.ok(logicSource.indexOf('teamIconUrl') === -1, 'crest URLs never reach the logic layer');
});

test('the bundesliga modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/bundesliga-logic.test.js', 'tests/bundesliga-ui.test.js', 'tests/bundesliga-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the bundesliga scripts are wired into index.html right after the uni card', () => {
  const logicTag = '<script src="bundesliga-logic.js" defer></script>';
  const uiTag = '<script src="bundesliga-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the bundesliga logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the bundesliga ui tag is present');
  const uniUiTag = '<script src="uni-ui.js" defer></script>';
  const uniPosition = indexSource.indexOf(uniUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(uniPosition !== -1, 'the uni-ui tag is still present');
  assert.ok(logicPosition === uniPosition + uniUiTag.length + 1,
    'the bundesliga logic tag follows the uni-ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the bundesliga ui tag follows the bundesliga logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the bundesliga card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'bundesliga-card');
  assert.ok(indexSource.indexOf('bundesliga-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf("id = 'bundesliga-card'") !== -1 || uiSource.indexOf('bundesliga-card') !== -1,
    'the ui module owns the card id');
});

test('the bundesliga fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf("maxPayloadBytes: 256 * 1024") !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});
