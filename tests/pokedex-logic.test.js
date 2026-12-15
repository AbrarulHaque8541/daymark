'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../pokedex-logic.js');
}
if (!logic) logic = globalThis.DaymarkPokedex;

function streamOf(chunks) {
  return {
    getReader() {
      let index = 0;
      return {
        read: async () => {
          if (index < chunks.length) {
            const value = chunks[index];
            index += 1;
            const bytes = new Uint8Array(value.length);
            for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
            return { done: false, value: bytes };
          }
          return { done: true, value: undefined };
        },
        cancel: async () => {},
        releaseLock: () => {}
      };
    }
  };
}

const okResponse = (bodyText) => ({
  ok: true,
  status: 200,
  headers: { get: () => null },
  body: streamOf([bodyText]),
  text: async () => bodyText
});

function samplePayload() {
  return {
    id: 25,
    name: 'pikachu',
    names: [
      { name: 'Pikachuu', language: { name: 'ja-hrkt', url: 'https://pokeapi.co/api/v2/language/1/' } },
      { name: 'Pikachu', language: { name: 'en', url: 'https://pokeapi.co/api/v2/language/9/' } }
    ],
    genera: [
      { genus: 'Souris', language: { name: 'fr', url: 'https://pokeapi.co/api/v2/language/5/' } },
      { genus: 'Mouse Pokmon', language: { name: 'en', url: 'https://pokeapi.co/api/v2/language/9/' } }
    ],
    flavor_text_entries: [
      {
        flavor_text: 'When several of\nthese POKEMON\ngather, their\felectricity could\nbuild and cause\nlightning storms.',
        language: { name: 'en', url: 'https://pokeapi.co/api/v2/language/9/' },
        version: { name: 'red', url: 'https://pokeapi.co/api/v2/version/1/' }
      },
      {
        flavor_text: 'Les joues de ce Pokemon sont des poches a electricite.',
        language: { name: 'fr', url: 'https://pokeapi.co/api/v2/language/5/' },
        version: { name: 'red', url: 'https://pokeapi.co/api/v2/version/1/' }
      }
    ],
    is_legendary: false,
    is_mythical: false,
    capture_rate: 190
  };
}

test('normalizesDexId accepts only whole National Dex numbers', () => {
  assert.strictEqual(logic.normalizesDexId(25), 25);
  assert.strictEqual(logic.normalizesDexId('25'), 25);
  assert.strictEqual(logic.normalizesDexId(' 25 '), 25);
  assert.strictEqual(logic.normalizesDexId(1), 1);
  assert.strictEqual(logic.normalizesDexId(1025), 1025);
  assert.strictEqual(logic.normalizesDexId(0), null);
  assert.strictEqual(logic.normalizesDexId(-4), null);
  assert.strictEqual(logic.normalizesDexId(1026), null);
  assert.strictEqual(logic.normalizesDexId('025'), null);
  assert.strictEqual(logic.normalizesDexId('2a'), null);
  assert.strictEqual(logic.normalizesDexId(''), null);
  assert.strictEqual(logic.normalizesDexId('  '), null);
  assert.strictEqual(logic.normalizesDexId(null), null);
  assert.strictEqual(logic.normalizesDexId(25.5), null);
});

test('picksRandomDexId stays inside the National Dex range', () => {
  assert.strictEqual(logic.picksRandomDexId(() => 0), 1);
  assert.strictEqual(logic.picksRandomDexId(() => 1024 / 1025), 1025);
  assert.ok(logic.picksRandomDexId(() => 0.5) >= 1 && logic.picksRandomDexId(() => 0.5) <= 1025);
  assert.strictEqual(logic.picksRandomDexId(() => NaN), 25);
});

test('buildsPokedexUrl pins the keyless PokAPI species endpoint', () => {
  assert.strictEqual(logic.buildsPokedexUrl(25), 'https://pokeapi.co/api/v2/pokemon-species/25/');
  assert.throws(() => logic.buildsPokedexUrl(0), /out of range/);
  assert.throws(() => logic.buildsPokedexUrl('x'), /out of range/);
});

test('parsesPokedex reads the species record into an honest spotlight', () => {
  const record = logic.parsesPokedex(samplePayload());
  assert.strictEqual(record.name, 'pikachu');
  assert.strictEqual(record.displayName, 'Pikachu');
  assert.strictEqual(record.genus, 'Mouse Pokmon');
  assert.strictEqual(record.dexId, 25);
  assert.strictEqual(record.flag, '');
  assert.strictEqual(record.captureRate, 190);
  assert.strictEqual(record.flavorTruncated, false);
  assert.ok(record.flavor.indexOf('When several of these POKEMON gather') === 0, 'flavor was: ' + record.flavor);
});

test('parsesPokedex normalizes raw line breaks and form feeds in flavor text', () => {
  const payload = samplePayload();
  payload.flavor_text_entries[0].flavor_text = 'Raised on\r\nrich milk.\fFinal line.';
  const record = logic.parsesPokedex(payload);
  assert.strictEqual(record.flavor, 'Raised on rich milk. Final line.');
});

test('parsesPokedex prefers the last English flavor entry', () => {
  const payload = samplePayload();
  payload.flavor_text_entries.push({
    flavor_text: 'Newest game text.',
    language: { name: 'en', url: 'https://pokeapi.co/api/v2/language/9/' },
    version: { name: 'scarlet', url: 'https://pokeapi.co/api/v2/version/33/' }
  });
  const record = logic.parsesPokedex(payload);
  assert.strictEqual(record.flavor, 'Newest game text.');
});

test('parsesPokedex marks legendary and mythical species honestly', () => {
  const payload = samplePayload();
  payload.is_legendary = true;
  assert.strictEqual(logic.parsesPokedex(payload).flag, 'Legendary');
  const payload2 = samplePayload();
  payload2.is_mythical = true;
  assert.strictEqual(logic.parsesPokedex(payload2).flag, 'Mythical');
});

test('parsesPokedex tolerates missing optional fields', () => {
  const payload = { name: 'missingno', flavor_text_entries: [{ flavor_text: 'A glitch in the dex.', language: { name: 'en' } }] };
  const record = logic.parsesPokedex(payload);
  assert.strictEqual(record.name, 'missingno');
  assert.strictEqual(record.displayName, '');
  assert.strictEqual(record.genus, '');
  assert.strictEqual(record.dexId, null);
  assert.strictEqual(record.flag, '');
  assert.strictEqual(record.captureRate, null);
});

test('parsesPokedex rejects malformed payloads', () => {
  assert.throws(() => logic.parsesPokedex(null), /malformed/);
  assert.throws(() => logic.parsesPokedex('nope'), /malformed/);
  assert.throws(() => logic.parsesPokedex([1, 2]), /malformed/);
  assert.throws(() => logic.parsesPokedex({}), /malformed/);
  assert.throws(() => logic.parsesPokedex({ name: '' }), /malformed/);
  assert.throws(() => logic.parsesPokedex({ name: '   ' }), /malformed/);
  assert.throws(() => logic.parsesPokedex({ name: 42 }), /malformed/);
  assert.throws(() => logic.parsesPokedex({ name: 'pikachu', id: 99999 }), /malformed/);
  assert.throws(() => logic.parsesPokedex({ name: 'pikachu', is_legendary: 'yes' }), /malformed/);
  assert.throws(() => logic.parsesPokedex({ name: 'pikachu', capture_rate: 999 }), /malformed/);
  assert.throws(() => logic.parsesPokedex({ name: 'pikachu', flavor_text_entries: [] }), /no species entry/);
  assert.throws(() => logic.parsesPokedex({ name: 'pikachu', flavor_text_entries: [{ flavor_text: 'bonjour', language: { name: 'fr' } }] }), /no species entry/);
});

test('parsesPokedex drops dirty optional text without losing the species', () => {
  const payload = samplePayload();
  payload.names[1].name = 'bad' + String.fromCharCode(7) + 'name';
  payload.genera[1].genus = '   ';
  const record = logic.parsesPokedex(payload);
  assert.strictEqual(record.displayName, '');
  assert.strictEqual(record.genus, '');
  assert.ok(record.flavor.length > 0);
});

test('parsesPokedex caps oversized fields honestly', () => {
  const payload = samplePayload();
  payload.names[1].name = 'N'.repeat(500);
  payload.flavor_text_entries[0].flavor_text = 'F'.repeat(900);
  const record = logic.parsesPokedex(payload);
  assert.ok(record.displayName.length <= 63);
  assert.ok(record.displayName.endsWith('...'));
  assert.strictEqual(record.flavorTruncated, true);
  assert.ok(record.flavor.endsWith('...'));
  assert.ok(record.flavor.length <= 403);
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The Pokdex request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The Pokdex response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The Pokdex response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesPokedex calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesPokedex(fetchImpl, () => 24 / 1025);
  assert.strictEqual(requested, 'https://pokeapi.co/api/v2/pokemon-species/25/');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, requested);
  assert.strictEqual(record.displayName, 'Pikachu');
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesPokedex(failing), /limited this request/);
});

test('a non-JSON body is reported as malformed', async () => {
  const weird = async () => okResponse('<html>not json</html>');
  await assert.rejects(() => logic.fetchesPokedex(weird), /could not be read|malformed/);
});

test('missing fetch degrades with an honest message', async () => {
  await assert.rejects(() => logic.fetchesPokedex(null), /unavailable in this environment/);
});
