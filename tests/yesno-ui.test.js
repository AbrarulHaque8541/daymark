const assert = require('assert');
const ui = require('../yesno-ui.js');
describe('yesno-ui', () => {
  it('exports attachYesNoUi', () => {
    assert.strictEqual(typeof ui.attachYesNoUi, 'function');
    assert.strictEqual(ui.CARD_ID, 'yesno-card');
  });
});
