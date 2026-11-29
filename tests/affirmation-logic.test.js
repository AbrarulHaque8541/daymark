'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../affirmation-logic.js');
}
if (!logic) logic = globalThis.DaymarkAffirmation;

test('affirmations list is non-empty and pure', () => {
  assert.ok(Array.isArray(logic.affirmations));
  assert.ok(logic.affirmations.length >= 5);
  assert.strictEqual(typeof logic.picksAffirmation, 'function');
});

test('picksAffirmation returns a record with text', () => {
  const record = logic.picksAffirmation(0);
  assert.ok(record && typeof record.text === 'string' && record.text.length > 0);
  assert.strictEqual(typeof record.truncated, 'boolean');
  assert.strictEqual(typeof record.index, 'number');
});

test('seeded pick is deterministic', () => {
  const a = logic.picksAffirmation(42);
  const b = logic.picksAffirmation(42);
  assert.strictEqual(a.text, b.text);
  assert.strictEqual(a.index, b.index);
});

test('truncateWithHonesty is honest', () => {
  const short = logic.truncatesWithHonesty('hi', 10);
  assert.strictEqual(short.truncated, false);
  assert.strictEqual(short.text, 'hi');
  const long = logic.truncatesWithHonesty('abcdefghijklmnopqrstuvwxyz', 5);
  assert.strictEqual(long.truncated, true);
  assert.strictEqual(long.text.length, 5);
});
