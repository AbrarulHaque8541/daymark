(function (root) {
  'use strict';

  // Offline dice & coin glance card for the Daymark web prototype.
  // Pure local computation: no network, no API key, nothing saved.
  // Fail-closed validation on all inputs.

  var MECHANISM = 'pure local computation';

  var FACES = [2, 4, 6, 8, 10, 12, 20, 100];
  var MAX_DICE = 10;
  var MAX_MODIFIER = 1000;

  var api = {
    mechanism: MECHANISM,
    faces: FACES.slice(),
    maxDice: MAX_DICE,
    maxModifier: MAX_MODIFIER,
    normalizesFaces: normalizeFaces,
    normalizesCount: normalizeCount,
    normalizesModifier: normalizeModifier,
    rolls: roll
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkDice = api;

  function normalizeFaces(value) {
    var n = Number(value);
    if (!Number.isInteger(n) || FACES.indexOf(n) === -1) return null;
    return n;
  }

  function normalizeCount(value) {
    var n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > MAX_DICE) return null;
    return n;
  }

  function normalizeModifier(value) {
    if (value === undefined || value === null || String(value).trim() === '') return 0;
    var n = Number(value);
    if (!Number.isInteger(n) || Math.abs(n) > MAX_MODIFIER) return null;
    return n;
  }

  function roll(faces, count, modifier) {
    var f = normalizeFaces(faces);
    var c = normalizeCount(count);
    var m = normalizeModifier(modifier);
    if (f === null || c === null || m === null) return null;
    var rolls = [];
    var total = m;
    for (var i = 0; i < c; i++) {
      var r = Math.floor(Math.random() * f) + 1;
      rolls.push(r);
      total += r;
    }
    return {
      faces: f,
      count: c,
      modifier: m,
      rolls: rolls,
      total: total,
      summary: c + 'd' + f + (m ? (m > 0 ? '+' : '') + m : '') + ' = ' + total
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
