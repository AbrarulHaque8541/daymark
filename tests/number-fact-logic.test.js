const assert = require('assert');
const numberFact = require('../number-fact-logic.js');

describe('number fact logic', () => {
  it('builds the fixed HTTPS endpoint', () => {
    assert.strictEqual(numberFact.buildsNumberFactUrl(), 'https://numbersapi.com/random/trivia?json');
  });

  it('parses a clean fact', () => {
    const record = numberFact.parsesNumberFact({ text: '42 is the answer to life.', number: 42, found: true });
    assert.strictEqual(record.fact, '42 is the answer to life.');
    assert.strictEqual(record.factTruncated, false);
    assert.strictEqual(record.number, '42');
  });

  it('rejects malformed payload', () => {
    assert.throws(() => numberFact.parsesNumberFact(null), /malformed/);
    assert.throws(() => numberFact.parsesNumberFact({ found: false }), /no fact/);
  });

  it('classifies errors honestly', () => {
    assert.ok(numberFact.classifiesError(new Error('HTTP 500')).includes('server problem'));
  });
});
