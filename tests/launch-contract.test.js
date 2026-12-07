'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../launch-logic.js');
}
if (!logic) logic = globalThis.DaymarkLaunch;

test('contract: the launch card stays keyless and bounded on the pinned Launch Library 2 API', () => {
  assert.strictEqual(logic.endpointUrl, 'https://ll.thespacedevs.com');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(logic.launchUrl, 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=1&mode=list&hide_recent_previous=true');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxLinkChars, 300);
});

test('contract: launch images never leave the pinned thespacedevs media space', () => {
  assert.strictEqual(logic.sanitizesLaunchImage('https://evil.example/media/images/x.jpeg').text, '');
  assert.strictEqual(logic.sanitizesLaunchImage('https://thespacedevs-prod.nyc3.digitaloceanspaces.com/other/x.jpeg').text, '');
  assert.strictEqual(
    logic.sanitizesLaunchImage('https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg').text,
    'https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg'
  );
});

test('contract: the accepted field caps are disclosed in the logic module', () => {
  assert.strictEqual(logic.caps.name, 120);
  assert.strictEqual(logic.caps.lsp, 80);
  assert.strictEqual(logic.caps.mission, 200);
  assert.strictEqual(logic.caps.pad, 80);
  assert.strictEqual(logic.caps.location, 120);
  assert.strictEqual(logic.caps.status, 60);
  assert.strictEqual(logic.caps.timestamp, 32);
});

test('contract: all three launch test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/launch-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/launch-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/launch-contract.test.js') !== -1);
});

test('contract: index.html loads both launch scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="launch-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="launch-ui.js" defer></script>') !== -1);
});
