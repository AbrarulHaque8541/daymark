'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const chuck = require('../chuck-logic.js');

test('buildsJokeUrl pins the keyless HTTPS chucknorris endpoint with the dev category', () => {
  assert.equal(chuck.buildsJokeUrl(), 'https://api.chucknorris.io/jokes/random?category=dev');
});

const LIVE_SHAPE = {
  categories: ['dev'],
  created_at: '2020-01-05T13:42:19.324003Z',
  icon_url: 'https://api.chucknorris.io/img/avatar/chuck-norris.png',
  id: 'a1whrz_crhgykfuah1mrmw',
  updated_at: '2020-01-05T13:42:19.324003Z',
  url: 'https://api.chucknorris.io/jokes/a1whrz_crhgykfuah1mrmw',
  value: "Chuck Norris doesn't need sudo, he just types \"Chuck Norris\" before his commands."
};

test('parsesJoke reads the live chucknorris.io envelope shape', () => {
  const parsed = chuck.parsesJoke(LIVE_SHAPE);
  assert.equal(parsed.joke, LIVE_SHAPE.value);
  assert.equal(parsed.jokeTruncated, false);
  assert.equal(parsed.id, 'a1whrz_crhgykfuah1mrmw');
  assert.equal(parsed.sourceUrl, LIVE_SHAPE.url);
  assert.deepEqual(parsed.categories, ['dev']);
  assert.equal(parsed.iconUrl, LIVE_SHAPE.icon_url);
});

test('parsesJoke rejects non-object payloads and dirty envelopes', () => {
  assert.throws(() => chuck.parsesJoke(null), /malformed/);
  assert.throws(() => chuck.parsesJoke([]), /malformed/);
  assert.throws(() => chuck.parsesJoke('joke'), /malformed/);
  assert.throws(() => chuck.parsesJoke({}), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: 'ok' }), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: 'ok', id: 'bad id!' }), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: 'ok', id: 'abc', url: 'https://evil.example/abc' }), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: 'ok', id: 'abc', url: 'https://api.chucknorris.io/jokes/abc/' }), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: '', id: 'abc', url: 'https://api.chucknorris.io/jokes/abc' }), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: 'line\nbreak', id: 'abc', url: 'https://api.chucknorris.io/jokes/abc' }), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: 'x'.repeat(chuck.maxJokeRawChars + 1), id: 'abc', url: 'https://api.chucknorris.io/jokes/abc' }), /malformed/);
  assert.throws(() => chuck.parsesJoke({ value: 'ok', id: 'x'.repeat(chuck.maxIdRawChars + 1) }), /malformed/);
});

test('parsesJoke truncates over-cap jokes with an honest flag', () => {
  const long = 'x'.repeat(chuck.maxJokeChars + 20);
  const parsed = chuck.parsesJoke({ value: long, id: 'abc', url: 'https://api.chucknorris.io/jokes/abc' });
  assert.equal(parsed.jokeTruncated, true);
  assert.ok(parsed.joke.length <= chuck.maxJokeChars + 3);
  assert.ok(parsed.joke.endsWith('...'));
});

test('parsesJoke drops dirty optional categories instead of rejecting', () => {
  const parsed = chuck.parsesJoke({
    value: 'ok', id: 'abc', url: 'https://api.chucknorris.io/jokes/abc',
    categories: ['dev', 'BAD CAT', 42, null]
  });
  assert.deepEqual(parsed.categories, ['dev']);
  const nonArray = chuck.parsesJoke({ value: 'ok', id: 'abc', url: 'https://api.chucknorris.io/jokes/abc', categories: 'dev' });
  assert.deepEqual(nonArray.categories, []);
  const absent = chuck.parsesJoke({ value: 'ok', id: 'abc', url: 'https://api.chucknorris.io/jokes/abc' });
  assert.deepEqual(absent.categories, []);
  assert.equal(absent.iconUrl, null);
});

test('parsesJoke caps the kept categories honestly', () => {
  const categories = [];
  for (let i = 0; i < 40; i += 1) categories.push('cat' + i);
  const parsed = chuck.parsesJoke({ value: 'ok', id: 'abc', url: 'https://api.chucknorris.io/jokes/abc', categories: categories });
  assert.equal(parsed.categories.length, chuck.maxCategories);
});

test('classifiesError maps the familiar transport failures', () => {
  assert.match(chuck.classifiesError(new Error('HTTP 429')), /limited/);
  assert.match(chuck.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(chuck.classifiesError(new Error('request timed out')), /timed out/);
  assert.match(chuck.classifiesError(new Error('The joke response was malformed.')), /could not be read/);
  assert.equal(chuck.classifiesError(new Error('mystery')), null);
});
