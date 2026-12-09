'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ghibli = require('../ghibli-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'ghibli-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'ghibli-ui.js'), 'utf8');

test('the ghibli module pins the keyless HTTPS Ghibli endpoint', () => {
  assert.equal(ghibli.endpoint, 'https://ghibliapi.vercel.app/films');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in ghibli-logic.js');
});

test('the ghibli module exports the documented pure surface', () => {
  for (const name of ['parsesFilms', 'picksRandomFilm', 'classifiesError', 'fetchesFilms']) {
    assert.equal(typeof ghibli[name], 'function', name + ' must be a function');
  }
  assert.equal(ghibli.maxPayloadBytes, 256 * 1024);
  assert.equal(ghibli.defaultTimeoutMs, 10000);
});

test('the ghibli modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.doesNotMatch(source, /localStorage/);
    assert.doesNotMatch(source, /sessionStorage/);
    assert.doesNotMatch(source, /indexedDB/);
  }
});

test('the ghibli card wires nothing at import time in the logic module', () => {
  assert.doesNotMatch(logicSource, /document\./);
  assert.doesNotMatch(logicSource, /window\./);
});

test('the ghibli caps stay honest and bounded', () => {
  assert.equal(ghibli.maxFilms, 60);
  assert.equal(ghibli.maxTitleChars, 200);
  assert.equal(ghibli.maxNameChars, 120);
  assert.equal(ghibli.maxDescriptionChars, 400);
  assert.equal(ghibli.maxLinkChars, 300);
  assert.equal(ghibli.maxImageChars, 300);
});

test('the ghibli request is privacy-safe by construction', () => {
  assert.match(logicSource, /cache: 'no-store'/);
  assert.match(logicSource, /credentials: 'omit'/);
  assert.match(logicSource, /referrerPolicy: 'no-referrer'/);
  assert.match(logicSource, /redirect: 'error'/);
  assert.match(logicSource, /'Accept': 'application\/json'/);
});

test('the ghibli poster images stay pinned to the TMDB image host', () => {
  assert.equal(ghibli.imagePrefix, 'https://image.tmdb.org/');
  assert.match(uiSource, /referrerpolicy/);
});
