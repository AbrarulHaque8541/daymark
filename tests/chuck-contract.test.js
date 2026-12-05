'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('chuck-logic.js exists and exports DaymarkChuck', () => {
  const logicPath = path.join(__dirname, '..', 'chuck-logic.js');
  assert.ok(fs.existsSync(logicPath));
  const logic = require(logicPath);
  assert.strictEqual(typeof logic.fetchesChuck, 'function');
  assert.strictEqual(typeof logic.parsesChuck, 'function');
  assert.strictEqual(logic.endpointBase, 'https://api.chucknorris.io/jokes/random');
});

test('chuck-ui.js exists and exports DaymarkChuckUi', () => {
  const uiPath = path.join(__dirname, '..', 'chuck-ui.js');
  assert.ok(fs.existsSync(uiPath));
  const ui = require(uiPath);
  assert.strictEqual(typeof ui.attachChuckUi, 'function');
  assert.strictEqual(ui.CARD_ID, 'chuck-card');
});

test('index.html includes both chuck script tags', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('<script src="chuck-logic.js" defer></script>'));
  assert.ok(html.includes('<script src="chuck-ui.js" defer></script>'));
});

test('REQUIRED_NODE_TEST_FILES.txt lists the chuck tests', () => {
  const required = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  assert.ok(required.includes('tests/chuck-logic.test.js'));
  assert.ok(required.includes('tests/chuck-ui.test.js'));
  assert.ok(required.includes('tests/chuck-contract.test.js'));
});
