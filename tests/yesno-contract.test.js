const assert = require('assert');
describe('yesno-contract', () => {
  it('logic and ui exist', () => {
    const logic = require('../yesno-logic.js');
    const ui = require('../yesno-ui.js');
    assert.ok(logic.fetchesYesNo);
    assert.ok(ui.attachYesNoUi);
  });
});
