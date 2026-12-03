const assert = require('assert');
const logic = require('../yesno-logic.js');

describe('yesno-logic', () => {
  it('parses a valid yes response', () => {
    const record = logic.parsesYesNo({ answer: 'yes', image: 'https://yesno.wtf/assets/yes/1.gif', forced: false });
    assert.strictEqual(record.answer, 'yes');
    assert.strictEqual(record.image, 'https://yesno.wtf/assets/yes/1.gif');
  });

  it('rejects malformed payload', () => {
    assert.throws(() => logic.parsesYesNo(null), /malformed/);
    assert.throws(() => logic.parsesYesNo({ answer: 'maybe-not' }), /malformed/);
  });

  it('classifies HTTP 404', () => {
    const err = new Error('HTTP 404');
    assert.ok(logic.classifiesError(err).indexOf('not found') !== -1);
  });
});
