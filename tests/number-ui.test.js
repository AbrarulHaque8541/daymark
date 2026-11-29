const assert = require('assert');
const ui = require('../number-ui.js');

function makeDoc() {
  const elements = {};
  return {
    getElementById(id) { return elements[id] || null; },
    createElement(tag) {
      const el = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        textContent: '',
        children: [],
        appendChild(child) { this.children.push(child); return child; },
        setAttribute() {},
        getAttribute() { return null; },
        classList: { toggle() {} },
        addEventListener() {},
        removeChild() {},
        firstChild: null
      };
      return el;
    },
    body: { appendChild() {} }
  };
}

test('ensureCard creates the number card', () => {
  const doc = makeDoc();
  const card = ui.ensureCard(doc);
  assert.ok(card);
  assert.strictEqual(card.id, 'number-card');
});

test('attachNumberUi requires a document', () => {
  assert.throws(() => ui.attachNumberUi({}), /requires a document/);
});
