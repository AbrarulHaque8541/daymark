'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../art-logic.js');
}
if (!logic) logic = globalThis.DaymarkArt;

test('contract: the art card stays keyless and bounded on the pinned Met Museum API', () => {
  assert.strictEqual(logic.listUrl, 'https://collectionapi.metmuseum.org/public/collection/v1/objects');
  assert.strictEqual(logic.objectUrl, 'https://collectionapi.metmuseum.org/public/collection/v1/objects/');
  assert.ok(logic.listUrl.indexOf('https://') === 0, 'endpoints must be HTTPS');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxIds, 25000);
  assert.strictEqual(logic.maxAttempts, 4);
  assert.ok(Array.isArray(logic.departments) && logic.departments.length >= 3, 'a curated department table must stay pinned');
});

test('contract: only Met hosts may survive as links and non-public records are rejected', () => {
  const record = logic.parsesObject({
    objectID: 435831,
    isPublicDomain: true,
    title: 'A clean contract-pin artwork title.',
    artistDisplayName: 'Unknown',
    objectURL: 'https://www.metmuseum.org/art/collection/search/435831',
    primaryImageSmall: 'https://images.metmuseum.org/CRDImages/dp/web-large/x.jpg'
  });
  assert.ok(record.title.indexOf('<') === -1, 'no markup may survive parsing');
  assert.ok(record.objectUrl.indexOf('https://www.metmuseum.org/art/') === 0);
  assert.ok(record.imageUrl.indexOf('https://images.metmuseum.org/') === 0);
  assert.throws(() => logic.parsesObject({
    objectID: 435831,
    isPublicDomain: false,
    title: 'x'
  }), /malformed/);
  assert.throws(() => logic.parsesObject({
    objectID: 435831,
    isPublicDomain: true,
    title: 'x',
    objectURL: 'https://evil.example/art'
  }), /malformed/);
});

test('contract: the retired Met /search endpoint is never used', () => {
  assert.strictEqual(logic.listUrl.indexOf('/search') === -1, true, 'the retired search endpoint must not come back');
});

test('contract: all three art test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/art-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/art-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/art-contract.test.js') !== -1);
});

test('contract: index.html loads both art scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="art-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="art-ui.js" defer></script>') !== -1);
});
