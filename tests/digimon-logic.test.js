'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let digimon;
if (typeof require === 'function') {
  digimon = require('../digimon-logic.js');
}
if (!digimon) digimon = globalThis.DaymarkDigimon;

function makeBody(text) {
  const bytes = new TextEncoder().encode(text);
  let sent = false;
  return {
    getReader() {
      return {
        read() {
          if (sent) return Promise.resolve({ done: true });
          sent = true;
          return Promise.resolve({ done: false, value: bytes });
        },
        cancel() { return Promise.resolve(); }
      };
    },
    cancel() { return Promise.resolve(); }
  };
}

function cleanEntry(overrides) {
  const base = {
    name: 'Agumon',
    img: 'https://digimon.shadowsmith.com/img/agumon.jpg',
    level: 'Rookie'
  };
  return Object.assign({}, base, overrides || {});
}

test('parsesLevel accepts only the pinned whitelist levels', () => {
  for (const level of digimon.levels) {
    assert.equal(digimon.parsesLevel(level), level, 'whitelist level survives: ' + level);
  }
  assert.equal(digimon.parsesLevel('rookie'), null, 'the level echo is case-sensitive');
  assert.equal(digimon.parsesLevel('God'), null);
  assert.equal(digimon.parsesLevel(' Rookie'), null);
  assert.equal(digimon.parsesLevel('Rookie '), null);
  assert.equal(digimon.parsesLevel('Rookie\nChampion'), null);
  assert.equal(digimon.parsesLevel(''), null);
  assert.equal(digimon.parsesLevel(42), null);
  assert.equal(digimon.parsesLevel(null), null);
  assert.equal(digimon.parsesLevel(undefined), null);
});

test('parsesImageUrl accepts only the pinned provider image prefix', () => {
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/agumon.jpg'),
    'https://digimon.shadowsmith.com/img/agumon.jpg');
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/gabumon.png'),
    'https://digimon.shadowsmith.com/img/gabumon.png');
  assert.equal(digimon.parsesImageUrl('https://evil.example/img/agumon.jpg'), null);
  assert.equal(digimon.parsesImageUrl('http://digimon.shadowsmith.com/img/agumon.jpg'), null);
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img//agumon.jpg'), null);
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/agumon.jpeg'), null);
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/agumon.svg'), null);
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/.jpg'), null);
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/ag umon.jpg'), null);
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/' + 'a'.repeat(300) + '.jpg'), null);
  assert.equal(digimon.parsesImageUrl('https://digimon.shadowsmith.com/img/agumon.jpg?size=big'), null);
  assert.equal(digimon.parsesImageUrl(42), null);
  assert.equal(digimon.parsesImageUrl(null), null);
});

test('parsesDigimon accepts a clean entry with the required core', () => {
  const entry = digimon.parsesDigimon(cleanEntry());
  assert.equal(entry.name, 'Agumon');
  assert.equal(entry.level, 'Rookie');
  assert.equal(entry.imageUrl, 'https://digimon.shadowsmith.com/img/agumon.jpg');
});

test('parsesDigimon requires a clean name, level and pinned image', () => {
  assert.equal(digimon.parsesDigimon(cleanEntry({ name: '' })), null);
  assert.equal(digimon.parsesDigimon(cleanEntry({ name: ' ' + 'x' })), null);
  assert.equal(digimon.parsesDigimon(cleanEntry({ name: 'x'.repeat(81) })), null);
  assert.equal(digimon.parsesDigimon(cleanEntry({ name: 'line\nbreak' })), null);
  assert.equal(digimon.parsesDigimon(cleanEntry({ level: 'Ultra Mega' })), null);
  assert.equal(digimon.parsesDigimon(cleanEntry({ img: 'https://evil.example/x.jpg' })), null);
  assert.equal(digimon.parsesDigimon(null), null);
  assert.equal(digimon.parsesDigimon('text'), null);
  assert.equal(digimon.parsesDigimon([]), null);
});

test('parsesDigimons drops dirty entries with an honest count', () => {
  const parsed = digimon.parsesDigimons([
    cleanEntry(),
    cleanEntry({ name: 42 }),
    cleanEntry({ level: 'Legend' }),
    cleanEntry({ img: 'https://evil.example/x.jpg' })
  ]);
  assert.equal(parsed.digimons.length, 1);
  assert.equal(parsed.dropped, 3);
  assert.equal(parsed.total, undefined);
});

test('parsesDigimons refuses malformed payloads and zero survivors', () => {
  assert.throws(() => digimon.parsesDigimons(null), /malformed/);
  assert.throws(() => digimon.parsesDigimons({ name: 'Agumon' }), /malformed/);
  assert.throws(() => digimon.parsesDigimons('nope'), /malformed/);
  assert.throws(() => digimon.parsesDigimons([]), /malformed/);
  assert.throws(() => digimon.parsesDigimons([cleanEntry({ name: '' })]), /no readable Digimon/);
  const tooMany = [];
  for (let i = 0; i < 301; i += 1) tooMany.push(cleanEntry());
  assert.throws(() => digimon.parsesDigimons(tooMany), /malformed/);
});

test('picksDigimon is deterministic under an injectable rng and bounded', () => {
  const entries = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];
  assert.equal(digimon.picksDigimon(entries, () => 0).name, 'a');
  assert.equal(digimon.picksDigimon(entries, () => 0.5).name, 'b');
  assert.equal(digimon.picksDigimon(entries, () => 0.999).name, 'c');
  assert.equal(digimon.picksDigimon(entries, () => 5).name, 'a');
  assert.equal(digimon.picksDigimon(entries, () => NaN).name, 'a');
  assert.throws(() => digimon.picksDigimon([], () => 0), /malformed/);
  assert.throws(() => digimon.picksDigimon('nope', null), /malformed/);
});

test('classifiesError maps failure classes to friendly messages', () => {
  assert.ok(digimon.classifiesError(new Error('HTTP 429')).indexOf('limited') !== -1);
  assert.ok(digimon.classifiesError(new Error('HTTP 404')).indexOf('rejected') !== -1);
  assert.ok(digimon.classifiesError(new Error('HTTP 503')).indexOf('server problem') !== -1);
  assert.ok(digimon.classifiesError(new Error('request timed out')).indexOf('timed out') !== -1);
  assert.ok(digimon.classifiesError(new Error('data was too large')).indexOf('too large') !== -1);
  assert.ok(digimon.classifiesError(new Error('response was malformed')).indexOf('could not be read') !== -1);
  assert.ok(digimon.classifiesError(new Error('fetch is unavailable in this environment.')).indexOf('unavailable in this environment') !== -1);
  assert.equal(digimon.classifiesError(new Error('mystery')), null);
  assert.equal(digimon.classifiesError(null), null);
});

test('fetchesDigimon loads a real entry from a stubbed fetch on the pinned URL', async () => {
  const calls = [];
  const response = {
    ok: true,
    status: 200,
    body: makeBody(JSON.stringify([
      cleanEntry(),
      cleanEntry({ name: 'Gabumon', img: 'https://digimon.shadowsmith.com/img/gabumon.jpg', level: 'Rookie' }),
      cleanEntry({ name: 42 })
    ]))
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url: url, init: init });
    return response;
  };
  const entry = await digimon.fetchesDigimon(fetchImpl, () => 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://digimon-api.vercel.app/api/digimon');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].init.redirect, 'error');
  assert.ok(entry.name, 'an entry is returned');
  assert.ok(digimon.levels.indexOf(entry.level) !== -1, 'the rendered level is whitelisted');
  assert.equal(entry.dropped, 1);
  assert.equal(entry.total, 2);
});

test('fetchesDigimon refuses non-200 responses with a typed friendly error', async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, body: makeBody('') });
  let caught = null;
  try {
    await digimon.fetchesDigimon(fetchImpl, () => 0);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('rejected') !== -1);
  assert.equal(caught.originalMessage, 'HTTP 404');
});

test('fetchesDigimon refuses a fetch-less environment with a typed error', async () => {
  let caught = null;
  try {
    await digimon.fetchesDigimon(null, () => 0);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('unavailable in this environment') !== -1);
});
