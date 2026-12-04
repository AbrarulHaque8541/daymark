const assert = require('assert');
const tip = require('../tip-calc-logic.js');

describe('tip-calc-logic', function () {
  it('computes a basic tip', function () {
    const r = tip.computesTip({ bill: '100', tipPercent: '15', people: '1' });
    assert.strictEqual(r.tip, 15);
    assert.strictEqual(r.total, 115);
    assert.strictEqual(r.perPerson, 115);
    assert.strictEqual(r.offline, true);
  });

  it('splits among people', function () {
    const r = tip.computesTip({ bill: '80', tipPercent: '20', people: '4' });
    assert.strictEqual(r.perPerson, 24);
  });

  it('defaults tip to 15 and people to 1', function () {
    const r = tip.computesTip({ bill: '50' });
    assert.strictEqual(r.tipPercent, 15);
    assert.strictEqual(r.people, 1);
  });

  it('rejects negative bill', function () {
    assert.throws(function () { tip.computesTip({ bill: '-10' }); }, /non-negative/);
  });

  it('rejects tip over 100', function () {
    assert.throws(function () { tip.computesTip({ bill: '10', tipPercent: '150' }); }, /cannot exceed 100/);
  });

  it('rejects non-integer people', function () {
    assert.throws(function () { tip.computesTip({ bill: '10', people: '1.5' }); }, /whole number/);
  });

  it('rejects too many people', function () {
    assert.throws(function () { tip.computesTip({ bill: '10', people: '25' }); }, /1 to 20/);
  });

  it('rejects empty bill', function () {
    assert.throws(function () { tip.computesTip({ bill: '' }); }, /Enter a number/);
  });
});
