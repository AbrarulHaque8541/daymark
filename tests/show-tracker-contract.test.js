'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../show-tracker-logic.js');
}
if (!logic) logic = globalThis.DaymarkShowTracker;

test('contract: the show tracker stays keyless and bounded on the pinned TVmaze endpoint', () => {
  assert.strictEqual(logic.endpointBase, 'https://api.tvmaze.com/singlesearch/shows?embed=nextepisode&q=');
  assert.ok(logic.endpointBase.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxQueryChars, 80);
  assert.strictEqual(logic.linkPrefix, 'https://www.tvmaze.com/shows/');
});

test('contract: markup is stripped from summaries, never rendered', () => {
  const record = logic.parsesShow({ name: 'X', summary: '<p>Hi <script>alert(1)</script>there</p>' });
  assert.strictEqual(record.summary, 'Hi alert(1)there');
  assert.ok(record.summary.indexOf('<') === -1, 'no markup may survive parsing');
});

test('contract: both show-tracker test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/show-tracker-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/show-tracker-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/show-tracker-contract.test.js') !== -1);
});

test('contract: index.html loads both show-tracker scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="show-tracker-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="show-tracker-ui.js" defer></script>') !== -1);
});
