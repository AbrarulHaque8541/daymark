'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const postal = require('../postal-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'postal-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'postal-ui.js'), 'utf8');

test('the postal module pins the keyless HTTPS Zippopotam endpoint', () => {
  assert.equal(postal.POSTAL_ENDPOINT, 'https://api.zippopotam.us/');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in postal-logic.js');
});

test('the postal module exports the documented pure surface', () => {
  for (const name of [
    'normalizeCountryCode', 'normalizePostalCode', 'normalizeCountryOrDefault',
    'describeCountryCode', 'buildPostalUrl', 'capText', 'roundTo', 'parseCoordinate',
    'parsePostal', 'classifyPostalError', 'fetchJson', 'fetchPostal'
  ]) {
    assert.equal(typeof postal[name], 'function', name + ' must be a function');
  }
  assert.equal(postal.DEFAULT_COUNTRY, 'in');
  assert.ok(Array.isArray(postal.SUPPORTED_COUNTRIES) && postal.SUPPORTED_COUNTRIES.length >= 8);
  assert.equal(postal.MAX_JSON_BYTES, 256 * 1024);
  assert.equal(postal.DEFAULT_TIMEOUT_MS, 10000);
});

test('the postal modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.doesNotMatch(source, /localStorage/);
    assert.doesNotMatch(source, /sessionStorage/);
    assert.doesNotMatch(source, /indexedDB/);
  }
});

test('the postal card wires nothing at import time in the logic module', () => {
  assert.doesNotMatch(logicSource, /document\./);
  assert.doesNotMatch(logicSource, /window\./);
});

test('the postal caps stay honest and bounded', () => {
  assert.equal(postal.MAX_PLACES, 5);
  assert.equal(postal.MAX_PLACE_RECORDS, 200);
  assert.equal(postal.MIN_POSTAL_CHARS, 2);
  assert.equal(postal.MAX_POSTAL_CHARS, 10);
  assert.equal(postal.MAX_PLACE_NAME_CHARS, 120);
  assert.equal(postal.MAX_STATE_CHARS, 60);
  assert.equal(postal.MAX_COUNTRY_CHARS, 80);
});
