'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let openalex;
if (typeof require === 'function') {
  openalex = require('../openalex-logic.js');
}
if (!openalex) openalex = globalThis.DaymarkOpenAlex;

let ui;
if (typeof require === 'function') {
  ui = require('../openalex-ui.js');
}
if (!ui) ui = globalThis.DaymarkOpenAlexUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'openalex-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'openalex-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the openalex module pins the keyless HTTPS OpenAlex endpoint', () => {
  assert.ok(openalex.endpoint.lastIndexOf('https://api.openalex.org/works?', 0) === 0);
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in openalex-logic.js');
  assert.equal(openalex.sourcePageUrl, 'https://openalex.org');
});

test('the openalex module exports the documented pure surface', () => {
  for (const name of ['parsesWorks', 'sortsWorks', 'classifiesError', 'fetchesFreshResearch']) {
    assert.equal(typeof openalex[name], 'function', name + ' must be a function');
  }
  assert.equal(openalex.maxPayloadBytes, 256 * 1024);
  assert.equal(openalex.defaultTimeoutMs, 10000);
});

test('the openalex modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the openalex modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the openalex modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the openalex modules');
  }
});

test('the openalex card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in openalex-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in openalex-logic.js');
});

test('the openalex request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in openalex-logic.js: the request URL is a pinned constant');
  const endpoints = (logicSource.match(/https:\/\/[a-z0-9./-]+/g) || [])
    .filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(endpoints.indexOf('https://api.openalex.org/works') !== -1,
    'the only network host family is the pinned OpenAlex endpoint');
  for (const endpoint of endpoints) {
    const allowed = endpoint.lastIndexOf('https://api.openalex.org', 0) === 0
      || endpoint.lastIndexOf('https://doi.org', 0) === 0
      || endpoint.lastIndexOf('https://openalex.org', 0) === 0;
    assert.ok(allowed, 'no foreign network host in openalex-logic.js: ' + endpoint);
  }
});

test('the openalex card renders no third-party images', () => {
  assert.ok(uiSource.indexOf('<img') === -1, 'no img markup in openalex-ui.js');
  assert.ok(uiSource.indexOf('oa_url') === -1, 'raw oa_url hosts are never rendered');
  assert.ok(logicSource.indexOf('oa_url') === -1, 'raw oa_url hosts never reach the logic layer');
});

test('the openalex modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/openalex-logic.test.js', 'tests/openalex-ui.test.js', 'tests/openalex-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the openalex scripts are wired into index.html right after the bundesliga card', () => {
  const logicTag = '<script src="openalex-logic.js" defer></script>';
  const uiTag = '<script src="openalex-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the openalex logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the openalex ui tag is present');
  const bundesligaUiTag = '<script src="bundesliga-ui.js" defer></script>';
  const bundesligaPosition = indexSource.indexOf(bundesligaUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(bundesligaPosition !== -1, 'the bundesliga-ui tag is still present');
  assert.ok(logicPosition === bundesligaPosition + bundesligaUiTag.length + 1,
    'the openalex logic tag follows the bundesliga ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the openalex ui tag follows the openalex logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the openalex card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'openalex-card');
  assert.ok(indexSource.indexOf('openalex-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('openalex-card') !== -1, 'the ui module owns the card id');
});

test('the openalex fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf("maxPayloadBytes: 256 * 1024") !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});
