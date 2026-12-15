'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const meansLike = require('../means-like-logic.js');

test('normalizeWord accepts a single lowercase word', () => {
  assert.equal(meansLike.normalizesWord('happy'), 'happy');
});

test('normalizeWord trims and lowercases', () => {
  assert.equal(meansLike.normalizesWord('  HaPpY  '), 'happy');
});

test('normalizeWord refuses empty, whitespace, oversized and dirty input', () => {
  assert.equal(meansLike.normalizesWord(''), null);
  assert.equal(meansLike.normalizesWord('   '), null);
  assert.equal(meansLike.normalizesWord(null), null);
  assert.equal(meansLike.normalizesWord(42), null);
  assert.equal(meansLike.normalizesWord('a'.repeat(41)), null);
  assert.equal(meansLike.normalizesWord('happy1'), null);
  assert.equal(meansLike.normalizesWord('very happy'), null);
});

test('buildsMeansLikeUrl pins the keyless HTTPS Datamuse endpoint', () => {
  assert.equal(meansLike.buildsMeansLikeUrl('happy'), 'https://api.datamuse.com/words?ml=happy&max=50');
});

test('buildsMeansLikeUrl refuses invalid words before any fetch', () => {
  assert.throws(() => meansLike.buildsMeansLikeUrl('not a word!'), /letters/);
});

test('parsesMeansLike reads the live Datamuse entry shape', () => {
  const parsed = meansLike.parsesMeansLike([
    { word: 'blessed', score: 51426, tags: ['syn', 'adj', 'n', 'prop'] },
    { word: 'blissful', score: 51426, tags: ['syn', 'adj'] }
  ], 'happy');
  assert.equal(parsed.word, 'happy');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.shown, 2);
  assert.equal(parsed.words[0].word, 'blessed');
  assert.equal(parsed.words[0].score, 51426);
  assert.deepEqual(parsed.words[0].tags, ['syn', 'adj', 'n', 'prop']);
  assert.equal(parsed.anyWordTruncated, false);
});

test('parsesMeansLike accepts an empty list as an honest no-matches answer', () => {
  const parsed = meansLike.parsesMeansLike([], 'zzz');
  assert.equal(parsed.count, 0);
  assert.equal(parsed.shown, 0);
  assert.deepEqual(parsed.words, []);
});

test('parsesMeansLike rejects non-array payloads and dirty entries', () => {
  assert.throws(() => meansLike.parsesMeansLike({}, 'happy'), /malformed/);
  assert.throws(() => meansLike.parsesMeansLike(null, 'happy'), /malformed/);
  assert.throws(() => meansLike.parsesMeansLike([{ word: 'blessed', score: 1 }, 'junk'], 'happy'), /malformed/);
  assert.throws(() => meansLike.parsesMeansLike([{ word: '', score: 1 }], 'happy'), /malformed/);
  assert.throws(() => meansLike.parsesMeansLike([{ word: 'blessed', score: 1.5 }], 'happy'), /malformed/);
  assert.throws(() => meansLike.parsesMeansLike([{ word: 'blessed' }], 'happy'), /malformed/);
  assert.throws(() => meansLike.parsesMeansLike([{ word: 'ok', score: -4 }], 'happy'), /malformed/);
  const tooMany = [];
  for (let i = 0; i < meansLike.maxMeansLikeEntries + 1; i += 1) tooMany.push({ word: 'x', score: 1 });
  assert.throws(() => meansLike.parsesMeansLike(tooMany, 'happy'), /malformed/);
});

test('parsesMeansLike drops dirty tags instead of rejecting', () => {
  const parsed = meansLike.parsesMeansLike([{ word: 'blessed', score: 5, tags: ['syn', 'BAD TAG', 42, null] }], 'happy');
  assert.deepEqual(parsed.words[0].tags, ['syn']);
  const nonArray = meansLike.parsesMeansLike([{ word: 'blessed', score: 5, tags: 'syn' }], 'happy');
  assert.deepEqual(nonArray.words[0].tags, []);
  const absent = meansLike.parsesMeansLike([{ word: 'blessed', score: 5 }], 'happy');
  assert.deepEqual(absent.words[0].tags, []);
});

test('parsesMeansLike caps the kept tags honestly', () => {
  const tags = [];
  for (let i = 0; i < 20; i += 1) tags.push('t' + i);
  const parsed = meansLike.parsesMeansLike([{ word: 'blessed', score: 5, tags: tags }], 'happy');
  assert.equal(parsed.words[0].tags.length, meansLike.maxTagsPerEntry);
});

test('parsesMeansLike caps the shown words honestly', () => {
  const payload = [];
  for (let i = 0; i < 14; i += 1) payload.push({ word: 'word' + i, score: i });
  const parsed = meansLike.parsesMeansLike(payload, 'happy');
  assert.equal(parsed.count, 14);
  assert.equal(parsed.shown, meansLike.maxWordsShown);
  assert.equal(parsed.words.length, 14);
});

test('parsesMeansLike truncates over-cap words with an honest flag', () => {
  const longWord = 'a'.repeat(meansLike.maxWordChars + 20);
  const parsed = meansLike.parsesMeansLike([{ word: longWord, score: 1 }], 'happy');
  assert.equal(parsed.anyWordTruncated, true);
  assert.ok(parsed.words[0].word.length <= meansLike.maxWordChars + 3);
});

test('classifiesError maps the familiar transport failures', () => {
  assert.match(meansLike.classifiesError(new Error('HTTP 429')), /limited/);
  assert.match(meansLike.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(meansLike.classifiesError(new Error('request timed out')), /timed out/);
  assert.match(meansLike.classifiesError(new Error('The means-like list response was malformed.')), /could not be read/);
  assert.equal(meansLike.classifiesError(new Error('mystery')), null);
});
