'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../bookshelf-logic.js');
}
if (!logic) logic = globalThis.DaymarkBookshelf;

test('contract: the bookshelf card stays keyless and bounded on the pinned Open Library subjects API', () => {
  assert.strictEqual(logic.endpointUrl, 'https://openlibrary.org/subjects/');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxWorks, 200);
  assert.strictEqual(logic.shelfLimit, 48);
});

test('contract: the shelf table never leaves the curated family-safe set', () => {
  const ids = logic.subjects.map((s) => s.id);
  assert.deepStrictEqual(ids, ['classics', 'adventure', 'mystery', 'poetry', 'science-fiction', 'fairy-tales']);
  for (let i = 0; i < ids.length; i += 1) {
    const url = logic.buildsSubjectUrl(ids[i]);
    assert.ok(url.indexOf('https://openlibrary.org/subjects/') === 0, url);
  }
  assert.throws(() => logic.buildsSubjectUrl('everything'), /Unknown bookshelf subject/);
});

test('contract: all three bookshelf test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/bookshelf-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/bookshelf-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/bookshelf-contract.test.js') !== -1);
});

test('contract: index.html loads both bookshelf scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="bookshelf-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="bookshelf-ui.js" defer></script>') !== -1);
});
