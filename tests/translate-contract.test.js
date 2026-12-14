'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let translate;
if (typeof require === 'function') {
  translate = require('../translate-logic.js');
}
if (!translate) translate = globalThis.DaymarkTranslate;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'translate-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'translate-ui.js'), 'utf8');

test('the translate module pins the keyless HTTPS MyMemory endpoint', () => {
  assert.equal(translate.endpoint, 'https://api.mymemory.translated.net/get');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in translate-logic.js');
  assert.ok(translate.docUrl.indexOf('https://mymemory.translated.net/') === 0, 'the doc link must stay on the MyMemory host');
});

test('the translate module exports the documented pure surface', () => {
  for (const name of ['validatesSource', 'buildsQueryUrl', 'parsesTranslation', 'classifiesError', 'fetchesTranslation']) {
    assert.equal(typeof translate[name], 'function', name + ' must be a function');
  }
  assert.equal(translate.maxPayloadBytes, 256 * 1024);
  assert.equal(translate.defaultTimeoutMs, 10000);
});

test('the translate modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the translate modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the translate modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the translate modules');
  }
});

test('the card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in translate-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in translate-logic.js');
});

test('the caps stay honest and bounded', () => {
  assert.equal(translate.maxSourceChars, 300);
  assert.equal(translate.maxTranslationChars, 2000);
  assert.equal(translate.maxTranslationDisplay, 1000);
  assert.ok(Array.isArray(translate.langPairs) && translate.langPairs.length >= 4 && translate.langPairs.length <= 16);
});

test('the request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('source phrases are validated before any URL is built', () => {
  assert.throws(() => translate.buildsQueryUrl('   ', 0), /phrase/, 'an empty phrase never builds URLs');
  assert.throws(() => translate.buildsQueryUrl('x'.repeat(301), 0), /phrase/, 'over-long phrases never build URLs');
  const url = translate.buildsQueryUrl('hello world', 1);
  assert.ok(url.indexOf('https://api.mymemory.translated.net/get?') === 0, 'the endpoint is pinned');
  assert.ok(url.indexOf('langpair=en%7Cfr') !== -1, 'only curated pair codes are sent');
});

test('a spent quota never renders a translation', () => {
  assert.throws(() => translate.parsesTranslation({
    responseData: { translatedText: 'hola', match: 0.5 },
    quotaFinished: true,
    responseStatus: 200,
    responseDetails: '',
    matches: []
  }), /quota/);
});

test('the tests and wiring are registered in the repo', () => {
  const required = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  for (const name of ['tests/translate-logic.test.js', 'tests/translate-ui.test.js', 'tests/translate-contract.test.js']) {
    assert.ok(required.split('\n').indexOf(name) !== -1, name + ' must be registered in REQUIRED_NODE_TEST_FILES.txt');
  }
  const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(indexSource.split('translate-logic.js').length - 1, 1, 'exactly one translate-logic.js script tag');
  assert.equal(indexSource.split('translate-ui.js').length - 1, 1, 'exactly one translate-ui.js script tag');
});
