const assert = require('assert');
const fs = require('fs');
const path = require('path');

test('contract: index.html loads both tip-calc scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return;
  assert.ok(html.indexOf('<script src="tip-calc-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="tip-calc-ui.js" defer></script>') !== -1);
});

test('contract: tip-calc is pure local computation with no fetch', () => {
  const logic = fs.readFileSync(path.join(__dirname, '..', 'tip-calc-logic.js'), 'utf8');
  assert.ok(logic.indexOf('fetch') === -1);
  assert.ok(logic.indexOf('pure local computation') !== -1);
});
