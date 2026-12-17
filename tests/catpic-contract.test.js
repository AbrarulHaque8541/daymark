'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let catpic;
if (typeof require === 'function') {
  catpic = require('../catpic-logic.js');
}
if (!catpic) catpic = globalThis.DaymarkCatPic;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'catpic-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'catpic-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the catpic module pins the keyless HTTPS TheCatAPI endpoint', () => {
  assert.equal(catpic.endpoint, 'https://api.thecatapi.com/v1/images/search');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in catpic-logic.js');
  assert.equal(catpic.imagePrefix, 'https://cdn2.thecatapi.com/images/');
});

test('the catpic module exports the documented pure surface', () => {
  for (const name of ['buildsPictureUrl', 'parsesCatPic', 'classifiesError', 'fetchesCatPicture']) {
    assert.equal(typeof catpic[name], 'function', name + ' must be a function');
  }
  assert.equal(catpic.maxPayloadBytes, 256 * 1024);
  assert.equal(catpic.defaultTimeoutMs, 10000);
});

test('the catpic modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the catpic modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the catpic modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the catpic modules');
  }
});

test('the catpic card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in catpic-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in catpic-logic.js');
});

test('the catpic caps stay honest and bounded', () => {
  assert.equal(catpic.maxIdChars, 20);
  assert.equal(catpic.maxImageLinkChars, 300);
  assert.equal(catpic.maxDimension, 10000);
  assert.equal(catpic.maxPayloadBytes, 256 * 1024);
  assert.equal(catpic.defaultTimeoutMs, 10000);
});

test('the catpic request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('no user text can ever reach the endpoint', () => {
  assert.equal(catpic.buildsPictureUrl(), catpic.endpoint, 'the URL is a pinned constant');
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no user text is ever encoded into the request, because there is no text input');
});

test('image URLs are pinned to the TheCatAPI CDN with an allowed extension', () => {
  assert.ok(logicSource.indexOf('api.imagePrefix') !== -1, 'images must be pinned to the TheCatAPI CDN');
  for (const ext of catpic.allowedExtensions) {
    const parsed = catpic.parsesCatPic([{ id: 'eh3', url: 'https://cdn2.thecatapi.com/images/eh3.' + ext }]);
    assert.equal(parsed.extension, ext);
  }
  assert.throws(() => catpic.parsesCatPic([{ id: 'eh3', url: 'https://evil.example.com/eh3.jpg' }]), /malformed/);
});

test('the catpic test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/catpic-logic.test.js',
    'tests/catpic-ui.test.js',
    'tests/catpic-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both catpic modules after the museum art card', () => {
  const logicTag = '<script src="catpic-logic.js" defer></script>';
  const uiTag = '<script src="catpic-ui.js" defer></script>';
  const cmaUiTag = '<script src="cma-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const cmaUiAt = indexSource.indexOf(cmaUiTag);
  assert.ok(cmaUiAt !== -1, 'cma-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'catpic-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'catpic-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate catpic-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate catpic-ui tag');
  assert.ok(logicAt > cmaUiAt, 'catpic tags come after the museum art card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'catpic-ui tag follows catpic-logic directly');
});
