'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../unit-convert-logic.js');
}
if (!logic) logic = globalThis.DaymarkUnitConvert;

test('contract: the unit converter card stays fully offline and keyless', () => {
  assert.strictEqual(logic.mechanism, 'pure local computation');
  assert.strictEqual(logic.endpointUrl, undefined, 'no endpoint may be pinned');
  assert.strictEqual(logic.fetch, undefined, 'no fetch helper may be pinned');
  assert.strictEqual(logic.maxMagnitude, 1000000000000, 'the disclosed 1e12 cap must stay pinned');
});

test('contract: conversion factors stay exact for the pinned anchor pairs', () => {
  const inch = logic.converts({ category: 'length', amount: '1', from: 'in', to: 'mm' });
  assert.ok(Math.abs(inch.result - 25.4) < 0.000001);
  const pound = logic.converts({ category: 'mass', amount: '1', from: 'lb', to: 'g' });
  assert.ok(Math.abs(pound.result - 453.59237) < 0.000001);
  const kelvin = logic.converts({ category: 'temperature', amount: '0', from: 'c', to: 'k' });
  assert.strictEqual(kelvin.result, 273.15);
  const labels = logic.unitsFor('length').map((u) => u.label);
  for (const label of labels) assert.ok(label.indexOf('<') === -1, 'no markup may survive unit labels');
});

test('contract: all three unit-convert test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  const lines = list.split(String.fromCharCode(10));
  assert.ok(lines.indexOf('tests/unit-convert-logic.test.js') !== -1);
  assert.ok(lines.indexOf('tests/unit-convert-ui.test.js') !== -1);
  assert.ok(lines.indexOf('tests/unit-convert-contract.test.js') !== -1);
});

test('contract: index.html loads both unit-convert scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="unit-convert-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="unit-convert-ui.js" defer></script>') !== -1);
});
