'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let verse;
if (typeof require === 'function') {
  verse = require('../verse-logic.js');
}
if (!verse) verse = globalThis.DaymarkVerse;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'verse-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'verse-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the verse module pins the keyless HTTPS bible-api.com endpoint', () => {
  assert.equal(verse.endpoint, 'https://bible-api.com');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in verse-logic.js');
  assert.equal(verse.translationTail, '?translation=');
});

test('the verse module exports the documented pure surface', () => {
  for (const name of ['sanitizesQuery', 'buildsVerseUrl', 'parsesPassage', 'classifiesError', 'fetchesPassage']) {
    assert.equal(typeof verse[name], 'function', name + ' must be a function');
  }
  assert.equal(verse.maxPayloadBytes, 256 * 1024);
  assert.equal(verse.defaultTimeoutMs, 10000);
});

test('the verse modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the verse modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the verse modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the verse modules');
  }
});

test('the verse card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in verse-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in verse-logic.js');
});

test('the verse caps stay honest and bounded', () => {
  assert.equal(verse.maxQueryChars, 60);
  assert.equal(verse.maxVerses, 20);
  assert.equal(verse.maxPayloadBytes, 256 * 1024);
  assert.equal(verse.defaultTimeoutMs, 10000);
});

test('the verse translation list is a pinned public-domain whitelist', () => {
  assert.deepEqual(verse.translations.map((t) => t.id), ['web', 'kjv', 'bbe']);
  assert.ok(logicSource.indexOf('isWhitelistedTranslation') !== -1,
    'the URL builder must check the whitelist before building the request');
});

test('the verse request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('every verse URL is built from the pinned host plus encoded text only', () => {
  assert.ok(logicSource.indexOf('api.endpoint') !== -1, 'the URL must start from the pinned endpoint');
  assert.ok(logicSource.indexOf('encodeURIComponent') !== -1, 'the reference must be percent-encoded');
  const parsed = verse.parsesPassage({
    reference: 'John 3:16',
    verses: [{ book_id: 'JHN', book_name: 'John', chapter: 3, verse: 16, text: 'For God so loved the world.' }],
    translation_id: 'web',
    translation_name: 'World English Bible'
  });
  assert.equal(parsed.verses.length, 1);
  assert.throws(() => verse.buildsVerseUrl('john 3:16', 'https://evil.example.com'), /not recognized/,
    'a non-whitelisted translation id can never reach the URL');
});

test('the verse test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/verse-logic.test.js',
    'tests/verse-ui.test.js',
    'tests/verse-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both verse modules after the album spotlight card', () => {
  const logicTag = '<script src="verse-logic.js" defer></script>';
  const uiTag = '<script src="verse-ui.js" defer></script>';
  const musicUiTag = '<script src="music-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const musicUiAt = indexSource.indexOf(musicUiTag);
  assert.ok(musicUiAt !== -1, 'music-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'verse-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'verse-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate verse-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate verse-ui tag');
  assert.ok(logicAt > musicUiAt, 'verse tags come after the album spotlight card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'verse-ui tag follows verse-logic directly');
});
