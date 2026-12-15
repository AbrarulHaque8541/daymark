'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../ghibli-logic.js');
}
if (!logic) logic = globalThis.DaymarkGhibli;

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

function cleanFilm(overrides) {
  const film = {
    id: '2baf70d1-42bb-4437-b551-e5fed5a87abe',
    title: 'Castle in the Sky',
    original_title: 'Tenku no shiro Rapyuta',
    original_title_romanised: 'Tenku no shiro Rapyuta',
    director: 'Hayao Miyazaki',
    producer: 'Isao Takahata',
    release_date: '1986',
    running_time: '124',
    rt_score: '95',
    description: 'The orphan Sheeta inherited a mysterious crystal.',
    image: 'https://image.tmdb.org/t/p/w600_and_h900_bestv2/npOnzAbLh6VOIu3naU5QaEcTepo.jpg',
    url: 'https://ghibliapi.vercel.app/films/2baf70d1-42bb-4437-b551-e5fed5a87abe'
  };
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete film[key];
      else film[key] = overrides[key];
    }
  }
  return film;
}

test('parsesFilms: accepts a clean catalog and shapes every field', () => {
  const films = logic.parsesFilms([cleanFilm(), cleanFilm({
    id: '12cfb892-aac0-4c5b-94af-521852e46d6a',
    title: 'Grave of the Fireflies',
    director: 'Isao Takahata',
    release_date: '1988',
    running_time: '89',
    rt_score: '97',
    url: 'https://ghibliapi.vercel.app/films/12cfb892-aac0-4c5b-94af-521852e46d6a'
  })]);
  assert.strictEqual(films.length, 2);
  assert.strictEqual(films[0].id, '2baf70d1-42bb-4437-b551-e5fed5a87abe');
  assert.strictEqual(films[0].title, 'Castle in the Sky');
  assert.strictEqual(films[0].romanisedTitle, 'Tenku no shiro Rapyuta');
  assert.strictEqual(films[0].director, 'Hayao Miyazaki');
  assert.strictEqual(films[0].releaseYear, 1986);
  assert.strictEqual(films[0].rtScore, 95);
  assert.strictEqual(films[0].runningMinutes, 124);
  assert.strictEqual(films[0].image, 'https://image.tmdb.org/t/p/w600_and_h900_bestv2/npOnzAbLh6VOIu3naU5QaEcTepo.jpg');
  assert.strictEqual(films[1].title, 'Grave of the Fireflies');
  assert.strictEqual(films[1].releaseYear, 1988);
});

test('parsesFilms: rejects non-array, empty and over-cap catalogs', () => {
  assert.throws(() => logic.parsesFilms(null), /malformed/);
  assert.throws(() => logic.parsesFilms('nope'), /malformed/);
  assert.throws(() => logic.parsesFilms({}), /malformed/);
  assert.throws(() => logic.parsesFilms([]), /malformed/);
  assert.throws(() => logic.parsesFilms(new Array(61).fill(cleanFilm())), /malformed/);
});

test('parsesFilms: rejects dirty film records', () => {
  assert.throws(() => logic.parsesFilms([null]), /malformed/);
  assert.throws(() => logic.parsesFilms(['film']), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ id: 'short-id' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ id: '2baf70d1-42bb-4437-b551-e5fed5a87abg' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ title: '' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ title: 'ok' + String.fromCharCode(3) })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ director: undefined })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ release_date: '86' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ release_date: '1899' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ release_date: '2101' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ rt_score: '101' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ rt_score: '-1' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ rt_score: 95 })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ running_time: '0' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ running_time: '501' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ description: 'bad' + String.fromCharCode(7) })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ image: 'https://evil.example.com/poster.jpg' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ image: 'http://image.tmdb.org/p.jpg' })]), /malformed/);
  assert.throws(() => logic.parsesFilms([cleanFilm({ url: 'https://ghibliapi.vercel.app/films/other-id' })]), /malformed/);
});

test('parsesFilms: optional fields are null-tolerant, dirty ones are dropped', () => {
  const bare = logic.parsesFilms([cleanFilm({ original_title_romanised: undefined, image: undefined, description: undefined })])[0];
  assert.strictEqual(bare.romanisedTitle, null);
  assert.strictEqual(bare.image, null);
  assert.strictEqual(bare.description, '');
  const dirty = logic.parsesFilms([cleanFilm({
    original_title_romanised: 'bad' + String.fromCharCode(7) + 'title',
    image: null
  })])[0];
  assert.strictEqual(dirty.romanisedTitle, null);
  assert.strictEqual(dirty.image, null);
  const nulls = logic.parsesFilms([cleanFilm({ original_title_romanised: null, image: null, description: null })])[0];
  assert.strictEqual(nulls.romanisedTitle, null);
  assert.strictEqual(nulls.description, '');
});

test('parsesFilms: oversized text is truncated with honest flags', () => {
  const film = logic.parsesFilms([cleanFilm({
    title: 't'.repeat(250),
    description: 'd'.repeat(500)
  })])[0];
  assert.strictEqual(film.title.length, 203);
  assert.strictEqual(film.titleTruncated, true);
  assert.strictEqual(film.description.length, 403);
  assert.strictEqual(film.descriptionTruncated, true);
  const exact = logic.parsesFilms([cleanFilm({ title: 't'.repeat(200) })])[0];
  assert.strictEqual(exact.titleTruncated, false);
});

test('parsesFilms: uppercase hex UUID ids are accepted', () => {
  const films = logic.parsesFilms([cleanFilm({
    id: '2BAF70D1-42BB-4437-B551-E5FED5A87ABE',
    url: 'https://ghibliapi.vercel.app/films/2BAF70D1-42BB-4437-B551-E5FED5A87ABE'
  })]);
  assert.strictEqual(films[0].url, 'https://ghibliapi.vercel.app/films/2BAF70D1-42BB-4437-B551-E5FED5A87ABE');
});

test('picksRandomFilm: the rng draws stay in bounds and are honored', () => {
  const films = logic.parsesFilms([cleanFilm(), cleanFilm({ id: '12cfb892-aac0-4c5b-94af-521852e46d6a', url: 'https://ghibliapi.vercel.app/films/12cfb892-aac0-4c5b-94af-521852e46d6a' })]);
  assert.strictEqual(logic.picksRandomFilm(films, () => 0).id, films[0].id);
  const last = logic.picksRandomFilm(films, () => 0.999);
  assert.strictEqual(last.id, films[1].id);
});

test('picksRandomFilm: a non-function rng falls back to Math.random instead of throwing', () => {
  const films = logic.parsesFilms([cleanFilm()]);
  assert.strictEqual(logic.picksRandomFilm(films, null).id, films[0].id);
  assert.strictEqual(logic.picksRandomFilm(films, undefined).id, films[0].id);
});

test('picksRandomFilm: an invalid rng draw is refused', () => {
  const films = logic.parsesFilms([cleanFilm()]);
  assert.throws(() => logic.picksRandomFilm(films, () => 1), /random draw/);
  assert.throws(() => logic.picksRandomFilm(films, () => -0.1), /random draw/);
  assert.throws(() => logic.picksRandomFilm(films, () => NaN), /random draw/);
});

test('picksRandomFilm: an empty catalog is refused', () => {
  assert.throws(() => logic.picksRandomFilm([], () => 0.5), /malformed/);
  assert.throws(() => logic.picksRandomFilm(null), /malformed/);
});

test('classifiesError: maps known failures to plain words', () => {
  assert.ok(/limited/.test(logic.classifiesError(new Error('HTTP 429'))));
  assert.ok(/server problem/.test(logic.classifiesError(new Error('HTTP 503'))));
  assert.ok(/timed out/.test(logic.classifiesError(new Error('The request timed out.'))));
  assert.ok(/could not be read/.test(logic.classifiesError(new Error('The film catalog response was malformed.'))));
  assert.ok(/too large/.test(logic.classifiesError(new Error('too large to read safely'))));
  assert.strictEqual(logic.classifiesError(new Error('surprise')), null);
});

test('fetchesFilms: requires fetch', async () => {
  await assert.rejects(() => logic.fetchesFilms(null), /unavailable/);
});

test('fetchesFilms: fetches with the pinned keyless HTTPS request and parses the catalog', async () => {
  const seen = [];
  const payload = JSON.stringify([cleanFilm()]);
  const films = await logic.fetchesFilms((url, init) => {
    seen.push({ url: url, init: init });
    return Promise.resolve(makeStreamResponse(payload));
  });
  assert.strictEqual(films.length, 1);
  assert.strictEqual(films[0].title, 'Castle in the Sky');
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].url, 'https://ghibliapi.vercel.app/films');
  assert.strictEqual(seen[0].init.cache, 'no-store');
  assert.strictEqual(seen[0].init.credentials, 'omit');
  assert.strictEqual(seen[0].init.referrerPolicy, 'no-referrer');
  assert.strictEqual(seen[0].init.redirect, 'error');
  assert.strictEqual(seen[0].init.headers['Accept'], 'application/json');
});

test('fetchesFilms: HTTP failures map to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesFilms(() => Promise.resolve(makeStreamResponse('', false, 429))),
    /limited/
  );
});

test('fetchesFilms: malformed JSON maps to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesFilms(() => Promise.resolve(makeStreamResponse('not json'))),
    /could not be read/
  );
});

test('fetchesFilms: dirty payloads are refused even over HTTP 200', async () => {
  const dirty = JSON.stringify([cleanFilm({ rt_score: '999' })]);
  await assert.rejects(
    () => logic.fetchesFilms(() => Promise.resolve(makeStreamResponse(dirty))),
    /could not be read/
  );
});

test('the module pins the keyless HTTPS endpoint and honest bounds', () => {
  assert.strictEqual(logic.endpoint, 'https://ghibliapi.vercel.app/films');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024);
  assert.strictEqual(logic.defaultTimeoutMs, 10000);
  assert.strictEqual(logic.maxFilms, 60);
  assert.strictEqual(logic.maxDescriptionChars, 400);
});
