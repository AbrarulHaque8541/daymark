(function (root) {
  'use strict';

  // Keyless affirmation glance card for the Daymark web prototype.
  // Pure local list — no network, no API key, nothing saved on the device.
  // One tap returns one short positive affirmation for a quick mental reset.
  var MAX_CHARS = 280;
  var AFFIRMATIONS = [
    'You are capable of more than you know.',
    'Small steps still move you forward.',
    'Your focus is a gift you give yourself.',
    'Progress, not perfection, is the goal.',
    'You have already begun by showing up.',
    'Calm attention beats frantic effort.',
    'One clear task is better than ten vague ones.',
    'You are allowed to rest and still be productive.',
    'Your best work comes from a steady mind.',
    'Today is a fresh page. Write something kind on it.'
  ];

  var api = {
    mechanism: 'local list',
    maxChars: MAX_CHARS,
    affirmations: AFFIRMATIONS.slice(),
    picksAffirmation: pickAffirmation,
    truncatesWithHonesty: truncateWithHonesty
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkAffirmation = api;

  function truncateWithHonesty(text, maxChars) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars), truncated: true };
  }

  function pickAffirmation(seed) {
    var list = AFFIRMATIONS;
    if (!list.length) throw new Error('No affirmations available.');
    var index = 0;
    if (typeof seed === 'number' && isFinite(seed)) {
      index = Math.abs(Math.floor(seed)) % list.length;
    } else {
      index = Math.floor(Math.random() * list.length);
    }
    var raw = list[index];
    var honest = truncateWithHonesty(raw, MAX_CHARS);
    return {
      text: honest.text,
      truncated: honest.truncated,
      index: index
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
