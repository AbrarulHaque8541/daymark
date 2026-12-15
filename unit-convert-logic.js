(function (root) {
  'use strict';

  // Offline unit converter glance card for the Daymark web prototype.
  // Unlike every other glance card this one performs pure local
  // computation: no network request, no API key, no account, no
  // maintainer backend, nothing fetched, nothing saved. It is
  // stateless like the other card logic: no DOM, no storage, so it is
  // directly unit-testable. Every input is validated fail-closed.

  var MECHANISM = 'pure local computation';

  var LENGTH_UNITS = [
    { id: 'mm', label: 'Millimeters (mm)', factor: 0.001 },
    { id: 'cm', label: 'Centimeters (cm)', factor: 0.01 },
    { id: 'm', label: 'Meters (m)', factor: 1 },
    { id: 'km', label: 'Kilometers (km)', factor: 1000 },
    { id: 'in', label: 'Inches (in)', factor: 0.0254 },
    { id: 'ft', label: 'Feet (ft)', factor: 0.3048 },
    { id: 'yd', label: 'Yards (yd)', factor: 0.9144 },
    { id: 'mi', label: 'Miles (mi)', factor: 1609.344 }
  ];

  var MASS_UNITS = [
    { id: 'mg', label: 'Milligrams (mg)', factor: 0.001 },
    { id: 'g', label: 'Grams (g)', factor: 1 },
    { id: 'kg', label: 'Kilograms (kg)', factor: 1000 },
    { id: 't', label: 'Metric tonnes (t)', factor: 1000000 },
    { id: 'oz', label: 'Ounces (oz)', factor: 28.349523125 },
    { id: 'lb', label: 'Pounds (lb)', factor: 453.59237 }
  ];

  var TEMPERATURE_UNITS = [
    { id: 'c', label: 'Celsius (degrees C)' },
    { id: 'f', label: 'Fahrenheit (degrees F)' },
    { id: 'k', label: 'Kelvin (K)' }
  ];

  var CATEGORIES = [
    { id: 'length', label: 'Length', units: LENGTH_UNITS, baseNote: 'base unit: meter' },
    { id: 'mass', label: 'Mass', units: MASS_UNITS, baseNote: 'base unit: gram' },
    { id: 'temperature', label: 'Temperature', units: TEMPERATURE_UNITS, baseNote: 'anchored at absolute zero' }
  ];

  var MAX_INPUT_CHARS = 32;
  var MAX_MAGNITUDE = 1000000000000; // 1e12, disclosed in the card description
  var MAX_RESULT_CHARS = 80;
  var ABSOLUTE_ZERO_CELSIUS = -273.15;

  var api = {
    mechanism: MECHANISM,
    maxInputChars: MAX_INPUT_CHARS,
    maxMagnitude: MAX_MAGNITUDE,
    maxResultChars: MAX_RESULT_CHARS,
    absoluteZeroCelsius: ABSOLUTE_ZERO_CELSIUS,
    listsCategories: listCategories,
    unitsFor: unitsFor,
    unitLabel: unitLabel,
    normalizesCategory: normalizeCategory,
    parsesAmount: parseAmount,
    converts: convert
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkUnitConvert = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (var i = 0; i < text.length; i += 1) {
      var code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function listCategories() {
    var out = [];
    for (var i = 0; i < CATEGORIES.length; i += 1) {
      out.push({ id: CATEGORIES[i].id, label: CATEGORIES[i].label, baseNote: CATEGORIES[i].baseNote });
    }
    return out;
  }

  function categoryTable(category) {
    for (var i = 0; i < CATEGORIES.length; i += 1) {
      if (CATEGORIES[i].id === category) return CATEGORIES[i];
    }
    return null;
  }

  function unitsFor(category) {
    var table = categoryTable(category);
    if (!table) throw new Error('Unknown conversion category.');
    var out = [];
    for (var i = 0; i < table.units.length; i += 1) {
      out.push({ id: table.units[i].id, label: table.units[i].label });
    }
    return out;
  }

  function unitLabel(category, unitId) {
    var table = categoryTable(category);
    if (!table) throw new Error('Unknown conversion category.');
    for (var i = 0; i < table.units.length; i += 1) {
      if (table.units[i].id === unitId) return table.units[i].label;
    }
    throw new Error('Unknown unit for this category.');
  }

  function normalizeCategory(value) {
    if (typeof value !== 'string') return null;
    var trimmed = '';
    for (var i = 0; i < value.length; i += 1) {
      var ch = value.charAt(i);
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') continue;
      trimmed += ch;
    }
    var lower = trimmed.toLowerCase();
    if (lower === '') return 'length'; // empty choice falls back to the default category
    for (var j = 0; j < CATEGORIES.length; j += 1) {
      if (CATEGORIES[j].id === lower) return lower;
    }
    return null;
  }

  function parseAmount(input) {
    if (typeof input !== 'string') throw new Error('Enter a number to convert.');
    if (hasBadControlChars(input)) throw new Error('Enter a plain number to convert.');
    var trimmed = '';
    for (var i = 0; i < input.length; i += 1) {
      var ch = input.charAt(i);
      if (ch === ' ' || ch === '\t') continue;
      trimmed += ch;
    }
    if (trimmed === '') throw new Error('Enter a number to convert.');
    if (trimmed.length > MAX_INPUT_CHARS) throw new Error('That number is too long to convert safely.');
    var body = trimmed;
    var sign = 1;
    if (body.charAt(0) === '+' || body.charAt(0) === '-') {
      if (body.charAt(0) === '-') sign = -1;
      body = body.slice(1);
    }
    var digitsBefore = 0;
    var digitsAfter = 0;
    var dotSeen = false;
    for (var k = 0; k < body.length; k += 1) {
      var c = body.charAt(k);
      var code = body.charCodeAt(k);
      if (code >= 48 && code <= 57) {
        if (dotSeen) digitsAfter += 1; else digitsBefore += 1;
      } else if (c === '.' && !dotSeen) {
        dotSeen = true;
      } else {
        throw new Error('Enter a plain number (digits and at most one decimal point).');
      }
    }
    if (digitsBefore + digitsAfter === 0) throw new Error('Enter a plain number (digits and at most one decimal point).');
    var value = sign * Number(body);
    if (!isFinite(value)) throw new Error('That number is too large to convert safely.');
    if (Math.abs(value) > MAX_MAGNITUDE) throw new Error('That number is too large to convert safely (limit 1e12).');
    return value;
  }

  function toCelsius(value, unitId) {
    if (unitId === 'c') return value;
    if (unitId === 'f') return (value - 32) * 5 / 9;
    if (unitId === 'k') return value - 273.15;
    throw new Error('Unknown temperature unit.');
  }

  function fromCelsius(celsius, unitId) {
    if (unitId === 'c') return celsius;
    if (unitId === 'f') return celsius * 9 / 5 + 32;
    if (unitId === 'k') return celsius + 273.15;
    throw new Error('Unknown temperature unit.');
  }

  function formatNumber(value) {
    if (value === 0) return '0';
    var text = String(Number(value.toPrecision(6)));
    if (text.length > MAX_RESULT_CHARS) text = String(Number(value.toPrecision(3)));
    return text;
  }

  function convert(request) {
    if (!request || typeof request !== 'object') throw new Error('The converter needs a conversion request.');
    var category = normalizeCategory(request.category);
    if (category === null) throw new Error('Unknown conversion category.');
    var amount = parseAmount(typeof request.amount === 'string' ? request.amount : String(request.amount));
    if (typeof request.from !== 'string' || typeof request.to !== 'string') throw new Error('Pick both units.');
    var table = categoryTable(category);
    var fromUnit = null;
    var toUnit = null;
    for (var i = 0; i < table.units.length; i += 1) {
      if (table.units[i].id === request.from) fromUnit = table.units[i];
      if (table.units[i].id === request.to) toUnit = table.units[i];
    }
    if (!fromUnit || !toUnit) throw new Error('Pick both units from the same category.');


    var result;
    if (category === 'temperature') {
      var celsius = toCelsius(amount, fromUnit.id);
      if (celsius < ABSOLUTE_ZERO_CELSIUS) throw new Error('That temperature is below absolute zero, so it has no physical meaning.');
      result = fromCelsius(celsius, toUnit.id);
    } else {
      result = amount * fromUnit.factor / toUnit.factor;
    }
    if (!isFinite(result)) throw new Error('That conversion result is too large to show.');
    if (category === 'temperature' && result < ABSOLUTE_ZERO_CELSIUS) {
      throw new Error('That temperature is below absolute zero, so it has no physical meaning.');
    }

    var resultText = formatNumber(result) + ' ' + toUnit.id;

    return {
      category: category,
      fromUnit: fromUnit.id,
      toUnit: toUnit.id,
      amount: amount,
      result: result,
      resultText: resultText,
      truncated: false,
      offline: true
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
