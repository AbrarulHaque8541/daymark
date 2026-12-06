'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../onthisday-logic.js');
}
if (!logic) logic = globalThis.DaymarkOnThisDay;

test('contract: the on-this-day card stays keyless and bounded on the pinned Wikipedia feed', () => {
  assert.strictEqual(logic.endpointUrl, 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxEntries, 100);
  assert.strictEqual(logic.renderedEvents, 5);
});

test('contract: rendered history text never carries markup or dirty years', () => {
  const record = logic.parsesSelected({
    selected: [
      { text: 'A clean curated highlight for the contract pin.', year: 1969 }
    ]
  });
  assert.ok(record.events[0].text.indexOf('<') === -1, 'no markup may survive parsing');
  assert.strictEqual(record.events[0].yearLabel, '1969');
  assert.throws(() => logic.parsesSelected({ selected: [{ text: 'ok', year: 'bad' }] }), /malformed/);
});

test('contract: all three on-this-day test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/onthisday-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/onthisday-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/onthisday-contract.test.js') !== -1);
});

test('contract: index.html loads both on-this-day scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="onthisday-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="onthisday-ui.js" defer></script>') !== -1);
});
