const assert = require('assert');
const logic = require('../number-logic.js');

test('parsesNumber accepts a valid trivia payload', () => {
  const record = logic.parsesNumber({ text: '42 is the answer.', number: 42, found: true, type: 'trivia' });
  assert.strictEqual(record.number, 42);
  assert.strictEqual(record.text, '42 is the answer.');
  assert.strictEqual(record.truncated, false);
});

test('parsesNumber fails closed on missing found', () => {
  assert.throws(() => logic.parsesNumber({ text: 'x', number: 1 }), /malformed/);
});

test('truncateWithHonesty shortens long text', () => {
  const long = 'a'.repeat(500);
  const result = logic.truncateWithHonesty(long);
  assert.strictEqual(result.text.length, 400);
  assert.strictEqual(result.truncated, true);
});

test('classifiesError maps HTTP 5xx', () => {
  const msg = logic.classifiesError({ message: 'HTTP 500' });
  assert.ok(msg.indexOf('server problem') !== -1);
});
