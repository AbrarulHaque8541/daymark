'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let openlibrary;
if (typeof require === 'function') {
  openlibrary = require('../openlibrary-logic.js');
}
if (!openlibrary) openlibrary = globalThis.DaymarkOpenLibrary;

let ui;
if (typeof require === 'function') {
  ui = require('../openlibrary-ui.js');
}
if (!ui) ui = globalThis.DaymarkOpenLibraryUi;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'openlibrary-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'openlibrary-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the openlibrary module pins the keyless HTTPS Open Library endpoint', () => {
  assert.ok(openlibrary.endpoint.lastIndexOf('https://openlibrary.org/subjects/', 0) === 0);
  assert.equal(openlibrary.endpointSuffix, '.json?limit=12');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in openlibrary-logic.js');
  assert.equal(openlibrary.sourcePageUrl, 'https://openlibrary.org');
});

test('the openlibrary module exports the documented pure surface', () => {
  for (const name of ['picksSubject', 'buildsEndpoint', 'parsesWork', 'parsesWorks', 'picksWork', 'classifiesError', 'fetchesWork']) {
    assert.equal(typeof openlibrary[name], 'function', name + ' must be a function');
  }
  assert.equal(openlibrary.maxPayloadBytes, 256 * 1024);
  assert.equal(openlibrary.defaultTimeoutMs, 10000);
});

test('the openlibrary subject draw is a pinned whitelist with no user input', () => {
  assert.ok(Array.isArray(openlibrary.subjects) && openlibrary.subjects.length >= 8,
    'the subject whitelist is non-trivial');
  for (const subject of openlibrary.subjects) {
    assert.ok(/^[a-z]+$/.test(subject), 'subjects are plain lowercase words: ' + subject);
  }
  assert.equal(openlibrary.buildsEndpoint('everything'), null,
    'no off-whitelist subject can ever be requested');
});

test('the openlibrary modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the openlibrary modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the openlibrary modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the openlibrary modules');
  }
});

test('the openlibrary card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in openlibrary-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in openlibrary-logic.js');
});

test('the openlibrary request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in openlibrary-logic.js: the request URL is pinned plus a whitelist subject');
  const found = logicSource.match(new RegExp('https://[a-z0-9./-]+', 'g')) || [];
  const cleaned = found.filter((endpoint) => endpoint.length > 'https://'.length);
  assert.ok(cleaned.indexOf('https://openlibrary.org/subjects/') !== -1,
    'the pinned subject endpoint prefix is present');
  for (const endpoint of cleaned) {
    const allowed = endpoint.lastIndexOf('https://openlibrary.org', 0) === 0
      || endpoint.lastIndexOf('https://covers.openlibrary.org', 0) === 0;
    assert.ok(allowed, 'no foreign network host in openlibrary-logic.js: ' + endpoint);
  }
});

test('the openlibrary card renders covers only from the pinned provider prefix', () => {
  assert.ok(uiSource.indexOf("doc.createElement('img')") !== -1, 'the cover is rendered from the pinned prefix');
  assert.ok(uiSource.indexOf('image.src = work.coverUrl') !== -1, 'the src comes from the validated field');
  assert.ok(uiSource.indexOf("loading = 'lazy'") !== -1, 'the cover is lazy');
  assert.ok(uiSource.indexOf("referrerPolicy = 'no-referrer'") !== -1, 'the cover is no-referrer');
  assert.ok(logicSource.indexOf("imagePrefix: 'https://covers.openlibrary.org/b/id/'") !== -1,
    'the only produced cover prefix lives on the provider host');
  assert.ok(logicSource.indexOf('parsesCoverUrl') !== -1,
    'the cover URL is built locally, never accepted from the API');
});

test('the openlibrary modules are registered in the required node test list', () => {
  const lines = requiredList.split('\n').map((line) => line.trim());
  for (const name of ['tests/openlibrary-logic.test.js', 'tests/openlibrary-ui.test.js', 'tests/openlibrary-contract.test.js']) {
    assert.ok(lines.indexOf(name) !== -1, name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt');
  }
});

test('the openlibrary scripts are wired into index.html right after the yugioh card', () => {
  const logicTag = '<script src="openlibrary-logic.js" defer></script>';
  const uiTag = '<script src="openlibrary-ui.js" defer></script>';
  assert.ok(indexSource.indexOf(logicTag) !== -1, 'the openlibrary logic tag is present');
  assert.ok(indexSource.indexOf(uiTag) !== -1, 'the openlibrary ui tag is present');
  const yugiohUiTag = '<script src="yugioh-ui.js" defer></script>';
  const anchorPosition = indexSource.indexOf(yugiohUiTag);
  const logicPosition = indexSource.indexOf(logicTag);
  const uiPosition = indexSource.indexOf(uiTag);
  assert.ok(anchorPosition !== -1, 'the yugioh-ui tag is still present');
  assert.ok(logicPosition === anchorPosition + yugiohUiTag.length + 1,
    'the openlibrary logic tag follows the yugioh ui tag immediately');
  assert.ok(uiPosition === logicPosition + logicTag.length + 1,
    'the openlibrary ui tag follows the openlibrary logic tag immediately');
  assert.equal(indexSource.split(logicTag).length - 1, 1, 'no duplicated logic tag');
  assert.equal(indexSource.split(uiTag).length - 1, 1, 'no duplicated ui tag');
});

test('the openlibrary card id is unique across the prototype', () => {
  assert.equal(ui.CARD_ID, 'openlibrary-card');
  assert.ok(indexSource.indexOf('openlibrary-card') === -1,
    'the card mounts from the ui module, not from static index.html markup');
  assert.ok(uiSource.indexOf('openlibrary-card') !== -1, 'the ui module owns the card id');
});

test('the openlibrary fetch is bounded, timed and abortable', () => {
  assert.ok(logicSource.indexOf('AbortController') !== -1, 'an abort controller guards the request');
  assert.ok(logicSource.indexOf('clearTimeout') !== -1, 'the timeout timer is always cleared');
  assert.ok(logicSource.indexOf('readBoundedText') !== -1, 'the response is read through the bounded reader');
  assert.ok(logicSource.indexOf('maxPayloadBytes: 256 * 1024') !== -1, 'the payload cap is 256 KB');
  assert.ok(uiSource.indexOf('busy') !== -1, 'the ui has a concurrency guard');
});

test('the openlibrary modules carry the honest provenance comment', () => {
  assert.ok(logicSource.indexOf('openlibrary.org') !== -1, 'the API host is named in the logic module');
  assert.ok(logicSource.indexOf('no API key') !== -1, 'the card declares that it needs no key');
  assert.ok(uiSource.indexOf('Nothing is saved') !== -1 || uiSource.indexOf('nothing is saved') !== -1,
    'the ui module states the stateless promise');
});
