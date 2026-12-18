'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let music;
if (typeof require === 'function') {
  music = require('../music-logic.js');
}
if (!music) music = globalThis.DaymarkMusic;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'music-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'music-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the music module pins the keyless HTTPS iTunes Search endpoint', () => {
  assert.equal(music.endpoint, 'https://itunes.apple.com/search');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in music-logic.js');
  assert.ok(logicSource.indexOf('explicit=No') !== -1, 'the family-safe filter must be part of the request');
  assert.equal(music.searchTail, '&entity=album&explicit=No&limit=24');
});

test('the music module exports the documented pure surface', () => {
  for (const name of ['sanitizesQuery', 'buildsAlbumSearchUrl', 'parsesAlbums', 'classifiesError', 'fetchesAlbums']) {
    assert.equal(typeof music[name], 'function', name + ' must be a function');
  }
  assert.equal(music.maxPayloadBytes, 256 * 1024);
  assert.equal(music.defaultTimeoutMs, 10000);
});

test('the music modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the music modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the music modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the music modules');
  }
});

test('the music card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in music-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in music-logic.js');
});

test('the music caps stay honest and bounded', () => {
  assert.equal(music.maxQueryChars, 60);
  assert.equal(music.maxResults, 24);
  assert.equal(music.maxShown, 10);
  assert.equal(music.maxLinkChars, 300);
  assert.equal(music.maxPayloadBytes, 256 * 1024);
  assert.equal(music.defaultTimeoutMs, 10000);
});

test('the music request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('every album link and artwork URL is pinned to the Apple hosts', () => {
  assert.ok(logicSource.indexOf('api.linkPrefix') !== -1, 'links must be pinned to music.apple.com');
  assert.ok(logicSource.indexOf('api.artworkPrefix') !== -1, 'artwork must be pinned to mzstatic');
  const parsed = music.parsesAlbums({
    resultCount: 1,
    results: [{
      wrapperType: 'collection',
      collectionType: 'Album',
      collectionId: 1,
      artistName: 'A',
      collectionName: 'B',
      collectionViewUrl: 'https://music.apple.com/us/album/b/1?uo=4',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg',
      collectionExplicitness: 'notExplicit'
    }]
  });
  assert.equal(parsed.albums.length, 1);
  const dirty = music.parsesAlbums({
    resultCount: 1,
    results: [{
      wrapperType: 'collection',
      collectionType: 'Album',
      collectionId: 1,
      artistName: 'A',
      collectionName: 'B',
      collectionViewUrl: 'https://music.apple.com/us/album/b/1?uo=4',
      artworkUrl100: 'https://evil.example.com/art.jpg',
      collectionExplicitness: 'notExplicit'
    }]
  });
  assert.equal(dirty.albums.length, 0, 'a non-Apple artwork URL is dropped, not rendered');
  assert.equal(dirty.dropped, 1);
});

test('explicit results are refused on-device even if the API sent them', () => {
  const parsed = music.parsesAlbums({
    resultCount: 1,
    results: [{
      wrapperType: 'collection',
      collectionType: 'Album',
      collectionId: 1,
      artistName: 'A',
      collectionName: 'B',
      collectionViewUrl: 'https://music.apple.com/us/album/b/1?uo=4',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg',
      collectionExplicitness: 'explicit'
    }]
  });
  assert.equal(parsed.albums.length, 0);
  assert.equal(parsed.dropped, 1);
});

test('the music test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/music-logic.test.js',
    'tests/music-ui.test.js',
    'tests/music-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both music modules after the cat picture card', () => {
  const logicTag = '<script src="music-logic.js" defer></script>';
  const uiTag = '<script src="music-ui.js" defer></script>';
  const catpicUiTag = '<script src="catpic-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const catpicUiAt = indexSource.indexOf(catpicUiTag);
  assert.ok(catpicUiAt !== -1, 'catpic-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'music-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'music-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate music-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate music-ui tag');
  assert.ok(logicAt > catpicUiAt, 'music tags come after the cat picture card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'music-ui tag follows music-logic directly');
});
