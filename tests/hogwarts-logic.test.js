'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let hogwarts;
if (typeof require === 'function') {
  hogwarts = require('../hogwarts-logic.js');
}
if (!hogwarts) hogwarts = globalThis.DaymarkHogwarts;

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
    name: 'Harry Potter',
    house: 'Gryffindor',
    species: 'human',
    gender: 'male',
    dateOfBirth: '31-07-1980',
    yearOfBirth: 1980,
    wizard: true,
    ancestry: 'half-blood',
    eyeColour: 'green',
    hairColour: 'black',
    wand: { wood: 'holly', core: 'phoenix tail feather', length: 11 },
    patronus: 'stag',
    hogwartsStudent: true,
    hogwartsStaff: false,
    actor: 'Daniel Radcliffe',
    alternate_actors: [],
    alive: true,
    image: 'https://ik.imagekit.io/hpapi/harry.jpg'
  };
  return Object.assign({}, base, overrides || {});
}

test('parsesHouse accepts only the pinned whitelist houses', () => {
  for (const house of hogwarts.houses) {
    assert.equal(hogwarts.parsesHouse(house), house, 'whitelist house survives: ' + house);
  }
  assert.equal(hogwarts.parsesHouse('gryffindor'), null, 'the house echo is case-sensitive');
  assert.equal(hogwarts.parsesHouse('Durmstrang'), null);
  assert.equal(hogwarts.parsesHouse(''), null, 'the empty house string degrades');
  assert.equal(hogwarts.parsesHouse(' Gryffindor'), null);
  assert.equal(hogwarts.parsesHouse('Gryffindor '), null);
  assert.equal(hogwarts.parsesHouse(42), null);
  assert.equal(hogwarts.parsesHouse(null), null);
  assert.equal(hogwarts.parsesHouse(undefined), null);
});

test('parsesCharacter accepts a clean entry and echoes the optional core', () => {
  const entry = hogwarts.parsesCharacter(cleanEntry());
  assert.equal(entry.name, 'Harry Potter');
  assert.equal(entry.house, 'Gryffindor');
  assert.equal(entry.species, 'human');
  assert.equal(entry.ancestry, 'half-blood');
  assert.equal(entry.actor, 'Daniel Radcliffe');
  assert.equal(entry.patronus, 'stag');
  assert.equal(entry.wizard, true);
  assert.equal(entry.yearOfBirth, 1980);
  assert.equal(entry.wandWood, 'holly');
  assert.equal(entry.wandCore, 'phoenix tail feather');
});

test('parsesCharacter requires a clean name and degrades every optional field honestly', () => {
  assert.equal(hogwarts.parsesCharacter(cleanEntry({ name: '' })), null);
  assert.equal(hogwarts.parsesCharacter(cleanEntry({ name: ' ' + 'x' })), null);
  assert.equal(hogwarts.parsesCharacter(cleanEntry({ name: 'x'.repeat(121) })), null);
  assert.equal(hogwarts.parsesCharacter(cleanEntry({ name: 'line\nbreak' })), null);
  const degraded = hogwarts.parsesCharacter(cleanEntry({
    house: 'Durmstrang',
    species: 42,
    actor: ' padded',
    patronus: '',
    wizard: 'yes',
    yearOfBirth: 42,
    wand: { wood: 'vine', core: 42, length: 10.75 }
  }));
  assert.equal(degraded.name, 'Harry Potter');
  assert.equal(degraded.house, null);
  assert.equal(degraded.species, null);
  assert.equal(degraded.actor, null);
  assert.equal(degraded.patronus, null);
  assert.equal(degraded.wizard, null);
  assert.equal(degraded.yearOfBirth, null);
  assert.equal(degraded.wandWood, 'vine', 'a clean wand wood still survives');
  assert.equal(degraded.wandCore, null, 'a dirty wand core degrades');
  assert.equal(hogwarts.parsesCharacter(null), null);
  assert.equal(hogwarts.parsesCharacter('text'), null);
  assert.equal(hogwarts.parsesCharacter([]), null);
});

test('parsesCharacter never produces a portrait URL', () => {
  const entry = hogwarts.parsesCharacter(cleanEntry());
  const keys = Object.keys(entry);
  for (const key of keys) {
    assert.equal(/image|img|portrait/i.test(key), false, 'no image field is produced: ' + key);
  }
});

test('parsesCharacters drops dirty entries with an honest count', () => {
  const parsed = hogwarts.parsesCharacters([
    cleanEntry(),
    cleanEntry({ name: 42 }),
    cleanEntry({ name: null }),
    cleanEntry()
  ]);
  assert.equal(parsed.characters.length, 2);
  assert.equal(parsed.dropped, 2);
  assert.equal(parsed.total, undefined);
});

test('parsesCharacters refuses malformed payloads and zero survivors', () => {
  assert.throws(() => hogwarts.parsesCharacters(null), /malformed/);
  assert.throws(() => hogwarts.parsesCharacters({ name: 'Harry' }), /malformed/);
  assert.throws(() => hogwarts.parsesCharacters('nope'), /malformed/);
  assert.throws(() => hogwarts.parsesCharacters([]), /malformed/);
  assert.throws(() => hogwarts.parsesCharacters([cleanEntry({ name: '' })]), /no readable characters/);
  const tooMany = [];
  for (let i = 0; i < 501; i += 1) tooMany.push(cleanEntry());
  assert.throws(() => hogwarts.parsesCharacters(tooMany), /malformed/);
});

test('picksCharacter is deterministic under an injectable rng and bounded', () => {
  const entries = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];
  assert.equal(hogwarts.picksCharacter(entries, () => 0).name, 'a');
  assert.equal(hogwarts.picksCharacter(entries, () => 0.5).name, 'b');
  assert.equal(hogwarts.picksCharacter(entries, () => 0.999).name, 'c');
  assert.equal(hogwarts.picksCharacter(entries, () => 5).name, 'a');
  assert.equal(hogwarts.picksCharacter(entries, () => NaN).name, 'a');
  assert.throws(() => hogwarts.picksCharacter([], () => 0), /malformed/);
  assert.throws(() => hogwarts.picksCharacter('nope', null), /malformed/);
});

test('classifiesError maps failure classes to friendly messages', () => {
  assert.ok(hogwarts.classifiesError(new Error('HTTP 429')).indexOf('limited') !== -1);
  assert.ok(hogwarts.classifiesError(new Error('HTTP 404')).indexOf('rejected') !== -1);
  assert.ok(hogwarts.classifiesError(new Error('HTTP 503')).indexOf('server problem') !== -1);
  assert.ok(hogwarts.classifiesError(new Error('request timed out')).indexOf('timed out') !== -1);
  assert.ok(hogwarts.classifiesError(new Error('data was too large')).indexOf('too large') !== -1);
  assert.ok(hogwarts.classifiesError(new Error('response was malformed')).indexOf('could not be read') !== -1);
  assert.ok(hogwarts.classifiesError(new Error('fetch is unavailable in this environment.')).indexOf('unavailable in this environment') !== -1);
  assert.equal(hogwarts.classifiesError(new Error('mystery')), null);
  assert.equal(hogwarts.classifiesError(null), null);
});

test('fetchesHogwarts loads a real entry from a stubbed fetch on the pinned URL', async () => {
  const calls = [];
  const response = {
    ok: true,
    status: 200,
    body: makeBody(JSON.stringify([
      cleanEntry(),
      cleanEntry({ name: 'Hermione Granger' }),
      cleanEntry({ name: 42 })
    ]))
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url: url, init: init });
    return response;
  };
  const entry = await hogwarts.fetchesHogwarts(fetchImpl, () => 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://hp-api.onrender.com/api/characters');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].init.redirect, 'error');
  assert.ok(entry.name, 'an entry is returned');
  assert.equal(entry.dropped, 1);
  assert.equal(entry.total, 2);
});

test('fetchesHogwarts refuses non-200 responses with a typed friendly error', async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, body: makeBody('') });
  let caught = null;
  try {
    await hogwarts.fetchesHogwarts(fetchImpl, () => 0);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('rejected') !== -1);
  assert.equal(caught.originalMessage, 'HTTP 404');
});

test('fetchesHogwarts refuses a fetch-less environment with a typed error', async () => {
  let caught = null;
  try {
    await hogwarts.fetchesHogwarts(null, () => 0);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('unavailable in this environment') !== -1);
});
