const assert = require('assert');
const ui = require('../tip-calc-ui.js');

describe('tip-calc-ui', function () {
  it('exports attach function and card id', function () {
    assert.strictEqual(typeof ui.attachTipCalcUi, 'function');
    assert.strictEqual(ui.CARD_ID, 'tip-card');
  });

  it('ensureCard creates the expected elements', function () {
    // Minimal mock doc for structure check
    const elements = {};
    const mockDoc = {
      getElementById: function (id) { return elements[id] || null; },
      createElement: function (tag) {
        const el = { tagName: tag, children: [], appendChild: function (c) { this.children.push(c); }, setAttribute: function () {}, className: '', id: '', textContent: '' };
        return el;
      }
    };
    const card = ui.ensureCard(mockDoc);
    assert.strictEqual(card.id, 'tip-card');
    assert.ok(card.children.length > 0);
  });
});
