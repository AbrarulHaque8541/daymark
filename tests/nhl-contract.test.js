'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let nhl;
if (typeof require === 'function') {
  nhl = require('../nhl-logic.js');
}
if (!nhl) nhl = globalThis.DaymarkNhl;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'nhl-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'nhl-ui.js'), 'utf8');
const requiredList = fs.readFileSync(
  path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'
);
const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('the nhl module pins the keyless HTTPS NHL stats endpoint', () => {
  assert.equal(nhl.endpoint, 'https://api-web.nhle.com');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in nhl-logic.js');
  assert.equal(nhl.scoreboardPath, '/v1/score/now');
  assert.equal(nhl.sourcePageUrl, 'https://www.nhl.com/scores');
});

test('the nhl module exports the documented pure surface', () => {
  for (const name of ['buildsScoreboardUrl', 'parsesScoreboard', 'classifiesError', 'fetchesScoreboard']) {
    assert.equal(typeof nhl[name], 'function', name + ' must be a function');
  }
  assert.equal(nhl.maxPayloadBytes, 256 * 1024);
  assert.equal(nhl.defaultTimeoutMs, 10000);
});

test('the nhl modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the nhl modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the nhl modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the nhl modules');
  }
});

test('the nhl card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in nhl-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in nhl-logic.js');
});

test('the nhl request carries no user input at all', () => {
  assert.ok(logicSource.indexOf('encodeURIComponent') === -1,
    'no encodeURIComponent in nhl-logic.js: the URL is a pinned constant');
  assert.equal(nhl.buildsScoreboardUrl(), 'https://api-web.nhle.com/v1/score/now',
    'the URL builder takes no arguments and returns the pinned URL');
});

test('the nhl caps stay honest and bounded', () => {
  assert.equal(nhl.maxGames, 32);
  assert.equal(nhl.maxShownGames, 12);
  assert.equal(nhl.maxPayloadBytes, 256 * 1024);
  assert.equal(nhl.defaultTimeoutMs, 10000);
});

test('the nhl request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('every rendered link and logo is pinned to NHL-owned hosts', () => {
  assert.ok(logicSource.indexOf('https://www.nhl.com') !== -1, 'game center links pin the nhl.com host');
  assert.ok(logicSource.indexOf('https://assets.nhle.com/logos/') !== -1, 'logos pin the assets.nhle.com host');
  const parsed = nhl.parsesScoreboard({
    currentDate: '2026-12-18',
    games: [{
      id: 2026020560, season: 20262027, gameType: 2, gameDate: '2026-12-18',
      startTimeUTC: '2026-12-18T18:00:00Z', gameState: 'OFF',
      awayTeam: { id: 16, name: { default: 'Blackhawks' }, abbrev: 'CHI', score: 5 },
      homeTeam: { id: 9, name: { default: 'Senators' }, abbrev: 'OTT', score: 1 },
      gameCenterLink: '//evil.example.com/gamecenter'
    }]
  });
  assert.equal(parsed.games[0].gameCenterLink, null,
    'a non-slash-prefixed game center link is refused');
});

test('the nhl test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  for (const name of [
    'tests/nhl-logic.test.js',
    'tests/nhl-ui.test.js',
    'tests/nhl-contract.test.js'
  ]) {
    assert.ok(
      requiredList.split('\n').indexOf(name) !== -1,
      name + ' must be listed in REQUIRED_NODE_TEST_FILES.txt'
    );
  }
});

test('index.html loads both nhl modules after the daily verse card', () => {
  const logicTag = '<script src="nhl-logic.js" defer></script>';
  const uiTag = '<script src="nhl-ui.js" defer></script>';
  const verseUiTag = '<script src="verse-ui.js" defer></script>';
  const logicAt = indexSource.indexOf(logicTag);
  const uiAt = indexSource.indexOf(uiTag);
  const verseUiAt = indexSource.indexOf(verseUiTag);
  assert.ok(verseUiAt !== -1, 'verse-ui.js defer tag must exist');
  assert.ok(logicAt !== -1, 'nhl-logic.js defer tag must exist exactly once');
  assert.ok(uiAt !== -1, 'nhl-ui.js defer tag must exist exactly once');
  assert.equal(indexSource.indexOf(logicTag, logicAt + 1), -1, 'no duplicate nhl-logic tag');
  assert.equal(indexSource.indexOf(uiTag, uiAt + 1), -1, 'no duplicate nhl-ui tag');
  assert.ok(logicAt > verseUiAt, 'nhl tags come after the daily verse card tags');
  assert.equal(uiAt, logicAt + logicTag.length + 1, 'nhl-ui tag follows nhl-logic directly');
});
