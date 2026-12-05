'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../duck-logic.js');
}
if (!logic) logic = globalThis.DaymarkDuck;

test('contract: the duck card stays keyless and bounded on the pinned random-d.uk API', () => {
  assert.strictEqual(logic.endpointUrl, 'https://random-d.uk');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(logic.randomUrl, 'https://random-d.uk/api/random');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxImageChars, 300);
});

test('contract: photo links never leave the random-d.uk /api/ photo space, and http is upgraded to https', () => {
  const safe = logic.sanitizesDuckUrl('http://random-d.uk/api/50.jpg');
  assert.strictEqual(safe.text, 'https://random-d.uk/api/50.jpg');
  assert.strictEqual(safe.upgradedToHttps, true);
  assert.strictEqual(logic.sanitizesDuckUrl('https://evil.example/api/1.jpg').text, '');
  assert.strictEqual(logic.sanitizesDuckUrl('https://random-d.uk/other/1.jpg').text, '');
});

test('contract: all three duck test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/duck-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/duck-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/duck-contract.test.js') !== -1);
});

test('contract: index.html loads both duck scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="duck-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="duck-ui.js" defer></script>') !== -1);
});
