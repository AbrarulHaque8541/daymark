'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let meme;
if (typeof require === 'function') {
  meme = require('../meme-logic.js');
}
if (!meme) meme = globalThis.DaymarkMeme;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'meme-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'meme-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the meme module pins the keyless HTTPS imgflip endpoint', () => {
  assert.equal(meme.endpoint, 'https://api.imgflip.com/get_memes');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in meme-logic.js');
  assert.equal(meme.imagePrefix, 'https://i.imgflip.com/');
});

test('the meme module exports the documented pure surface', () => {
  for (const name of ['parsesMemes', 'picksMeme', 'classifiesError', 'fetchesMeme']) {
    assert.equal(typeof meme[name], 'function', name + ' must be a function');
  }
  assert.equal(meme.maxPayloadBytes, 256 * 1024);
  assert.equal(meme.defaultTimeoutMs, 10000);
});

test('the meme modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the meme modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the meme modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the meme modules');
  }
});

test('the meme card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in meme-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in meme-logic.js');
});

test('the meme request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in meme-logic.js: the request URL is a pinned constant');
  assert.equal(meme.endpoint, 'https://api.imgflip.com/get_memes');
  const foreign = { success: true, data: { memes: [{
    id: '181913649', name: 'Drake Hotline Bling', url: 'https://cdn.example.com/x.jpg',
    width: 100, height: 100 }] } };
  assert.throws(() => meme.parsesMemes(foreign), /malformed/,
    'foreign image hosts are refused before any image can render');
});

test('the meme caps stay honest and bounded', () => {
  assert.equal(meme.maxPayloadBytes, 256 * 1024);
  assert.equal(meme.defaultTimeoutMs, 10000);
  assert.equal(meme.maxEntries, 100);
  assert.equal(meme.maxNameChars, 120);
  assert.equal(meme.maxImageLinkChars, 300);
  assert.equal(meme.maxDimension, 10000);
});

test('the meme request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the rendered image is pinned to the imgflip image host', () => {
  assert.ok(uiSource.indexOf("'loading', 'lazy'") !== -1, 'the image renders lazily');
  assert.ok(uiSource.indexOf("'referrerpolicy', 'no-referrer'") !== -1,
    'the image renders with no referrer');
  assert.ok(logicSource.indexOf('https://i.imgflip.com/') !== -1,
    'image links pin the i.imgflip.com host');
  assert.ok(logicSource.indexOf('https://imgflip.com/') !== -1,
    'source links pin the imgflip.com host');
});

test('the meme test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/meme-logic.test.js',
    'tests/meme-ui.test.js',
    'tests/meme-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both meme modules after the Earth spotlight card', () => {
  const logicTag = '<script src="meme-logic.js" defer></script>';
  const uiTag = '<script src="meme-ui.js" defer></script>';
  const epicUiTag = '<script src="epic-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const epicUiAt = indexSource.indexOf(epicUiTag);
  assert.ok(epicUiAt !== -1, 'epic-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'meme-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'meme-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate meme-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate meme-ui tag');
  assert.ok(logicAt > epicUiAt, 'meme tags come after the Earth spotlight tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'meme-ui tag follows meme-logic directly');
});
