'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let finalSpace;
if (typeof require === 'function') {
  finalSpace = require('../final-space-logic.js');
}
if (!finalSpace) finalSpace = globalThis.DaymarkFinalSpace;

function cleanEntry(overrides) {
  return Object.assign({
    id: '12',
    name: 'Biskit',
    status: 'Alive',
    species: 'Tiger Tiger',
    gender: 'Male',
    hair: 'White and black',
    origin: 'Unknown',
    alias: ['Biskit the Tiger Tiger', 'Tiny Crumble Bear (by Gary)'],
    abilities: ['Technical expertise', 'Powerful roar'],
    img_url: 'https://finalspaceapi.com/api/character/avatar/biskit.png'
  }, overrides || {});
}

function cleanEnvelope(overrides) {
  return [cleanEntry(overrides)];
}

function streamBody(body) {
  const bytes = new TextEncoder().encode(body);
  let sent = false;
  return {
    cancel() {},
    getReader() {
      return {
        read: async () => {
          if (sent) return { done: true };
          sent = true;
          return { done: false, value: bytes };
        },
        cancel: async () => {}
      };
    }
  };
}

function textResponse(body) {
  return {
    ok: true,
    status: 200,
    body: streamBody(body),
    text: async () => body
  };
}

test('the module parses a clean character list', () => {
  const parsed = finalSpace.parsesCharacters(cleanEnvelope());
  assert.equal(parsed.characters.length, 1);
  assert.equal(parsed.dropped, 0);
  const character = parsed.characters[0];
  assert.equal(character.id, 12);
  assert.equal(character.name, 'Biskit');
  assert.equal(character.status, 'Alive');
  assert.equal(character.species, 'Tiger Tiger');
  assert.equal(character.gender, 'Male');
  assert.equal(character.hair, 'White and black');
  assert.equal(character.origin, 'Unknown');
  assert.deepEqual(character.alias, ['Biskit the Tiger Tiger', 'Tiny Crumble Bear (by Gary)']);
  assert.deepEqual(character.abilities, ['Technical expertise', 'Powerful roar']);
  assert.equal(character.avatarUrl, 'https://finalspaceapi.com/api/character/avatar/biskit.png');
});

test('a non-array or empty list is refused', () => {
  assert.throws(() => finalSpace.parsesCharacters(null), /malformed/);
  assert.throws(() => finalSpace.parsesCharacters({}), /malformed/);
  assert.throws(() => finalSpace.parsesCharacters('x'), /malformed/);
  assert.throws(() => finalSpace.parsesCharacters([]), /malformed|no readable/);
});

test('an oversized list is refused', () => {
  const big = [];
  for (let i = 0; i < 101; i += 1) big.push(cleanEntry());
  assert.throws(() => finalSpace.parsesCharacters(big), /malformed/);
});

test('a dirty required core drops the whole entry', () => {
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ id: 'abc' })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ id: 12 })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ id: '9999999' })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ name: '' })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ name: 'A'.repeat(81) })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ status: null })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ species: 42 })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ name: 'Bad\u0007Name' })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ name: ' Bad ' })]), /no readable/);
  assert.throws(() => finalSpace.parsesCharacters(['not an object']), /no readable/);
});

test('dirty entries are dropped with an honest count', () => {
  const parsed = finalSpace.parsesCharacters([cleanEntry({ id: 'broken' }), cleanEntry({ id: '3' }), 'junk']);
  assert.equal(parsed.characters.length, 1);
  assert.equal(parsed.characters[0].id, 3);
  assert.equal(parsed.dropped, 2);
});

test('zero clean survivors is refused', () => {
  assert.throws(() => finalSpace.parsesCharacters([cleanEntry({ id: 'broken' })]), /no readable characters/);
});

test('a payload of only junk is refused', () => {
  assert.throws(() => finalSpace.parsesCharacters([null, 7, 'x']), /no readable/);
});

test('dirty optional fields degrade to null without dropping the entry', () => {
  const parsed = finalSpace.parsesCharacters([cleanEntry({
    gender: 9, hair: 'A'.repeat(81), origin: null, alias: 'not-a-list',
    abilities: {}, img_url: 'https://evil.example.com/avatar.png'
  })]);
  const character = parsed.characters[0];
  assert.equal(character.gender, null);
  assert.equal(character.hair, null);
  assert.equal(character.origin, null);
  assert.equal(character.alias, null);
  assert.equal(character.abilities, null);
  assert.equal(character.avatarUrl, null);
});

test('dirty list members are skipped and clean ones survive', () => {
  const parsed = finalSpace.parsesCharacters([cleanEntry({ alias: ['ok', 5, null, 'also ok'] })]);
  assert.deepEqual(parsed.characters[0].alias, ['ok', 'also ok']);
});

test('an alias list with no clean members degrades to null', () => {
  const parsed = finalSpace.parsesCharacters([cleanEntry({ alias: ['', 5] })]);
  assert.equal(parsed.characters[0].alias, null);
});

test('list entries are capped', () => {
  const alias = [];
  for (let i = 0; i < 15; i += 1) alias.push('name' + i);
  const parsed = finalSpace.parsesCharacters([cleanEntry({ alias: alias })]);
  assert.equal(parsed.characters[0].alias.length, 10);
});

test('the avatar only accepts the pinned same-host prefix', () => {
  assert.equal(
    finalSpace.parsesCharacter(cleanEntry()).avatarUrl,
    'https://finalspaceapi.com/api/character/avatar/biskit.png'
  );
  assert.equal(finalSpace.parsesAvatar('https://cdn.example.com/api/character/avatar/x.png'), null);
  assert.equal(finalSpace.parsesAvatar('https://finalspaceapi.com/api/character/avatar//x.png'), null);
  assert.equal(finalSpace.parsesAvatar('https://finalspaceapi.com/api/character/avatar/x.txt'), null);
  assert.equal(finalSpace.parsesAvatar('https://finalspaceapi.com/api/character/avatar/'), null);
  assert.equal(finalSpace.parsesAvatar('https://finalspaceapi.com/api/character/avatar/x y.png'), null);
  assert.equal(
    finalSpace.parsesAvatar('https://finalspaceapi.com/api/character/avatar/good.jpg'),
    'https://finalspaceapi.com/api/character/avatar/good.jpg'
  );
});

test('the pick draws deterministically from an injected rng', () => {
  const raw = [];
  for (let i = 1; i <= 5; i += 1) raw.push(cleanEntry({ id: String(i), name: 'Name' + i }));
  const parsed = finalSpace.parsesCharacters(raw).characters;
  assert.equal(finalSpace.picksCharacter(parsed, () => 0).id, 1);
  assert.equal(finalSpace.picksCharacter(parsed, () => 0.999).id, 5);
  assert.equal(finalSpace.picksCharacter(parsed, () => 0.5).id, 3);
});

test('the pick refuses an empty list', () => {
  assert.throws(() => finalSpace.picksCharacter([], () => 0.5), /malformed/);
});

test('classifiesError maps failures to friendly typed messages', () => {
  const mk = (message) => ({ message: message });
  assert.match(finalSpace.classifiesError(mk('HTTP 429')), /limited this request/);
  assert.match(finalSpace.classifiesError(mk('HTTP 404')), /rejected the request/);
  assert.match(finalSpace.classifiesError(mk('HTTP 503')), /server problem/);
  assert.match(finalSpace.classifiesError(mk('The request timed out.')), /timed out/);
  assert.match(finalSpace.classifiesError(mk('The Final Space data was too large to read safely. Try again later.')), /too large/);
  assert.match(finalSpace.classifiesError(mk('The Final Space response was malformed.')), /could not be read/);
  assert.match(finalSpace.classifiesError(mk('fetch is unavailable in this environment.')), /unavailable in this environment/);
  assert.equal(finalSpace.classifiesError(mk('something else entirely')), null);
});

test('fetchCharacter parses a clean live-shaped envelope end to end', async () => {
  let used = null;
  const fetchImpl = async (url, init) => {
    used = { url: url, init: init };
    return textResponse(JSON.stringify(cleanEnvelope()));
  };
  const picked = await finalSpace.fetchesCharacter(fetchImpl);
  assert.equal(picked.id, 12);
  assert.equal(picked.name, 'Biskit');
  assert.equal(used.url, 'https://finalspaceapi.com/api/v0/character/');
  assert.equal(used.init.cache, 'no-store');
  assert.equal(used.init.credentials, 'omit');
  assert.equal(used.init.referrerPolicy, 'no-referrer');
  assert.equal(used.init.redirect, 'error');
  assert.equal(used.init.headers['Accept'], 'application/json');
});

test('fetchCharacter reports an honest dropped count for a mixed envelope', async () => {
  const mixed = [cleanEntry({ id: 'bad' }), cleanEntry({ id: '4', name: 'AVOCATO' })];
  const fetchImpl = async () => textResponse(JSON.stringify(mixed));
  const picked = await finalSpace.fetchesCharacter(fetchImpl);
  assert.equal(picked.name, 'AVOCATO');
  assert.equal(picked.dropped, 1);
  assert.equal(picked.total, 1);
});

test('fetchCharacter fails with a friendly typed error on HTTP 500', async () => {
  const fetchImpl = async () => ({ ok: false, status: 500, body: streamBody('') });
  const error = await new Promise((resolve) => {
    finalSpace.fetchesCharacter(fetchImpl).then(() => resolve(null), (e) => resolve(e));
  });
  assert.ok(error, 'the fetch rejected');
  assert.match(String(error.message), /server problem/);
  assert.equal(error.originalMessage, 'HTTP 500');
});

test('fetchCharacter refuses a fetch-less environment with a typed error', async () => {
  const error = await new Promise((resolve) => {
    finalSpace.fetchesCharacter(undefined).then(() => resolve(null), (e) => resolve(e));
  });
  assert.ok(error, 'the fetch rejected');
  assert.match(String(error.message), /unavailable in this environment/);
});

test('fetchCharacter refuses an HTTP 404 with a typed error', async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, body: streamBody('') });
  const error = await new Promise((resolve) => {
    finalSpace.fetchesCharacter(fetchImpl).then(() => resolve(null), (e) => resolve(e));
  });
  assert.ok(error, 'the fetch rejected');
  assert.match(String(error.message), /rejected the request/);
  assert.equal(error.originalMessage, 'HTTP 404');
});

test('fetchCharacter clears the timeout timer after success', async () => {
  let cleared = false;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const originalAbortController = globalThis.AbortController;
  globalThis.setTimeout = () => 42;
  globalThis.clearTimeout = () => { cleared = true; };
  globalThis.AbortController = function () { this.signal = {}; this.abort = () => {}; };
  try {
    const fetchImpl = async () => textResponse(JSON.stringify(cleanEnvelope()));
    const picked = await finalSpace.fetchesCharacter(fetchImpl);
    assert.equal(picked.id, 12);
    assert.equal(cleared, true, 'the abort timer was cleared');
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
    if (originalAbortController === undefined) delete globalThis.AbortController;
    else globalThis.AbortController = originalAbortController;
  }
});
