'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../numberfact-logic.js');

test('builds the keyless numbersapi random trivia URL with json', () => {
  assert.equal(logic.buildsNumberFactUrl(), 'https://numbersapi.com/random/trivia?json');
});

test('request init is no-store with Accept json', () => {
  const init = logic.buildsRequestInit();
  assert.equal(init.cache, 'no-store');
  assert.equal(init.headers.Accept, 'application/json');
});

test('parses a clean fact', () => {
  const result = logic.parsesNumberFact({ text: '42 is the answer.', number: 42, found: true, type: 'trivia' });
  assert.equal(result.fact, '42 is the answer.');
  assert.equal(result.factTruncated, false);
  assert.equal(result.number, 42);
});

test('rejects found false', () => {
  assert.throws(() => logic.parsesNumberFact({ text: 'nope', found: false }), /no fact/);
});

test('rejects missing text', () => {
  assert.throws(() => logic.parsesNumberFact({ found: true }), /malformed/);
});

test('truncates long facts honestly', () => {
  const long = 'x'.repeat(500);
  const result = logic.parsesNumberFact({ text: long, found: true });
  assert.equal(result.factTruncated, true);
  assert.ok(result.fact.endsWith('...'));
  assert.ok(result.fact.length <= 403);
});

test('classifies 404', () => {
  assert.match(logic.classifiesError(null, 404), /could not be found/);
});

test('classifies timeout', () => {
  assert.match(logic.classifiesError(new Error('timeout'), null), /timed out/);
});
