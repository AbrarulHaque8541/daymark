(function (root) {
  'use strict';

  // Offline tip calculator glance card for the Daymark web prototype.
  // Pure local computation: no network request, no API key, no account,
  // no maintainer backend, nothing fetched, nothing saved. Stateless,
  // fail-closed validation on every input.

  var MECHANISM = 'pure local computation';
  var MAX_INPUT_CHARS = 16;
  var MAX_BILL = 1000000; // disclosed limit
  var MAX_TIP_PERCENT = 100;
  var MAX_PEOPLE = 20;

  var api = {
    mechanism: MECHANISM,
    maxInputChars: MAX_INPUT_CHARS,
    maxBill: MAX_BILL,
    maxTipPercent: MAX_TIP_PERCENT,
    maxPeople: MAX_PEOPLE,
    parsesBill: parseBill,
    parsesTipPercent: parseTipPercent,
    parsesPeople: parsePeople,
    computesTip: computeTip
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkTipCalc = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (var i = 0; i < text.length; i += 1) {
      var code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function parseNumber(input, label, maxAbs) {
    if (typeof input !== 'string') throw new Error('Enter a plain number for ' + label + '.');
    if (hasBadControlChars(input)) throw new Error('Enter a plain number for ' + label + '.');
    var trimmed = '';
    for (var i = 0; i < input.length; i += 1) {
      var ch = input.charAt(i);
      if (ch === ' ' || ch === '\t') continue;
      trimmed += ch;
    }
    if (trimmed === '') throw new Error('Enter a number for ' + label + '.');
    if (trimmed.length > MAX_INPUT_CHARS) throw new Error('That ' + label + ' is too long.');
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
        throw new Error('Enter a plain number for ' + label + ' (digits and at most one decimal point).');
      }
    }
    if (digitsBefore + digitsAfter === 0) throw new Error('Enter a plain number for ' + label + '.');
    var value = sign * Number(body);
    if (!isFinite(value) || value < 0) throw new Error(label + ' must be a non-negative number.');
    if (value > maxAbs) throw new Error(label + ' is too large (limit ' + maxAbs + ').');
    return value;
  }

  function parseBill(input) {
    return parseNumber(input, 'the bill', MAX_BILL);
  }

  function parseTipPercent(input) {
    if (typeof input !== 'string' || input.trim() === '') return 15; // default
    var value = parseNumber(input, 'the tip percent', MAX_TIP_PERCENT);
    if (value > MAX_TIP_PERCENT) throw new Error('Tip percent cannot exceed 100.');
    return value;
  }

  function parsePeople(input) {
    if (typeof input !== 'string' || input.trim() === '') return 1;
    var value = parseNumber(input, 'the number of people', MAX_PEOPLE);
    if (value !== Math.floor(value) || value < 1) throw new Error('Number of people must be a whole number from 1 to 20.');
    return value;
  }

  function computeTip(request) {
    if (!request || typeof request !== 'object') throw new Error('The calculator needs a request.');
    var bill = parseBill(typeof request.bill === 'string' ? request.bill : String(request.bill || ''));
    var tipPercent = parseTipPercent(typeof request.tipPercent === 'string' ? request.tipPercent : String(request.tipPercent || ''));
    var people = parsePeople(typeof request.people === 'string' ? request.people : String(request.people || ''));
    var tip = bill * tipPercent / 100;
    var total = bill + tip;
    var perPerson = total / people;
    if (!isFinite(tip) || !isFinite(total) || !isFinite(perPerson)) throw new Error('That calculation result is too large to show.');
    function fmt(n) { return Number(n.toFixed(2)).toString(); }
    return {
      bill: bill,
      tipPercent: tipPercent,
      people: people,
      tip: tip,
      total: total,
      perPerson: perPerson,
      tipText: fmt(tip),
      totalText: fmt(total),
      perPersonText: fmt(perPerson),
      offline: true
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
