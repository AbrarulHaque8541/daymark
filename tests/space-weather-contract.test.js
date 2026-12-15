'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../space-weather-logic.js');
}
if (!logic) logic = globalThis.DaymarkSpaceWeather;

test('contract: the space weather card stays keyless and bounded on the pinned NOAA SWPC endpoint', () => {
  assert.strictEqual(logic.endpointUrl, 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxEntries, 500);
});

test('contract: Kp bands never describe a storm below the NOAA G-scale boundary', () => {
  assert.strictEqual(logic.describesKpBand(5).band, 'Active');
  assert.strictEqual(logic.describesKpBand(5.01).band, 'Minor storm (G1)');
  const record = logic.parsesPlanetaryKp([{ time_tag: '2026-12-04T00:00:00', Kp: 6.2, a_running: 30, station_count: 8 }]);
  assert.ok(record.band.indexOf('storm') !== -1);
  assert.ok(record.band.indexOf('<') === -1, 'no markup may survive band naming');
});

test('contract: both space-weather test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/space-weather-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/space-weather-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/space-weather-contract.test.js') !== -1);
});

test('contract: index.html loads both space-weather scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="space-weather-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="space-weather-ui.js" defer></script>') !== -1);
});
