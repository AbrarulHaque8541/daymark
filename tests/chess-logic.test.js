'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const chess = require('../chess-logic.js');

const VALID_FEN = '5k2/R2B4/1R1p4/3Pp3/4bp2/3r4/P4Pr1/5K2 b - - 0 1';
const VALID_SOLUTION = ['g2g1', 'f1g1', 'd3d1', 'g1h2', 'd1h1'];

function validPayload() {
  return {
    game: {
      id: 'lVdZ7Ji4',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      clock: '3+0',
      pgn: 'd4 Nf6 Nf3 g6'
    },
    puzzle: {
      id: 'DNaRN',
      rating: 2044,
      plays: 16310,
      solution: VALID_SOLUTION,
      themes: ['endgame', 'mateIn3', 'sacrifice'],
      fen: VALID_FEN,
      lastMove: 'b2b6',
      initialPly: 84
    }
  };
}

test('parseChess accepts the documented Lichess daily envelope', () => {
  const parsed = chess.parseChess(validPayload());
  assert.equal(parsed.puzzleId, 'DNaRN');
  assert.equal(parsed.gameId, 'lVdZ7Ji4');
  assert.equal(parsed.fen, VALID_FEN);
  assert.equal(parsed.rating, 2044);
  assert.equal(parsed.plays, 16310);
  assert.deepEqual(parsed.themes, ['endgame', 'mateIn3', 'sacrifice']);
  assert.equal(parsed.lastMove, 'b2b6');
  assert.equal(parsed.perfName, 'Blitz');
  assert.equal(parsed.clock, '3+0');
  assert.equal(parsed.link, 'https://lichess.org/training/DNaRN');
});

test('parseChess rejects non-object, array, and missing-half envelopes', () => {
  assert.throws(() => chess.parseChess(null), /malformed/);
  assert.throws(() => chess.parseChess([]), /malformed/);
  assert.throws(() => chess.parseChess({ game: {} }), /malformed/);
  const payload = validPayload();
  delete payload.puzzle;
  assert.throws(() => chess.parseChess(payload), /malformed/);
});

test('parseChess rejects dirty or missing game ids', () => {
  const dirty = validPayload();
  dirty.game.id = 'bad id!';
  assert.throws(() => chess.parseChess(dirty), /malformed/);
  const short = validPayload();
  short.game.id = 'ab';
  assert.throws(() => chess.parseChess(short), /malformed/);
  const missing = validPayload();
  delete missing.game.id;
  assert.throws(() => chess.parseChess(missing), /malformed/);
});

test('parseChess rejects dirty or missing puzzle ids', () => {
  const dirty = validPayload();
  dirty.puzzle.id = 'has space';
  assert.throws(() => chess.parseChess(dirty), /malformed/);
  const missing = validPayload();
  delete missing.puzzle.id;
  assert.throws(() => chess.parseChess(missing), /malformed/);
});

test('parseChess rejects malformed FEN strings', () => {
  for (const fen of ['', 'not a fen', '8/8/8/8/8/8/8/8 w - - 0 1', VALID_FEN + ' extra']) {
    const payload = validPayload();
    payload.puzzle.fen = fen;
    assert.throws(() => chess.parseChess(payload), /malformed/, 'fen: ' + fen);
  }
});

test('a board-only FEN without pieces is rejected', () => {
  const payload = validPayload();
  payload.puzzle.fen = '8/8/8/8/8/8/8/8 w - - 0 1';
  assert.throws(() => chess.parseChess(payload), /malformed/);
});

test('parseChess rejects out-of-range ratings and negative or fractional plays', () => {
  const high = validPayload();
  high.puzzle.rating = chess.MAX_RATING + 1;
  assert.throws(() => chess.parseChess(high), /malformed/);
  const negative = validPayload();
  negative.puzzle.plays = -1;
  assert.throws(() => chess.parseChess(negative), /malformed/);
  const fractional = validPayload();
  fractional.puzzle.plays = 1.5;
  assert.throws(() => chess.parseChess(fractional), /malformed/);
});

test('parseChess rejects solution arrays that are dirty, too short, or too long', () => {
  const short = validPayload();
  short.puzzle.solution = ['e2e4'];
  assert.throws(() => chess.parseChess(short), /malformed/);
  const dirty = validPayload();
  dirty.puzzle.solution = ['e2e4', 'not-a-move'];
  assert.throws(() => chess.parseChess(dirty), /malformed/);
  const long = validPayload();
  long.puzzle.solution = [];
  for (let i = 0; i <= chess.MAX_SOLUTION_MOVES; i += 1) long.puzzle.solution.push('e2e4');
  assert.throws(() => chess.parseChess(long), /malformed/);
  const missing = validPayload();
  delete missing.puzzle.solution;
  assert.throws(() => chess.parseChess(missing), /malformed/);
});

test('parseChess rejects dirty theme lists and accepts an absent theme list', () => {
  const dirty = validPayload();
  dirty.puzzle.themes = ['endgame', 'has space'];
  assert.throws(() => chess.parseChess(dirty), /malformed/);
  const tooMany = validPayload();
  tooMany.puzzle.themes = [];
  for (let i = 0; i <= chess.MAX_THEMES; i += 1) tooMany.puzzle.themes.push('theme' + i);
  assert.throws(() => chess.parseChess(tooMany), /malformed/);
  const absent = validPayload();
  delete absent.puzzle.themes;
  assert.equal(chess.parseChess(absent).themes.length, 0);
});

test('an unparsable lastMove is dropped, not fatal', () => {
  const payload = validPayload();
  payload.puzzle.lastMove = 'x9x9';
  const parsed = chess.parseChess(payload);
  assert.equal(parsed.lastMove, null);
});

test('isValidUciMove accepts only well-formed coordinate moves', () => {
  assert.equal(chess.isValidUciMove('e2e4'), true);
  assert.equal(chess.isValidUciMove('g7g8q'), true);
  assert.equal(chess.isValidUciMove('e2e9'), false);
  assert.equal(chess.isValidUciMove('i2i4'), false);
  assert.equal(chess.isValidUciMove('e2e4x'), false);
  assert.equal(chess.isValidUciMove(''), false);
  assert.equal(chess.isValidUciMove(42), false);
});

test('fetchChess returns a display record without ever exposing the solution', () => {
  const calls = [];
  const response = () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    body: {
      getReader() {
        let given = JSON.stringify(validPayload());
        return {
          releaseLock() {},
          async read() {
            if (given === null) return { done: true };
            const chunk = given;
            given = null;
            const bytes = [];
            for (let i = 0; i < chunk.length; i += 1) bytes.push(chunk.charCodeAt(i) & 0xff);
            return { value: new Uint8Array(bytes), done: false };
          }
        };
      }
    }
  });
  const impl = (url, init) => { calls.push({ url: url, init: init }); return Promise.resolve(response()); };
  return chess.fetchChess(impl, { now: () => '2026-12-09T06:00:00Z' }).then((record) => {
    assert.equal(record.version, 1);
    assert.equal(record.puzzleId, 'DNaRN');
    assert.equal(record.link, 'https://lichess.org/training/DNaRN');
    assert.equal(record.fetchedAt, '2026-12-09T06:00:00Z');
    assert.equal('solution' in record, false, 'solution must never reach the UI record');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, chess.CHESS_ENDPOINT);
    assert.equal(calls[0].init.cache, 'no-store');
    assert.equal(calls[0].init.credentials, 'omit');
    assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  });
});

test('fetchChess refuses a non-function fetch', () => {
  return chess.fetchChess(null).then(() => {
    throw new Error('expected rejection');
  }, (error) => {
    assert.match(error.message, /fetch unavailable/);
  });
});

test('classifyChessError maps HTTP classes to friendly copy', () => {
  assert.match(chess.classifyChessError(new Error('HTTP 404')), /No daily puzzle/);
  assert.match(chess.classifyChessError(new Error('HTTP 429')), /limited this request/);
  assert.match(chess.classifyChessError(new Error('HTTP 500')), /server problem/);
  assert.match(chess.classifyChessError(new Error('The chess request timed out.')), /timed out/);
  assert.equal(chess.classifyChessError(new Error('mystery')), null);
});
