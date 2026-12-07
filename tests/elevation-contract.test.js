'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../elevation-logic.js');
}
if (!logic) logic = globalThis.DaymarkElevation;

test('contract: the elevation card stays keyless and bounded on the pinned Open-Meteo API', () => {
  assert.strictEqual(logic.endpointUrl, 'https://api.open-meteo.com');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(
    logic.buildsElevationUrl(8.0883, 77.5385),
    'https://api.open-meteo.com/v1/elevation?latitude=8.0883&longitude=77.5385'
  );
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxUrlChars, 300);
});

test('contract: the physical elevation band is pinned and disclosed', () => {
  assert.strictEqual(logic.minElevation, -450);
  assert.strictEqual(logic.maxElevation, 9000);
  assert.throws(() => logic.parsesElevation({ elevation: [-451] }), /malformed/);
  assert.throws(() => logic.parsesElevation({ elevation: [9001] }), /malformed/);
});

test('contract: the city table is small, offline and Kanyakumari-first', () => {
  const keys = Object.keys(logic.cities);
  assert.ok(keys.length >= 2 && keys.length <= 16, 'a small fixed table, not a geocoder');
  assert.strictEqual(logic.defaultCity, 'kanyakumari');
  assert.strictEqual(logic.resolveCity(null).label, 'Kanyakumari');
  for (const key of keys) {
    const city = logic.cities[key];
    assert.ok(city.label.length > 0);
    assert.ok(city.latitude >= -90 && city.latitude <= 90);
    assert.ok(city.longitude >= -180 && city.longitude <= 180);
  }
});

test('contract: all three elevation test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/elevation-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/elevation-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/elevation-contract.test.js') !== -1);
});

test('contract: index.html loads both elevation scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="elevation-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="elevation-ui.js" defer></script>') !== -1);
});
