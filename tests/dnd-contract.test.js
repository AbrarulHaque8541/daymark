'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let dnd;
if (typeof require === 'function') {
  dnd = require('../dnd-logic.js');
}
if (!dnd) dnd = globalThis.DaymarkDnd;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'dnd-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'dnd-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the dnd module pins the keyless HTTPS D&D 5e SRD endpoint', () => {
  assert.equal(dnd.endpoint, 'https://www.dnd5eapi.co/api/spells');
  assert.equal(dnd.detailPrefix, 'https://www.dnd5eapi.co/api/spells/');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in dnd-logic.js');
  assert.equal(dnd.sourcePageUrl, 'https://www.dnd5eapi.co/');
});

test('the dnd module exports the documented pure surface', () => {
  for (const name of ['parsesCatalogue', 'picksSpellIndex', 'parsesSpell', 'classifiesError', 'fetchesSpell']) {
    assert.equal(typeof dnd[name], 'function', name + ' must be a function');
  }
  assert.equal(dnd.maxPayloadBytes, 256 * 1024);
  assert.equal(dnd.defaultTimeoutMs, 10000);
});

test('the dnd modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the dnd modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the dnd modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the dnd modules');
  }
});

test('the dnd card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in dnd-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in dnd-logic.js');
});

test('the dnd request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in dnd-logic.js: the request URLs are pinned constants');
  assert.equal(dnd.endpoint, 'https://www.dnd5eapi.co/api/spells');
  const foreign = { index: 'fireball', name: 'Fireball', level: 3 };
  assert.doesNotThrow(() => dnd.parsesSpell(foreign, 'fireball'),
    'the detail parser validates the echoed index, not any host string');
  assert.throws(() => dnd.parsesSpell(foreign, 'acid-arrow'), /malformed/,
    'a detail payload for a different index is refused');
});

test('the dnd caps stay honest and bounded', () => {
  assert.equal(dnd.maxPayloadBytes, 256 * 1024);
  assert.equal(dnd.defaultTimeoutMs, 10000);
  assert.equal(dnd.maxCatalogueEntries, 1000);
  assert.equal(dnd.maxIndexChars, 60);
  assert.equal(dnd.maxNameChars, 120);
  assert.equal(dnd.maxLevel, 9);
  assert.equal(dnd.maxParagraphChars, 1500);
});

test('the dnd request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the dnd card is text-only and links stay pinned to the SRD host', () => {
  assert.ok(uiSource.indexOf("createElement('img')") === -1,
    'the codex card renders no image element');
  assert.ok(uiSource.indexOf("'noopener noreferrer'") !== -1, 'the source link is noopener');
  assert.ok(logicSource.indexOf('https://www.dnd5eapi.co/') !== -1,
    'source links pin the dnd5eapi host');
  assert.ok(uiSource.indexOf('spell.sourceUrl') !== -1,
    'the rendered link uses the pinned sourceUrl from the logic module');
  assert.ok(logicSource.indexOf('detailPrefix') !== -1,
    'the detail URL is built only from the pinned prefix plus a validated index');
});

test('the dnd test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/dnd-logic.test.js',
    'tests/dnd-ui.test.js',
    'tests/dnd-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both dnd modules after the meme spotlight card', () => {
  const logicTag = '<script src="dnd-logic.js" defer></script>';
  const uiTag = '<script src="dnd-ui.js" defer></script>';
  const memeUiTag = '<script src="meme-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const memeUiAt = indexSource.indexOf(memeUiTag);
  assert.ok(memeUiAt !== -1, 'meme-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'dnd-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'dnd-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate dnd-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate dnd-ui tag');
  assert.ok(logicAt > memeUiAt, 'dnd tags come after the meme spotlight tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'dnd-ui tag follows dnd-logic directly');
});
