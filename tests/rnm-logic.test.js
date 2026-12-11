'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../rnm-logic.js');
}
if (!logic) logic = globalThis.DaymarkRnm;

function makeStreamResponse(text, ok, status) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) bytes.push(text.charCodeAt(i) & 0xff);
  let served = false;
  const chunk = new Uint8Array(bytes);
  return {
    ok: ok === undefined ? true : ok,
    status: status === undefined ? 200 : status,
    body: {
      getReader() {
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: chunk });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

function cleanCharacter(overrides) {
  const character = {
    id: 1,
    name: 'Rick Sanchez',
    status: 'Alive',
    species: 'Human',
    type: '',
    gender: 'Male',
    origin: { name: 'Earth (C-137)', url: 'https://rickandmortyapi.com/api/location/1' },
    location: { name: 'Citadel of Ricks', url: 'https://rickandmortyapi.com/api/location/3' },
    image: 'https://rickandmortyapi.com/api/character/avatar/1.jpeg',
    episode: [
      'https://rickandmortyapi.com/api/episode/1',
      'https://rickandmortyapi.com/api/episode/2',
      'https://rickandmortyapi.com/api/episode/3'
    ],
    url: 'https://rickandmortyapi.com/api/character/1'
  };
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete character[key];
      else character[key] = overrides[key];
    }
  }
  return character;
}

test('parsesCharacter: accepts a clean record and shapes every field', () => {
  const character = logic.parsesCharacter(cleanCharacter(), 1);
  assert.strictEqual(character.id, 1);
  assert.strictEqual(character.name, 'Rick Sanchez');
  assert.strictEqual(character.status, 'Alive');
  assert.strictEqual(character.species, 'Human');
  assert.strictEqual(character.gender, 'Male');
  assert.strictEqual(character.type, '');
  assert.strictEqual(character.typeTruncated, false);
  assert.strictEqual(character.episodesCount, 3);
  assert.strictEqual(character.image, 'https://rickandmortyapi.com/api/character/avatar/1.jpeg');
  assert.strictEqual(character.url, 'https://rickandmortyapi.com/api/character/1');
  assert.strictEqual(character.origin.name, 'Earth (C-137)');
  assert.strictEqual(character.origin.url, 'https://rickandmortyapi.com/api/location/1');
  assert.strictEqual(character.location.name, 'Citadel of Ricks');
  assert.strictEqual(character.locationTruncated, undefined);
  assert.strictEqual(character.nameTruncated, false);
  assert.strictEqual(character.statusTruncated, false);
});

test('parsesCharacter: the requested id must match the record url', () => {
  assert.throws(() => logic.parsesCharacter(cleanCharacter(), 2), /malformed/);
  const ok = logic.parsesCharacter(cleanCharacter({
    url: 'https://rickandmortyapi.com/api/character/826',
    image: 'https://rickandmortyapi.com/api/character/avatar/826.jpeg'
  }), 826);
  assert.strictEqual(ok.id, 826);
});

test('parsesCharacter: rejects non-object payloads and a bad requested id', () => {
  assert.throws(() => logic.parsesCharacter(null, 1), /malformed/);
  assert.throws(() => logic.parsesCharacter('rick', 1), /malformed/);
  assert.throws(() => logic.parsesCharacter([cleanCharacter()], 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter(), 0), /between 1 and 826/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter(), 827), /between 1 and 826/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter(), 'abc'), /between 1 and 826/);
});

test('parsesCharacter: rejects dirty character records', () => {
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ name: '' }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ name: 'bad' + String.fromCharCode(3) }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ name: undefined }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ url: 'https://rickandmortyapi.com/api/character/9' }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ status: 42 }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ species: '' }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ gender: 'bad' + String.fromCharCode(7) }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ image: 'https://evil.example.com/avatar/1.jpeg' }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ image: 'https://rickandmortyapi.com/api/character/avatar/1.png' }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ image: 'https://rickandmortyapi.com/api/character/avatar/../../1.jpeg' }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ episode: 'three' }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ episode: ['https://evil.example.com/episode/1'] }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ episode: ['https://rickandmortyapi.com/api/episode/1/'] }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ episode: new Array(81).fill('https://rickandmortyapi.com/api/episode/1') }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ type: 5 }), 1), /malformed/);
  assert.throws(() => logic.parsesCharacter(cleanCharacter({ type: 'bad' + String.fromCharCode(1) }), 1), /malformed/);
});

test('parsesCharacter: a type is kept, an empty type is honest no-type', () => {
  const typed = logic.parsesCharacter(cleanCharacter({ type: 'Passing Butter Robot' }), 1);
  assert.strictEqual(typed.type, 'Passing Butter Robot');
  assert.strictEqual(typed.typeTruncated, false);
  const empty = logic.parsesCharacter(cleanCharacter({ type: '' }), 1);
  assert.strictEqual(empty.type, '');
  const dropped = logic.parsesCharacter(cleanCharacter({ type: null }), 1);
  assert.strictEqual(dropped.type, '');
  const omitted = logic.parsesCharacter(cleanCharacter({ type: undefined }), 1);
  assert.strictEqual(omitted.type, '');
});

test('parsesCharacter: a dirty place is dropped, never invented', () => {
  const dirty = logic.parsesCharacter(cleanCharacter({
    origin: { name: 'Nowhere', url: 'https://evil.example.com/location/1' }
  }), 1);
  assert.strictEqual(dirty.origin, null);
  const foreign = logic.parsesCharacter(cleanCharacter({
    location: { name: 'Somewhere', url: 'https://swapi.dev/api/planets/1/' }
  }), 1);
  assert.strictEqual(foreign.location, null);
  const bare = logic.parsesCharacter(cleanCharacter({ origin: undefined, location: null }), 1);
  assert.strictEqual(bare.origin, null);
  assert.strictEqual(bare.location, null);
  const noName = logic.parsesCharacter(cleanCharacter({
    origin: { url: 'https://rickandmortyapi.com/api/location/1' }
  }), 1);
  assert.strictEqual(noName.origin, null);
});

test('parsesCharacter: oversized names and places are truncated with honest flags', () => {
  const character = logic.parsesCharacter(cleanCharacter({ name: 'n'.repeat(150) }), 1);
  assert.strictEqual(character.name.length, 103);
  assert.strictEqual(character.nameTruncated, true);
  const exact = logic.parsesCharacter(cleanCharacter({ name: 'n'.repeat(100) }), 1);
  assert.strictEqual(exact.nameTruncated, false);
  const place = logic.parsesCharacter(cleanCharacter({
    origin: { name: 'p'.repeat(200), url: 'https://rickandmortyapi.com/api/location/1' }
  }), 1);
  assert.strictEqual(place.origin.name.length, 123);
  assert.strictEqual(place.origin.nameTruncated, true);
  const longType = logic.parsesCharacter(cleanCharacter({ type: 't'.repeat(100) }), 1);
  assert.strictEqual(longType.type.length, 63);
  assert.strictEqual(longType.typeTruncated, true);
});

test('picksRandomId: the rng draws stay in the pinned 1..826 range and are honored', () => {
  assert.strictEqual(logic.picksRandomId(() => 0), 1);
  assert.strictEqual(logic.picksRandomId(() => 0.999), 826);
  const mid = logic.picksRandomId(() => 0.5);
  assert.ok(mid >= 1 && mid <= 826);
});

test('picksRandomId: a non-function rng falls back to Math.random instead of throwing', () => {
  const id = logic.picksRandomId(null);
  assert.ok(id >= 1 && id <= 826);
  const id2 = logic.picksRandomId(undefined);
  assert.ok(id2 >= 1 && id2 <= 826);
});

test('picksRandomId: an invalid rng draw is refused', () => {
  assert.throws(() => logic.picksRandomId(() => 1), /random draw/);
  assert.throws(() => logic.picksRandomId(() => -0.1), /random draw/);
  assert.throws(() => logic.picksRandomId(() => NaN), /random draw/);
});

test('buildsCharacterUrl: pinned HTTPS endpoint and fail-closed id', () => {
  assert.strictEqual(logic.buildsCharacterUrl(1), 'https://rickandmortyapi.com/api/character/1');
  assert.strictEqual(logic.buildsCharacterUrl('42'), 'https://rickandmortyapi.com/api/character/42');
  assert.throws(() => logic.buildsCharacterUrl(0), /between 1 and 826/);
  assert.throws(() => logic.buildsCharacterUrl(827), /between 1 and 826/);
  assert.throws(() => logic.buildsCharacterUrl(null), /between 1 and 826/);
});

test('classifiesError: maps known failures to plain words', () => {
  assert.ok(/limited/.test(logic.classifiesError(new Error('HTTP 429'))));
  assert.ok(/not found/.test(logic.classifiesError(new Error('HTTP 404'))));
  assert.ok(/server problem/.test(logic.classifiesError(new Error('HTTP 503'))));
  assert.ok(/timed out/.test(logic.classifiesError(new Error('The request timed out.'))));
  assert.ok(/could not be read/.test(logic.classifiesError(new Error('The character record response was malformed.'))));
  assert.ok(/too large/.test(logic.classifiesError(new Error('too large to read safely'))));
  assert.strictEqual(logic.classifiesError(new Error('surprise')), null);
});

test('fetchesCharacter: requires fetch', async () => {
  await assert.rejects(() => logic.fetchesCharacter(null, 1), /unavailable/);
});

test('fetchesCharacter: fetches with the pinned keyless HTTPS request and parses the record', async () => {
  const seen = [];
  const payload = JSON.stringify(cleanCharacter());
  const character = await logic.fetchesCharacter((url, init) => {
    seen.push({ url: url, init: init });
    return Promise.resolve(makeStreamResponse(payload));
  }, 1);
  assert.strictEqual(character.name, 'Rick Sanchez');
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].url, 'https://rickandmortyapi.com/api/character/1');
  assert.strictEqual(seen[0].init.cache, 'no-store');
  assert.strictEqual(seen[0].init.credentials, 'omit');
  assert.strictEqual(seen[0].init.referrerPolicy, 'no-referrer');
  assert.strictEqual(seen[0].init.redirect, 'error');
  assert.strictEqual(seen[0].init.headers['Accept'], 'application/json');
});

test('fetchesCharacter: an out-of-range id is refused before any network call', async () => {
  let called = 0;
  await assert.rejects(
    () => logic.fetchesCharacter(() => { called += 1; return Promise.resolve(makeStreamResponse('{}')); }, 9999),
    /between 1 and 826/
  );
  assert.strictEqual(called, 0);
});

test('fetchesCharacter: HTTP failures map to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesCharacter(() => Promise.resolve(makeStreamResponse('', false, 429)), 1),
    /limited/
  );
});

test('fetchesCharacter: malformed JSON maps to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesCharacter(() => Promise.resolve(makeStreamResponse('not json')), 1),
    /could not be read/
  );
});

test('fetchesCharacter: dirty payloads are refused even over HTTP 200', async () => {
  const dirty = JSON.stringify(cleanCharacter({ status: 'Beyond Alive' + String.fromCharCode(2) }));
  await assert.rejects(
    () => logic.fetchesCharacter(() => Promise.resolve(makeStreamResponse(dirty)), 1),
    /could not be read/
  );
});

test('the module pins the keyless HTTPS endpoint and honest bounds', () => {
  assert.strictEqual(logic.endpoint, 'https://rickandmortyapi.com/api/character/');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024);
  assert.strictEqual(logic.defaultTimeoutMs, 10000);
  assert.strictEqual(logic.maxCharacterId, 826);
  assert.strictEqual(logic.maxNameChars, 100);
});
