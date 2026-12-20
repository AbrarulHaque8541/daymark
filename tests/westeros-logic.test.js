'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let logic;
if (typeof require === 'function') {
  logic = require('../westeros-logic.js');
}
if (!logic) logic = globalThis.DaymarkWesteros;

const HAPPY_PAYLOAD = {
  url: 'https://anapioficeandfire.com/api/characters/583',
  name: 'Jon Snow',
  gender: 'Male',
  culture: 'Northmen',
  born: 'In 283 AC',
  died: '',
  titles: ["Lord Commander of the Night's Watch"],
  aliases: ['Lord Snow', "Ned Stark's Bastard"],
  father: '',
  mother: '',
  spouse: '',
  allegiances: ['https://anapioficeandfire.com/api/houses/362'],
  books: ['https://anapioficeandfire.com/api/books/5'],
  povBooks: ['https://anapioficeandfire.com/api/books/5'],
  tvSeries: ['Season 1', 'Season 2', 'Season 3', 'Season 4', 'Season 5', 'Season 6', 'Season 7', 'Season 8'],
  playedBy: ['Kit Harington']
};

function makeTextResponse(text, ok) {
  return {
    ok: ok === undefined ? true : !!ok,
    status: ok === undefined ? 200 : (ok ? 200 : 404),
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            const bytes = new TextEncoder().encode(text);
            return Promise.resolve({ done: false, value: bytes });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

function stubFetch(payloadText, seenUrls) {
  return function (url) {
    if (seenUrls) seenUrls.push(url);
    return Promise.resolve(makeTextResponse(payloadText));
  };
}

test('the westeros module pins the keyless HTTPS codex endpoint', () => {
  assert.equal(logic.endpoint, 'https://anapioficeandfire.com');
  assert.equal(logic.characterPathPrefix, '/api/characters/');
  assert.equal(logic.characterPagePrefix, 'https://anapioficeandfire.com/api/characters/');
  assert.equal(logic.minCharacterId, 1);
  assert.equal(logic.maxCharacterId, 2135);
});

test('the westeros module exports the documented pure surface', () => {
  for (const name of ['buildsCharacterUrl', 'drawsCharacterId', 'parsesCharacter', 'classifiesError', 'fetchesCharacter']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
  assert.equal(logic.maxDrawAttempts, 4);
});

test('buildsCharacterUrl enforces the pinned integer id range', () => {
  assert.equal(logic.buildsCharacterUrl(583), 'https://anapioficeandfire.com/api/characters/583');
  assert.equal(logic.buildsCharacterUrl(1), 'https://anapioficeandfire.com/api/characters/1');
  assert.equal(logic.buildsCharacterUrl(2135), 'https://anapioficeandfire.com/api/characters/2135');
  assert.throws(() => logic.buildsCharacterUrl(0), /pinned codex range/);
  assert.throws(() => logic.buildsCharacterUrl(2136), /pinned codex range/);
  assert.throws(() => logic.buildsCharacterUrl(58.5), /pinned codex range/);
  assert.throws(() => logic.buildsCharacterUrl('583'), /pinned codex range/);
  assert.throws(() => logic.buildsCharacterUrl(NaN), /pinned codex range/);
});

test('drawsCharacterId stays inside the pinned range for extreme rolls', () => {
  assert.equal(logic.drawsCharacterId(() => 0), 1);
  assert.equal(logic.drawsCharacterId(() => 0.999999), 2135);
  assert.equal(logic.drawsCharacterId(() => 1), 2135);
  for (let i = 0; i < 50; i += 1) {
    const id = logic.drawsCharacterId(Math.random);
    assert.ok(id >= 1 && id <= 2135, 'draw ' + id + ' must be in range');
    assert.equal(Math.floor(id), id, 'draw must be an integer');
  }
});

test('parsesCharacter accepts the live envelope shape and keeps clean optional fields', () => {
  const parsed = logic.parsesCharacter(HAPPY_PAYLOAD, 583);
  assert.equal(parsed.id, 583);
  assert.equal(parsed.name, 'Jon Snow');
  assert.equal(parsed.gender, 'Male');
  assert.equal(parsed.culture, 'Northmen');
  assert.equal(parsed.born, 'In 283 AC');
  assert.equal(parsed.died, null, 'the empty-string died field degrades to null');
  assert.deepEqual(parsed.titles, ["Lord Commander of the Night's Watch"]);
  assert.deepEqual(parsed.aliases, ['Lord Snow', "Ned Stark's Bastard"]);
  assert.deepEqual(parsed.tvSeries.length, 8);
  assert.deepEqual(parsed.playedBy, ['Kit Harington']);
  assert.equal(parsed.sourceUrl, 'https://anapioficeandfire.com/api/characters/583');
});

test('parsesCharacter requires the pinned url echo for the requested id', () => {
  assert.throws(() => logic.parsesCharacter(HAPPY_PAYLOAD, 584), /malformed/, 'a different id is refused');
  const trailingSlash = Object.assign({}, HAPPY_PAYLOAD, {
    url: 'https://anapioficeandfire.com/api/characters/583/'
  });
  assert.throws(() => logic.parsesCharacter(trailingSlash, 583), /malformed/, 'a trailing slash is refused');
  const protocolRelative = Object.assign({}, HAPPY_PAYLOAD, {
    url: '//anapioficeandfire.com/api/characters/583'
  });
  assert.throws(() => logic.parsesCharacter(protocolRelative, 583), /malformed/, 'a protocol-relative url is refused');
  const foreign = Object.assign({}, HAPPY_PAYLOAD, {
    url: 'https://evil.example.com/api/characters/583'
  });
  assert.throws(() => logic.parsesCharacter(foreign, 583), /malformed/, 'a foreign host is refused');
  assert.throws(() => logic.parsesCharacter('not an object', 583), /malformed/);
  assert.throws(() => logic.parsesCharacter(null, 583), /malformed/);
});

test('parsesCharacter requires a clean bounded name', () => {
  const noName = Object.assign({}, HAPPY_PAYLOAD, { name: '' });
  assert.throws(() => logic.parsesCharacter(noName, 583), /malformed/);
  const longName = Object.assign({}, HAPPY_PAYLOAD, { name: new Array(202).join('x') });
  assert.throws(() => logic.parsesCharacter(longName, 583), /malformed/);
});

test('parsesCharacter degrades dirty optional fields to null instead of dropping the draw', () => {
  const dirty = {
    url: 'https://anapioficeandfire.com/api/characters/583',
    name: 'Jon Snow',
    gender: 42,
    culture: '',
    born: new Array(102).join('x'),
    died: ['not', 'a', 'string'],
    titles: 'not an array',
    aliases: ['ok', 7],
    tvSeries: new Array(10).fill('Season 9'),
    playedBy: null
  };
  const parsed = logic.parsesCharacter(dirty, 583);
  assert.equal(parsed.name, 'Jon Snow', 'the core still parses');
  assert.equal(parsed.gender, null);
  assert.equal(parsed.culture, null);
  assert.equal(parsed.born, null);
  assert.equal(parsed.died, null);
  assert.equal(parsed.titles, null);
  assert.equal(parsed.aliases, null);
  assert.equal(parsed.tvSeries, null);
  assert.equal(parsed.playedBy, null);
});

test('fetchesCharacter hits exactly the pinned keyless endpoint', async () => {
  const seenUrls = [];
  const fetch = stubFetch(JSON.stringify(HAPPY_PAYLOAD), seenUrls);
  const parsed = await logic.fetchesCharacter(fetch, () => 582 / 2135);
  assert.equal(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://anapioficeandfire.com/api/characters/' + parsed.id);
  assert.equal(parsed.id, 583);
  assert.equal(parsed.name, 'Jon Snow');
});

test('fetchesCharacter redraws honestly on sparse missing ids (HTTP 404)', async () => {
  const seenUrls = [];
  let calls = 0;
  const fetch = function (url) {
    calls += 1;
    seenUrls.push(url);
    if (calls === 1) return Promise.resolve(makeTextResponse('', false));
    return Promise.resolve(makeTextResponse(JSON.stringify(HAPPY_PAYLOAD)));
  };
  const parsed = await logic.fetchesCharacter(fetch, () => 582 / 2135);
  assert.equal(calls, 2, 'the 404 triggers exactly one redraw');
  assert.equal(seenUrls[0], seenUrls[1], 'the redraw uses the same pinned url shape');
  assert.equal(parsed.name, 'Jon Snow');
});

test('fetchesCharacter reports an honest error when every draw misses', async () => {
  let calls = 0;
  const fetch = function () {
    calls += 1;
    return Promise.resolve(makeTextResponse('', false));
  };
  await assert.rejects(
    () => logic.fetchesCharacter(fetch, () => 582 / 2135),
    /could not find an available character after 4 draws/
  );
  assert.equal(calls, 4, 'exactly maxDrawAttempts draws are made');
});

test('fetchesCharacter refuses to reach the network without fetch', async () => {
  await assert.rejects(() => logic.fetchesCharacter(undefined), /fetch is unavailable/);
  await assert.rejects(() => logic.fetchesCharacter('not a function'), /fetch is unavailable/);
});

test('fetchesCharacter surfaces server problems with a friendly message', async () => {
  const fetch = function () {
    return Promise.resolve({ ok: false, status: 503, body: null });
  };
  await assert.rejects(() => logic.fetchesCharacter(fetch, () => 582 / 2135), /server problem/);
});

test('classifiesError maps the known failure classes and passes others through', () => {
  assert.match(logic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(logic.classifiesError(new Error('The request timed out.')), /timed out/);
  assert.match(logic.classifiesError(new Error('The codex response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('payload too large to read safely')), /too large to read safely/);
  assert.equal(logic.classifiesError(new Error('something else')), null);
  assert.equal(logic.classifiesError(null), null);
});
