'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../show-tracker-logic.js');
}
if (!logic) logic = globalThis.DaymarkShowTracker;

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
    id: 57766,
    name: 'Planet Earth',
    type: 'Documentary',
    language: 'English',
    genres: ['Documentary'],
    status: 'Ended',
    summary: '<p>Emmy Award winning nature series.</p>',
    url: 'https://www.tvmaze.com/shows/57766/planet-earth',
    _embedded: { nextepisode: { name: 'Ice Worlds', season: 1, number: 6, airstamp: '2006-12-03T20:00:00-05:00' } }
  };
}

test('buildsShowUrl pins the keyless TVmaze singlesearch endpoint with embed', () => {
  assert.strictEqual(
    logic.buildsShowUrl('Planet Earth'),
    'https://api.tvmaze.com/singlesearch/shows?embed=nextepisode&q=Planet%20Earth'
  );
});

test('normalizesQuery trims and collapses messy input', () => {
  assert.strictEqual(logic.normalizesQuery('  Planet' + String.fromCharCode(9) + 'Earth  '), 'Planet Earth');
  assert.strictEqual(logic.normalizesQuery('Ted Lasso'), 'Ted Lasso');
});

test('normalizesQuery rejects empty, oversized and dirty input', () => {
  assert.throws(() => logic.normalizesQuery('   '), /Type a show name/);
  assert.throws(() => logic.normalizesQuery(null), /Type a show name/);
  assert.throws(() => logic.normalizesQuery(42), /Type a show name/);
  assert.throws(() => logic.normalizesQuery('N'.repeat(120)), /under 80/);
  assert.throws(() => logic.normalizesQuery('bad' + String.fromCharCode(7) + 'name'), /characters this card cannot use/);
});

test('parsesShow reads the TVmaze record into an honest summary', () => {
  const record = logic.parsesShow(samplePayload());
  assert.strictEqual(record.name, 'Planet Earth');
  assert.strictEqual(record.nameTruncated, false);
  assert.strictEqual(record.status, 'Ended');
  assert.strictEqual(record.language, 'English');
  assert.deepStrictEqual(record.genres, ['Documentary']);
  assert.strictEqual(record.summary, 'Emmy Award winning nature series.');
  assert.strictEqual(record.link, 'https://www.tvmaze.com/shows/57766/planet-earth');
  assert.strictEqual(record.nextEpisode.label, 'S1 E6');
  assert.strictEqual(record.nextEpisode.name, 'Ice Worlds');
  assert.strictEqual(record.nextEpisode.when, '2006-12-03T20:00:00-05:00');
});

test('parsesShow strips markup tags from the summary without a regex', () => {
  const payload = samplePayload();
  payload.summary = '<p>A <b>wild</b> journey <em>through</em> nature.</p>';
  const record = logic.parsesShow(payload);
  assert.strictEqual(record.summary, 'A wild journey through nature.');
});

test('parsesShow tolerates missing optional fields and a missing next episode', () => {
  const payload = { name: 'Sherlock' };
  const record = logic.parsesShow(payload);
  assert.strictEqual(record.name, 'Sherlock');
  assert.strictEqual(record.status, '');
  assert.strictEqual(record.language, '');
  assert.deepStrictEqual(record.genres, []);
  assert.strictEqual(record.summary, '');
  assert.strictEqual(record.link, '');
  assert.strictEqual(record.nextEpisode, null);
});

test('parsesShow caps oversized fields honestly', () => {
  const payload = samplePayload();
  payload.name = 'N'.repeat(500);
  payload.summary = 'S'.repeat(900);
  const record = logic.parsesShow(payload);
  assert.strictEqual(record.nameTruncated, true);
  assert.ok(record.name.endsWith('...'));
  assert.ok(record.name.length <= 123);
  assert.strictEqual(record.summaryTruncated, true);
  assert.ok(record.summary.endsWith('...'));
  assert.ok(record.summary.length <= 403);
});

test('parsesShow keeps at most three clean genres', () => {
  const payload = samplePayload();
  payload.genres = ['Drama', 'Comedy', 'Crime', 'Horror', 42, null];
  const record = logic.parsesShow(payload);
  assert.deepStrictEqual(record.genres, ['Drama', 'Comedy', 'Crime']);
});

test('parsesShow only accepts HTTPS TVmaze show-page links', () => {
  const payload = samplePayload();
  payload.url = 'http://www.tvmaze.com/shows/1/x';
  assert.strictEqual(logic.parsesShow(payload).link, '');
  payload.url = 'https://evil.example/shows/1/x';
  assert.strictEqual(logic.parsesShow(payload).link, '');
  payload.url = 42;
  assert.strictEqual(logic.parsesShow(payload).link, '');
});

test('parsesShow rejects malformed payloads', () => {
  assert.throws(() => logic.parsesShow(null), /malformed/);
  assert.throws(() => logic.parsesShow('nope'), /malformed/);
  assert.throws(() => logic.parsesShow([1, 2]), /malformed/);
  assert.throws(() => logic.parsesShow({}), /malformed/);
  assert.throws(() => logic.parsesShow({ name: '' }), /malformed/);
  assert.throws(() => logic.parsesShow({ name: '   ' }), /malformed/);
  assert.throws(() => logic.parsesShow({ name: 42 }), /malformed/);
  assert.throws(() => logic.parsesShow({ name: 'x' + String.fromCharCode(7) + 'y' }), /malformed/);
});

test('parsesShow rejects a present-but-dirty next-episode block', () => {
  const dirty = samplePayload();
  dirty._embedded.nextepisode = 'not an object';
  assert.throws(() => logic.parsesShow(dirty), /malformed/);
  const badSeason = samplePayload();
  badSeason._embedded.nextepisode.season = 0;
  assert.throws(() => logic.parsesShow(badSeason), /malformed/);
  const badNumber = samplePayload();
  badNumber._embedded.nextepisode.number = 1.5;
  assert.throws(() => logic.parsesShow(badNumber), /malformed/);
  const noNumbers = samplePayload();
  noNumbers._embedded.nextepisode = { name: 'Mystery' };
  assert.throws(() => logic.parsesShow(noNumbers), /malformed/);
});

test('parsesShow tolerates an explicit null next-episode embed', () => {
  const payload = samplePayload();
  payload._embedded.nextepisode = null;
  const record = logic.parsesShow(payload);
  assert.strictEqual(record.nextEpisode, null);
});

test('classifyError explains misses, limits and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('No show was found'));
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The show request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The show response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The show response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesShow calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesShow('Planet Earth', fetchImpl);
  assert.strictEqual(requested, 'https://api.tvmaze.com/singlesearch/shows?embed=nextepisode&q=Planet%20Earth');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.requestedUrl, requested);
  assert.ok(record.name.includes('Planet Earth'));
});

test('HTTP 404 surfaces the honest no-show message', async () => {
  const failing = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesShow('Zzz Show', failing), /No show was found/);
});

test('a non-JSON body is reported as unreadable', async () => {
  const weird = async () => okResponse('<html>not json</html>');
  await assert.rejects(() => logic.fetchesShow('Planet Earth', weird), /could not be read|malformed/);
});

test('missing fetch degrades with an honest message', async () => {
  await assert.rejects(() => logic.fetchesShow('Planet Earth', null), /unavailable in this environment/);
});

test("picksRandomShowName returns a clean curated name", () => {
  const name = logic.picksRandomShowName();
  assert.ok(typeof name === "string");
  assert.ok(name.length > 0);
  assert.ok(name.length <= logic.maxQueryChars);
  // It must pass the same normalization as typed input
  assert.strictEqual(logic.normalizesQuery(name), name);
});

