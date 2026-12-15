'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const chess = require('../chess-logic.js');

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'chess-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'chess-ui.js'), 'utf8');

test('the chess module pins the keyless HTTPS Lichess endpoint', () => {
  assert.equal(chess.CHESS_ENDPOINT, 'https://lichess.org/api/puzzle/daily');
  assert.equal(chess.TRAINING_BASE, 'https://lichess.org/training/');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in chess-logic.js');
});

test('the chess module exports the documented pure surface', () => {
  for (const name of [
    'isValidGameId', 'isValidPuzzleId', 'isValidFen', 'isValidUciMove', 'isValidTheme',
    'parseChess', 'classifyChessError', 'fetchJson', 'fetchChess', 'capText'
  ]) {
    assert.equal(typeof chess[name], 'function', name + ' must be a function');
  }
  assert.equal(chess.MAX_JSON_BYTES, 256 * 1024);
  assert.equal(chess.DEFAULT_TIMEOUT_MS, 10000);
});

test('the chess modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.doesNotMatch(source, /localStorage/);
    assert.doesNotMatch(source, /sessionStorage/);
    assert.doesNotMatch(source, /indexedDB/);
  }
});

test('the chess card wires nothing at import time in the logic module', () => {
  assert.doesNotMatch(logicSource, /document\./);
  assert.doesNotMatch(logicSource, /window\./);
});

test('the chess caps stay honest and bounded', () => {
  assert.equal(chess.MAX_FEN_CHARS, 100);
  assert.equal(chess.MAX_RATING, 5000);
  assert.equal(chess.MAX_SOLUTION_MOVES, 20);
  assert.equal(chess.MAX_THEMES, 16);
  assert.equal(chess.MAX_THEME_CHARS, 40);
  assert.equal(chess.MAX_LINK_CHARS, 300);
});

test('the chess request is privacy-safe by construction', () => {
  assert.match(logicSource, /cache: 'no-store'/);
  assert.match(logicSource, /credentials: 'omit'/);
  assert.match(logicSource, /referrerPolicy: 'no-referrer'/);
  assert.match(logicSource, /redirect: 'error'/);
  assert.match(logicSource, /Accept'\] = |'Accept': 'application\/json'/);
});
