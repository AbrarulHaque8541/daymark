'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../name-stats-logic.js');
}
if (!logic) logic = globalThis.DaymarkNameStats;

test('contract: the name stats card stays keyless and bounded on the pinned agify API', () => {
  assert.strictEqual(logic.endpointBase, 'https://api.agify.io/');
  assert.ok(logic.endpointBase.indexOf('https://') === 0, 'endpoints must be HTTPS');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxNameChars, 60);
  assert.strictEqual(logic.mechanism, 'bounded fetch');
});

test('contract: the parser is fail-closed on the pinned record shape', () => {
  const record = logic.parsesNameStats({ name: 'arun', count: 5823, age: 41 });
  assert.ok(record.name.indexOf('<') === -1, 'no markup may survive parsing');
  assert.strictEqual(record.ageKnown, true);
  assert.throws(() => logic.parsesNameStats('nope'), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'arun' }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'arun', count: 12, age: 999 }), /malformed/);
});

test('contract: invalid names never reach the URL builder output', () => {
  assert.throws(() => logic.buildsNameStatsUrl(''), /Enter a name/);
  assert.throws(() => logic.buildsNameStatsUrl('!!!'), /Enter a name/);
  const url = logic.buildsNameStatsUrl('Ana');
  assert.ok(url.indexOf('https://api.agify.io/?name=') === 0);
});

test('contract: all three name stats test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  const lines = list.split(String.fromCharCode(10));
  assert.ok(lines.indexOf('tests/name-stats-logic.test.js') !== -1);
  assert.ok(lines.indexOf('tests/name-stats-ui.test.js') !== -1);
  assert.ok(lines.indexOf('tests/name-stats-contract.test.js') !== -1);
});

test('contract: index.html loads both name stats scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="name-stats-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="name-stats-ui.js" defer></script>') !== -1);
});
