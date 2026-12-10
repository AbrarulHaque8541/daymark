'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../swapi-logic.js');
}
if (!logic) logic = globalThis.DaymarkSwapi;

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

function cleanPerson(overrides) {
  const person = {
    name: 'Luke Skywalker',
    height: '172',
    mass: '77',
    hair_color: 'blond',
    skin_color: 'fair',
    eye_color: 'blue',
    birth_year: '19BBY',
    gender: 'male',
    homeworld: 'https://swapi.dev/api/planets/1/',
    films: [
      'https://swapi.dev/api/films/1/',
      'https://swapi.dev/api/films/2/',
      'https://swapi.dev/api/films/3/'
    ],
    url: 'https://swapi.dev/api/people/1/'
  };
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete person[key];
      else person[key] = overrides[key];
    }
  }
  return person;
}

test('parsesPerson: accepts a clean record and shapes every field', () => {
  const person = logic.parsesPerson(cleanPerson(), 1);
  assert.strictEqual(person.id, 1);
  assert.strictEqual(person.name, 'Luke Skywalker');
  assert.strictEqual(person.height, '172');
  assert.strictEqual(person.mass, '77');
  assert.strictEqual(person.birthYear, '19BBY');
  assert.strictEqual(person.gender, 'male');
  assert.strictEqual(person.hairColor, 'blond');
  assert.strictEqual(person.skinColor, 'fair');
  assert.strictEqual(person.eyeColor, 'blue');
  assert.strictEqual(person.filmsCount, 3);
  assert.strictEqual(person.homeworld, 'https://swapi.dev/api/planets/1/');
  assert.strictEqual(person.url, 'https://swapi.dev/api/people/1/');
});

test('parsesPerson: the requested id must match the record url', () => {
  assert.throws(() => logic.parsesPerson(cleanPerson(), 2), /malformed/);
  const ok = logic.parsesPerson(cleanPerson({
    url: 'https://swapi.dev/api/people/82/'
  }), 82);
  assert.strictEqual(ok.id, 82);
});

test('parsesPerson: rejects non-object payloads and a bad requested id', () => {
  assert.throws(() => logic.parsesPerson(null, 1), /malformed/);
  assert.throws(() => logic.parsesPerson('luke', 1), /malformed/);
  assert.throws(() => logic.parsesPerson([cleanPerson()], 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson(), 0), /between 1 and 82/);
  assert.throws(() => logic.parsesPerson(cleanPerson(), 83), /between 1 and 82/);
  assert.throws(() => logic.parsesPerson(cleanPerson(), 'abc'), /between 1 and 82/);
});

test('parsesPerson: rejects dirty character records', () => {
  assert.throws(() => logic.parsesPerson(cleanPerson({ name: '' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ name: 'bad' + String.fromCharCode(3) }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ name: undefined }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ url: 'https://swapi.dev/api/people/9/' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ height: 'tall' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ mass: 77 }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ height: ',172' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ mass: '172,' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ birth_year: '19 BBY' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ birth_year: '19XYZ' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ gender: undefined }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ hair_color: '' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ skin_color: 'bad' + String.fromCharCode(7) }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ eye_color: null }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ films: 'three' }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ films: ['https://evil.example.com/films/1/'] }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ films: ['https://swapi.dev/api/films/x/'] }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ films: ['https://swapi.dev/api/films/1'] }), 1), /malformed/);
  assert.throws(() => logic.parsesPerson(cleanPerson({ films: new Array(21).fill('https://swapi.dev/api/films/1/') }), 1), /malformed/);
});

test('parsesPerson: honest unknown and grouped measures are accepted', () => {
  const unknown = logic.parsesPerson(cleanPerson({
    height: 'unknown',
    mass: 'unknown',
    birth_year: 'unknown'
  }), 1);
  assert.strictEqual(unknown.height, 'unknown');
  assert.strictEqual(unknown.mass, 'unknown');
  assert.strictEqual(unknown.birthYear, 'unknown');
  const grouped = logic.parsesPerson(cleanPerson({ mass: '1,358' }), 1);
  assert.strictEqual(grouped.mass, '1,358');
  const aby = logic.parsesPerson(cleanPerson({ birth_year: '5ABY' }), 1);
  assert.strictEqual(aby.birthYear, '5ABY');
});

test('parsesPerson: a dirty homeworld is dropped, never invented', () => {
  const dirty = logic.parsesPerson(cleanPerson({
    homeworld: 'https://evil.example.com/planets/1/'
  }), 1);
  assert.strictEqual(dirty.homeworld, null);
  const bare = logic.parsesPerson(cleanPerson({ homeworld: undefined }), 1);
  assert.strictEqual(bare.homeworld, null);
  const nulls = logic.parsesPerson(cleanPerson({ homeworld: null }), 1);
  assert.strictEqual(nulls.homeworld, null);
});

test('parsesPerson: oversized names are truncated with honest flags', () => {
  const person = logic.parsesPerson(cleanPerson({ name: 'n'.repeat(150) }), 1);
  assert.strictEqual(person.name.length, 103);
  assert.strictEqual(person.nameTruncated, true);
  const exact = logic.parsesPerson(cleanPerson({ name: 'n'.repeat(100) }), 1);
  assert.strictEqual(exact.nameTruncated, false);
});

test('picksRandomId: the rng draws stay in the pinned 1..82 range and are honored', () => {
  assert.strictEqual(logic.picksRandomId(() => 0), 1);
  assert.strictEqual(logic.picksRandomId(() => 0.999), 82);
  const mid = logic.picksRandomId(() => 0.5);
  assert.ok(mid >= 1 && mid <= 82);
});

test('picksRandomId: a non-function rng falls back to Math.random instead of throwing', () => {
  const id = logic.picksRandomId(null);
  assert.ok(id >= 1 && id <= 82);
  const id2 = logic.picksRandomId(undefined);
  assert.ok(id2 >= 1 && id2 <= 82);
});

test('picksRandomId: an invalid rng draw is refused', () => {
  assert.throws(() => logic.picksRandomId(() => 1), /random draw/);
  assert.throws(() => logic.picksRandomId(() => -0.1), /random draw/);
  assert.throws(() => logic.picksRandomId(() => NaN), /random draw/);
});

test('buildsPeopleUrl: pinned HTTPS endpoint and fail-closed id', () => {
  assert.strictEqual(logic.buildsPeopleUrl(1), 'https://swapi.dev/api/people/1/');
  assert.strictEqual(logic.buildsPeopleUrl('42'), 'https://swapi.dev/api/people/42/');
  assert.throws(() => logic.buildsPeopleUrl(0), /between 1 and 82/);
  assert.throws(() => logic.buildsPeopleUrl(83), /between 1 and 82/);
  assert.throws(() => logic.buildsPeopleUrl(null), /between 1 and 82/);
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

test('fetchesPerson: requires fetch', async () => {
  await assert.rejects(() => logic.fetchesPerson(null, 1), /unavailable/);
});

test('fetchesPerson: fetches with the pinned keyless HTTPS request and parses the record', async () => {
  const seen = [];
  const payload = JSON.stringify(cleanPerson());
  const person = await logic.fetchesPerson((url, init) => {
    seen.push({ url: url, init: init });
    return Promise.resolve(makeStreamResponse(payload));
  }, 1);
  assert.strictEqual(person.name, 'Luke Skywalker');
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].url, 'https://swapi.dev/api/people/1/');
  assert.strictEqual(seen[0].init.cache, 'no-store');
  assert.strictEqual(seen[0].init.credentials, 'omit');
  assert.strictEqual(seen[0].init.referrerPolicy, 'no-referrer');
  assert.strictEqual(seen[0].init.redirect, 'error');
  assert.strictEqual(seen[0].init.headers['Accept'], 'application/json');
});

test('fetchesPerson: an out-of-range id is refused before any network call', async () => {
  let called = 0;
  await assert.rejects(
    () => logic.fetchesPerson(() => { called += 1; return Promise.resolve(makeStreamResponse('{}')); }, 999),
    /between 1 and 82/
  );
  assert.strictEqual(called, 0);
});

test('fetchesPerson: HTTP failures map to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesPerson(() => Promise.resolve(makeStreamResponse('', false, 429)), 1),
    /limited/
  );
});

test('fetchesPerson: malformed JSON maps to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesPerson(() => Promise.resolve(makeStreamResponse('not json')), 1),
    /could not be read/
  );
});

test('fetchesPerson: dirty payloads are refused even over HTTP 200', async () => {
  const dirty = JSON.stringify(cleanPerson({ height: 'very tall' }));
  await assert.rejects(
    () => logic.fetchesPerson(() => Promise.resolve(makeStreamResponse(dirty)), 1),
    /could not be read/
  );
});

test('the module pins the keyless HTTPS endpoint and honest bounds', () => {
  assert.strictEqual(logic.endpoint, 'https://swapi.dev/api/people/');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024);
  assert.strictEqual(logic.defaultTimeoutMs, 10000);
  assert.strictEqual(logic.maxPeopleId, 82);
  assert.strictEqual(logic.maxNameChars, 100);
});
