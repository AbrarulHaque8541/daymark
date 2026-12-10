'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const rhyme = require('../rhyme-logic.js');

test('normalizeWord accepts a single lowercase word', () => {
  assert.equal(rhyme.normalizesWord('day'), 'day');
});

test('normalizeWord trims and lowercases', () => {
  assert.equal(rhyme.normalizesWord('  DaY  '), 'day');
});

test('normalizeWord refuses empty, whitespace, oversized and dirty input', () => {
  assert.equal(rhyme.normalizesWord(''), null);
  assert.equal(rhyme.normalizesWord('   '), null);
  assert.equal(rhyme.normalizesWord(null), null);
  assert.equal(rhyme.normalizesWord(42), null);
  assert.equal(rhyme.normalizesWord('a'.repeat(41)), null);
  assert.equal(rhyme.normalizesWord('day1'), null);
  assert.equal(rhyme.normalizesWord('hello world'), null);
});

test('buildsRhymeUrl pins the keyless HTTPS Datamuse endpoint', () => {
  assert.equal(rhyme.buildsRhymeUrl('day'), 'https://api.datamuse.com/words?rel_rhy=day&max=50');
});

test('buildsRhymeUrl refuses invalid words before any fetch', () => {
  assert.throws(() => rhyme.buildsRhymeUrl('not a word!'), /letters/);
});

test('parsesRhymes reads the live Datamuse entry shape', () => {
  const parsed = rhyme.parsesRhymes([
    { word: 'convey', score: 66045, numSyllables: 2 },
    { word: 'display', score: 56049, numSyllables: 2 }
  ], 'day');
  assert.equal(parsed.word, 'day');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.shown, 2);
  assert.equal(parsed.rhymes[0].word, 'convey');
  assert.equal(parsed.rhymes[0].score, 66045);
  assert.equal(parsed.rhymes[0].numSyllables, 2);
  assert.equal(parsed.anyWordTruncated, false);
});

test('parsesRhymes accepts an empty list as an honest no-matches answer', () => {
  const parsed = rhyme.parsesRhymes([], 'zzz');
  assert.equal(parsed.count, 0);
  assert.equal(parsed.shown, 0);
  assert.deepEqual(parsed.rhymes, []);
});

test('parsesRhymes rejects non-array payloads and dirty entries', () => {
  assert.throws(() => rhyme.parsesRhymes({}, 'day'), /malformed/);
  assert.throws(() => rhyme.parsesRhymes(null, 'day'), /malformed/);
  assert.throws(() => rhyme.parsesRhymes([{ word: 'convey', score: 1 }, 'junk'], 'day'), /malformed/);
  assert.throws(() => rhyme.parsesRhymes([{ word: '', score: 1 }], 'day'), /malformed/);
  assert.throws(() => rhyme.parsesRhymes([{ word: 'convey', score: 1.5 }], 'day'), /malformed/);
  assert.throws(() => rhyme.parsesRhymes([{ word: 'convey' }], 'day'), /malformed/);
  assert.throws(() => rhyme.parsesRhymes([{ word: 'ok', score: -4 }], 'day'), /malformed/);
  const tooMany = [];
  for (let i = 0; i < rhyme.maxRhymeEntries + 1; i += 1) tooMany.push({ word: 'x', score: 1 });
  assert.throws(() => rhyme.parsesRhymes(tooMany, 'day'), /malformed/);
});

test('parsesRhymes drops a dirty numSyllables instead of rejecting', () => {
  const parsed = rhyme.parsesRhymes([{ word: 'convey', score: 5, numSyllables: 99 }], 'day');
  assert.equal(parsed.rhymes[0].numSyllables, null);
  const kept = rhyme.parsesRhymes([{ word: 'convey', score: 5, numSyllables: 3 }], 'day');
  assert.equal(kept.rhymes[0].numSyllables, 3);
  const absent = rhyme.parsesRhymes([{ word: 'convey', score: 5 }], 'day');
  assert.equal(absent.rhymes[0].numSyllables, null);
});

test('parsesRhymes caps the shown rhymes honestly', () => {
  const payload = [];
  for (let i = 0; i < 14; i += 1) payload.push({ word: 'word' + i, score: i });
  const parsed = rhyme.parsesRhymes(payload, 'day');
  assert.equal(parsed.count, 14);
  assert.equal(parsed.shown, rhyme.maxRhymesShown);
  assert.equal(parsed.rhymes.length, 14);
});

test('parsesRhymes truncates over-cap words with an honest flag', () => {
  const longWord = 'a'.repeat(rhyme.maxWordChars + 20);
  const parsed = rhyme.parsesRhymes([{ word: longWord, score: 1 }], 'day');
  assert.equal(parsed.anyWordTruncated, true);
  assert.ok(parsed.rhymes[0].word.length <= rhyme.maxWordChars + 3);
});

test('classifiesError maps the familiar transport failures', () => {
  assert.match(rhyme.classifiesError(new Error('HTTP 429')), /limited/);
  assert.match(rhyme.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(rhyme.classifiesError(new Error('request timed out')), /timed out/);
  assert.match(rhyme.classifiesError(new Error('The rhyme list response was malformed.')), /could not be read/);
  assert.equal(rhyme.classifiesError(new Error('mystery')), null);
});
