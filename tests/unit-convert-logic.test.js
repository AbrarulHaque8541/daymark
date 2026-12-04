'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../unit-convert-logic.js');
}
if (!logic) logic = globalThis.DaymarkUnitConvert;

test('the converter is pure local computation with no endpoint at all', () => {
  assert.strictEqual(logic.mechanism, 'pure local computation');
  assert.strictEqual(logic.endpointUrl, undefined);
  assert.strictEqual(logic.fetch, undefined);
});

test('categories are a fixed fail-closed table', () => {
  const categories = logic.listsCategories();
  assert.deepStrictEqual(categories.map((entry) => entry.id), ['length', 'mass', 'temperature']);
  assert.ok(categories[0].baseNote.includes('meter'));
});

test('unitsFor returns the exact unit table per category', () => {
  assert.deepStrictEqual(logic.unitsFor('length').map((u) => u.id), ['mm', 'cm', 'm', 'km', 'in', 'ft', 'yd', 'mi']);
  assert.deepStrictEqual(logic.unitsFor('mass').map((u) => u.id), ['mg', 'g', 'kg', 't', 'oz', 'lb']);
  assert.deepStrictEqual(logic.unitsFor('temperature').map((u) => u.id), ['c', 'f', 'k']);
  assert.throws(() => logic.unitsFor('speed'), /conversion category/);
  assert.throws(() => logic.unitsFor(null), /conversion category/);
});

test('normalizesCategory accepts the known names and falls back on empty only', () => {
  assert.strictEqual(logic.normalizesCategory('length'), 'length');
  assert.strictEqual(logic.normalizesCategory('  MASS '), 'mass');
  assert.strictEqual(logic.normalizesCategory('Temperature'), 'temperature');
  assert.strictEqual(logic.normalizesCategory(''), 'length');
  assert.strictEqual(logic.normalizesCategory('   '), 'length');
  assert.strictEqual(logic.normalizesCategory('speed'), null);
  assert.strictEqual(logic.normalizesCategory(null), null);
  assert.strictEqual(logic.normalizesCategory(42), null);
});

test('parsesAmount accepts plain decimals and normalizes whitespace', () => {
  assert.strictEqual(logic.parsesAmount('2.5'), 2.5);
  assert.strictEqual(logic.parsesAmount('  100 '), 100);
  assert.strictEqual(logic.parsesAmount('-40'), -40);
  assert.strictEqual(logic.parsesAmount('+7'), 7);
  assert.strictEqual(logic.parsesAmount('.5'), 0.5);
  assert.strictEqual(logic.parsesAmount('5.'), 5);
});

test('parsesAmount rejects junk, exponents, double dots and oversized input', () => {
  assert.throws(() => logic.parsesAmount(''), /Enter a number/);
  assert.throws(() => logic.parsesAmount('   '), /Enter a number/);
  assert.throws(() => logic.parsesAmount('abc'), /plain number/);
  assert.throws(() => logic.parsesAmount('1e5'), /plain number/);
  assert.throws(() => logic.parsesAmount('1.2.3'), /plain number/);
  assert.throws(() => logic.parsesAmount('.'), /plain number/);
  assert.throws(() => logic.parsesAmount('--5'), /plain number/);
  assert.throws(() => logic.parsesAmount('5' + String.fromCharCode(7)), /plain number/);
  assert.throws(() => logic.parsesAmount(null), /Enter a number/);
  assert.throws(() => logic.parsesAmount(5), /Enter a number/);
  assert.throws(() => logic.parsesAmount('9'.repeat(33)), /too long/);
});

test('parsesAmount enforces the disclosed 1e12 magnitude cap', () => {
  assert.strictEqual(logic.parsesAmount('1000000000000'), 1000000000000);
  assert.throws(() => logic.parsesAmount('1000000000001'), /too large/);
  assert.throws(() => logic.parsesAmount('-1000000000001'), /too large/);
});

test('length conversion uses exact SI factors', () => {
  const out = logic.converts({ category: 'length', amount: '2.5', from: 'm', to: 'mm' });
  assert.strictEqual(out.result, 2500);
  assert.strictEqual(out.resultText, '2500 mm');
  assert.strictEqual(out.truncated, false);
  assert.strictEqual(out.offline, true);
});

test('mile to kilometer uses the exact survey factor', () => {
  const out = logic.converts({ category: 'length', amount: '1', from: 'mi', to: 'km' });
  assert.ok(Math.abs(out.result - 1.609344) < 0.000001);
  assert.ok(out.resultText.startsWith('1.60934 km'));
});

test('mass conversion pounds to kilograms', () => {
  const out = logic.converts({ category: 'mass', amount: '1', from: 'lb', to: 'kg' });
  assert.ok(Math.abs(out.result - 0.45359237) < 0.000001);
  assert.strictEqual(out.fromUnit, 'lb');
  assert.strictEqual(out.toUnit, 'kg');
});

test('temperature conversion hits the classic anchors', () => {
  assert.strictEqual(logic.converts({ category: 'temperature', amount: '100', from: 'c', to: 'f' }).result, 212);
  assert.strictEqual(logic.converts({ category: 'temperature', amount: '32', from: 'f', to: 'c' }).result, 0);
  assert.strictEqual(logic.converts({ category: 'temperature', amount: '-40', from: 'c', to: 'f' }).result, -40);
  assert.strictEqual(logic.converts({ category: 'temperature', amount: '0', from: 'c', to: 'k' }).result, 273.15);
});

test('temperatures below absolute zero are refused as unphysical', () => {
  assert.throws(() => logic.converts({ category: 'temperature', amount: '-300', from: 'c', to: 'k' }), /absolute zero/);
  assert.throws(() => logic.converts({ category: 'temperature', amount: '-500', from: 'f', to: 'c' }), /absolute zero/);
});

test('mixed-category unit picks are refused', () => {
  assert.throws(() => logic.converts({ category: 'length', amount: '1', from: 'm', to: 'kg' }), /Pick both units/);
  assert.throws(() => logic.converts({ category: 'length', amount: '1', from: 'm', to: '' }), /Pick both units/);
  assert.throws(() => logic.converts({ category: 'length', amount: '1', from: null, to: 'km' }), /Pick both units/);
});

test('unknown categories and non-object requests are refused', () => {
  assert.throws(() => logic.converts({ category: 'speed', amount: '1', from: 'm', to: 'km' }), /conversion category/);
  assert.throws(() => logic.converts(null), /request/);
  assert.throws(() => logic.converts('nope'), /request/);
});

test('unitLabel resolves or throws', () => {
  assert.strictEqual(logic.unitLabel('mass', 'kg'), 'Kilograms (kg)');
  assert.throws(() => logic.unitLabel('mass', 'zz'), /Unknown unit/);
  assert.throws(() => logic.unitLabel('speed', 'm'), /conversion category/);
});

test('oversized results stay compact and honestly flagged as not truncated', () => {
  const out = logic.converts({ category: 'length', amount: '1000000000000', from: 'm', to: 'mm' });
  assert.strictEqual(out.truncated, false);
  assert.ok(out.resultText.length <= logic.maxResultChars);
  assert.ok(out.resultText.endsWith('mm'));
});

test('converting a value to itself is exact', () => {
  const out = logic.converts({ category: 'length', amount: '12.75', from: 'cm', to: 'cm' });
  assert.strictEqual(out.result, 12.75);
  assert.strictEqual(out.resultText, '12.75 cm');
});
