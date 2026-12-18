'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let music;
if (typeof require === 'function') {
  music = require('../music-logic.js');
}
if (!music) music = globalThis.DaymarkMusic;

// A trimmed copy of the LIVE probed envelope shape (itunes.apple.com answers
// with { resultCount, results[] } for entity=album&explicit=No).
const REAL_ENTRY = {
  wrapperType: 'collection',
  collectionType: 'Album',
  artistId: 947171999,
  collectionId: 1640343353,
  artistName: 'AURORA',
  collectionName: 'A Different Kind Of Human (Step II)',
  collectionViewUrl: 'https://music.apple.com/us/album/a-different-kind-of-human-step-ii/1640343353?uo=4',
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/cc/2d/69/cc2d69d3-61f2-1c69-159c-898bac81cc14/5056167113911.jpg/100x100bb.jpg',
  collectionExplicitness: 'notExplicit',
  trackCount: 11,
  copyright: '(c) 2019 Glassnote Entertainment Group LLC',
  country: 'USA',
  currency: 'USD',
  releaseDate: '2019-06-07T07:00:00Z',
  primaryGenreName: 'Pop'
};
const REAL_SHAPE = { resultCount: 1, results: [REAL_ENTRY] };

function envelope(entries, extra) {
  return Object.assign({ resultCount: entries.length, results: entries }, extra || {});
}
function entryFor(overrides) {
  return Object.assign({}, REAL_ENTRY, overrides || {});
}

test('the module pins the keyless HTTPS iTunes Search endpoint', () => {
  assert.equal(music.endpoint, 'https://itunes.apple.com/search');
  assert.ok(music.endpoint.indexOf('https://') === 0, 'the endpoint must be HTTPS');
  assert.equal(music.searchTail, '&entity=album&explicit=No&limit=24');
  assert.equal(music.linkPrefix, 'https://music.apple.com/');
  assert.equal(music.sourcePageUrl, 'https://music.apple.com/');
});

test('the module exports the documented pure surface', () => {
  for (const name of ['sanitizesQuery', 'buildsAlbumSearchUrl', 'parsesAlbums', 'classifiesError', 'fetchesAlbums']) {
    assert.equal(typeof music[name], 'function', name + ' must be a function');
  }
  assert.equal(music.maxPayloadBytes, 256 * 1024);
  assert.equal(music.defaultTimeoutMs, 10000);
  assert.equal(music.maxResults, 24);
  assert.equal(music.maxShown, 10);
  assert.equal(music.maxQueryChars, 60);
  assert.equal(music.maxLinkChars, 300);
});

test('sanitizesQuery refuses control characters before any collapsing', () => {
  assert.equal(music.sanitizesQuery('aurora\nrun'), null, 'a raw newline is refused, not collapsed');
  assert.equal(music.sanitizesQuery('aur\tora'), null);
  assert.equal(music.sanitizesQuery('a\u0000b'), null);
  assert.equal(music.sanitizesQuery('a\u007fb'), null);
});

test('sanitizesQuery collapses whitespace and enforces the 1-60 clean bound', () => {
  assert.equal(music.sanitizesQuery('  aurora   run  '), 'aurora run');
  assert.equal(music.sanitizesQuery(''), null);
  assert.equal(music.sanitizesQuery('   '), null);
  assert.equal(music.sanitizesQuery('a'.repeat(61)), null);
  assert.equal(music.sanitizesQuery('a'.repeat(60)), 'a'.repeat(60));
  assert.equal(music.sanitizesQuery(null), null);
  assert.equal(music.sanitizesQuery(42), null);
  assert.equal(music.sanitizesQuery('caf\u00e9'), null, 'non-ASCII is refused, never half-encoded');
});

test('buildsAlbumSearchUrl percent-encodes the sanitized text into the pinned shape', () => {
  assert.equal(
    music.buildsAlbumSearchUrl('aurora run'),
    'https://itunes.apple.com/search?term=aurora%20run&entity=album&explicit=No&limit=24'
  );
  assert.equal(
    music.buildsAlbumSearchUrl("don't stop"),
    "https://itunes.apple.com/search?term=don't%20stop&entity=album&explicit=No&limit=24"
  );
  assert.throws(() => music.buildsAlbumSearchUrl('bad query\n'), /not sanitized/);
  assert.throws(() => music.buildsAlbumSearchUrl(''), /not sanitized/);
});

test('parsesAlbums accepts the real envelope shape', () => {
  const parsed = music.parsesAlbums(REAL_SHAPE);
  assert.equal(parsed.albums.length, 1);
  assert.equal(parsed.dropped, 0);
  const album = parsed.albums[0];
  assert.equal(album.id, 1640343353);
  assert.equal(album.name, 'A Different Kind Of Human (Step II)');
  assert.equal(album.artist, 'AURORA');
  assert.equal(album.year, 2019);
  assert.equal(album.trackCount, 11);
  assert.equal(album.genre, 'Pop');
  assert.equal(album.link, 'https://music.apple.com/us/album/a-different-kind-of-human-step-ii/1640343353?uo=4');
  assert.equal(album.nameTruncated, false);
  assert.equal(album.artistTruncated, false);
});

test('parsesAlbums drops dirty optional year, tracks and genre without rejecting', () => {
  let parsed = music.parsesAlbums(envelope([entryFor({ releaseDate: 'not-a-date', trackCount: 'many', primaryGenreName: 99 })]));
  const album = parsed.albums[0];
  assert.equal(parsed.dropped, 0, 'dirty optional fields drop, not reject');
  assert.equal(album.year, null);
  assert.equal(album.trackCount, null);
  assert.equal(album.genre, null);
  parsed = music.parsesAlbums(envelope([entryFor({ releaseDate: null })]));
  assert.equal(parsed.albums[0].year, null, 'a null releaseDate is honestly unknown');
  parsed = music.parsesAlbums(envelope([entryFor({ trackCount: 0 })]));
  assert.equal(parsed.albums[0].trackCount, null, 'a zero track count is dropped');
  parsed = music.parsesAlbums(envelope([entryFor({ trackCount: 501 })]));
  assert.equal(parsed.albums[0].trackCount, null, 'an over-range track count is dropped');
});

test('parsesAlbums truncates long titles and artists honestly', () => {
  const parsed = music.parsesAlbums(envelope([
    entryFor({ collectionName: 'a'.repeat(200), artistName: 'b'.repeat(150) })
  ]));
  const album = parsed.albums[0];
  assert.equal(album.nameTruncated, true);
  assert.equal(album.nameDisplay, 'a'.repeat(120) + '...');
  assert.equal(album.artistTruncated, true);
  assert.equal(album.artistDisplay, 'b'.repeat(80) + '...');
});

test('parsesAlbums drops non-album, dirty or explicit entries and counts them', () => {
  let parsed = music.parsesAlbums(envelope([
    entryFor({ wrapperType: 'track' }),
    entryFor({ collectionType: 'Single' }),
    entryFor({ collectionExplicitness: 'explicit' }),
    entryFor({ collectionName: 'x'.repeat(301) }),
    entryFor({ collectionViewUrl: 'https://evil.example.com/album' }),
    entryFor({ artworkUrl100: 'https://evil.example.com/art.jpg' }),
    entryFor({ collectionId: 'abc' }),
    entryFor({ collectionId: 0 }),
    'junk',
    null
  ]));
  assert.equal(parsed.albums.length, 0);
  assert.equal(parsed.dropped, 10, 'every dropped entry is counted honestly');

  parsed = music.parsesAlbums(envelope([entryFor(), 'junk', entryFor({ collectionName: 'Keep' })]));
  assert.equal(parsed.albums.length, 2);
  assert.equal(parsed.dropped, 1);
  assert.equal(parsed.albums[1].name, 'Keep');
});

test('parsesAlbums accepts an empty result set as an honest no-match', () => {
  const parsed = music.parsesAlbums({ resultCount: 0, results: [] });
  assert.equal(parsed.albums.length, 0);
  assert.equal(parsed.dropped, 0);
});

test('parsesAlbums rejects drifted envelopes, fail-closed', () => {
  assert.throws(() => music.parsesAlbums(null), /malformed/);
  assert.throws(() => music.parsesAlbums([]), /malformed/);
  assert.throws(() => music.parsesAlbums('albums'), /malformed/);
  assert.throws(() => music.parsesAlbums({}), /malformed/);
  assert.throws(() => music.parsesAlbums({ resultCount: 1, results: [] }), /malformed/);
  assert.throws(() => music.parsesAlbums({ resultCount: 0, results: [entryFor()] }), /malformed/);
  assert.throws(() => music.parsesAlbums({ resultCount: 'two', results: [] }), /malformed/);
  assert.throws(() => music.parsesAlbums({ resultCount: -1, results: [] }), /malformed/);
  const overflow = [];
  for (let i = 0; i < 25; i += 1) overflow.push(entryFor({ collectionId: i + 1, collectionName: 'Album ' + i }));
  assert.throws(() => music.parsesAlbums({ resultCount: 25, results: overflow }), /malformed/);
});

test('classifiesError maps HTTP and network failures to friendly, honest text', () => {
  assert.match(music.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(music.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(music.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(music.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(music.classifiesError(new Error('The album search request timed out.')), /timed out/);
  assert.match(music.classifiesError(new Error('The album search response was malformed.')), /could not be read/);
  assert.match(music.classifiesError(new Error('too large to read safely')), /too large/);
  assert.match(music.classifiesError(new Error('The album search text was not sanitized.')), /letters, numbers and spaces/);
  assert.match(music.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable/);
  assert.equal(music.classifiesError(new Error('some other failure')), null);
  assert.equal(music.classifiesError(null), null);
});

test('fetchesAlbums rejects a missing fetch without touching the network', async () => {
  await assert.rejects(() => music.fetchesAlbums(null, 'aurora'), /unavailable in this environment/);
  await assert.rejects(() => music.fetchesAlbums(undefined, 'aurora'), /unavailable in this environment/);
});

test('fetchesAlbums refuses an unsanitizable query before any network call', async () => {
  let fetchCalls = 0;
  const fetchImpl = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  await assert.rejects(() => music.fetchesAlbums(fetchImpl, 'bad\nquery'), /letters, numbers, spaces/);
  await assert.rejects(() => music.fetchesAlbums(fetchImpl, ''), /letters, numbers, spaces/);
  assert.equal(fetchCalls, 0, 'no network call may happen for a refused query');
});

function streamResponse(payloadText) {
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: new TextEncoder().encode(payloadText) });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

test('fetchesAlbums uses the sanitized pinned URL and privacy-safe fetch init', async () => {
  let seenUrl = '';
  let seenInit = null;
  const fetchImpl = (url, init) => { seenUrl = url; seenInit = init; return Promise.resolve(streamResponse(JSON.stringify(REAL_SHAPE))); };
  const parsed = await music.fetchesAlbums(fetchImpl, '  aurora   run  ');
  assert.equal(seenUrl, 'https://itunes.apple.com/search?term=aurora%20run&entity=album&explicit=No&limit=24');
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(seenInit.referrerPolicy, 'no-referrer');
  assert.equal(seenInit.redirect, 'error');
  assert.equal(seenInit.headers['Accept'], 'application/json');
  assert.equal(parsed.albums.length, 1);
});

test('fetchesAlbums maps an HTTP failure to the friendly message honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 503, body: null });
  await assert.rejects(
    () => music.fetchesAlbums(fetchImpl, 'aurora'),
    (error) => error.message.indexOf('server problem') !== -1 && error.originalMessage === 'HTTP 503'
  );
});

test('fetchesAlbums rejects a malformed JSON body as unreadable', async () => {
  const fetchImpl = () => Promise.resolve(streamResponse('not json at all'));
  await assert.rejects(() => music.fetchesAlbums(fetchImpl, 'aurora'), /could not be read/);
});

test('fetchesAlbums rejects a drifted envelope shape as malformed', async () => {
  const empty = () => Promise.resolve(streamResponse(JSON.stringify({ resultCount: 2, results: [] })));
  await assert.rejects(() => music.fetchesAlbums(empty, 'aurora'), /could not be read/);
  const drifted = () => Promise.resolve(streamResponse('{"resultCount":"one","results":[]}'));
  await assert.rejects(() => music.fetchesAlbums(drifted, 'aurora'), /could not be read/);
});
