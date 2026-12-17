'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let cma;
if (typeof require === 'function') {
  cma = require('../cma-logic.js');
}
if (!cma) cma = globalThis.DaymarkCma;

// A trimmed copy of the LIVE probed envelope shape for the search word
// "monet" (openaccess-api.clevelandart.org answers with
// { info: { total, parameters }, data: [...] }, relevance-ordered).
const REAL_SHAPE = {
  info: {
    total: 18,
    parameters: { skip: 0, limit: 2, q: 'monet', has_image: '1' }
  },
  data: [
    {
      id: 135382,
      accession_number: '1958.39',
      share_license_status: 'CC0',
      tombstone: 'The Red Kerchief (Femme a la capeline rouge), c. 1868-73. Claude Monet (French, 1840-1926). Oil on fabric.',
      current_location: '222 Impressionism & Post-Impressionism',
      title: 'The Red Kerchief',
      creation_date: 'c. 1868-73',
      creation_date_earliest: 1868,
      creation_date_latest: 1873,
      culture: ['France'],
      technique: 'oil on fabric',
      department: 'Modern European Painting and Sculpture',
      type: 'Painting',
      creators: [{ id: 1844, description: 'Claude Monet (French, 1840-1926)', role: 'artist' }],
      images: {
        web: { url: 'https://openaccess-cdn.clevelandart.org/1958.39/1958.39_web.jpg', width: '723', height: '900' }
      }
    },
    {
      id: 110432,
      accession_number: '2013.220',
      share_license_status: 'CC0',
      title: 'Water Lilies (Nymphéas)',
      creation_date: 'c. 1915-1926',
      culture: [],
      technique: 'oil on canvas',
      type: 'Painting',
      creators: [],
      images: {}
    }
  ]
};

function artworkFor(id, title, accession) {
  return {
    id: id,
    accession_number: accession || ('2013.' + String(id)),
    share_license_status: 'CC0',
    title: title,
    creation_date: 'c. 1900',
    culture: ['France'],
    technique: 'oil on canvas',
    type: 'Painting',
    creators: [{ description: 'Artist, A.' }],
    images: {
      web: { url: 'https://openaccess-cdn.clevelandart.org/' + (accession || '2013.' + String(id)) + '/web.jpg' }
    }
  };
}

test('the module pins the keyless HTTPS Cleveland Museum of Art endpoint', () => {
  assert.equal(cma.endpoint, 'https://openaccess-api.clevelandart.org/api/artworks/');
  assert.ok(
    cma.endpoint.indexOf('https://') === 0,
    'the endpoint must be HTTPS'
  );
  assert.equal(cma.imageHostPrefix, 'https://openaccess-cdn.clevelandart.org/');
  assert.equal(cma.requiredLicense, 'CC0');
});

test('the module exports the documented pure surface', () => {
  for (const name of [
    'normalizesQuery',
    'formatsCount',
    'buildsSearchUrl',
    'parsesCma',
    'classifiesError',
    'fetchesArtworks'
  ]) {
    assert.equal(typeof cma[name], 'function', name + ' must be a function');
  }
  assert.equal(cma.maxPayloadBytes, 256 * 1024);
  assert.equal(cma.defaultTimeoutMs, 10000);
});

test('normalizesQuery sanitizes search words before any fetch', () => {
  assert.equal(cma.normalizesQuery('  Monet  '), 'Monet');
  assert.equal(cma.normalizesQuery("O'Keeffe"), "O'Keeffe");
  assert.equal(cma.normalizesQuery('van gogh & friends'), null, 'ampersand is refused');
  assert.equal(cma.normalizesQuery('<script>'), null, 'angle brackets are refused');
  assert.equal(cma.normalizesQuery(''), null);
  assert.equal(cma.normalizesQuery('   '), null);
  assert.equal(cma.normalizesQuery('a'.repeat(81)), null, 'over-long input is refused');
  assert.equal(cma.normalizesQuery(null), null);
  assert.equal(cma.normalizesQuery(7), null);
  assert.equal(cma.normalizesQuery('line\nbreak'), null, 'control chars are refused');
});

test('formatsCount is deterministic, grouped, and locale-free', () => {
  assert.equal(cma.formatsCount(18), '18');
  assert.equal(cma.formatsCount(91000), '91,000');
  assert.equal(cma.formatsCount(1234567), '1,234,567');
  assert.equal(cma.formatsCount(0), '0');
  assert.equal(cma.formatsCount(-5), '');
  assert.equal(cma.formatsCount(NaN), '');
  assert.equal(cma.formatsCount('12'), '');
});

test('buildsSearchUrl builds the pinned request with encoded search words', () => {
  assert.equal(
    cma.buildsSearchUrl('Claude Monet'),
    'https://openaccess-api.clevelandart.org/api/artworks/?q=Claude%20Monet&has_image=1&limit=24'
  );
  assert.equal(
    cma.buildsSearchUrl("O'Keeffe"),
    "https://openaccess-api.clevelandart.org/api/artworks/?q=O'Keeffe&has_image=1&limit=24"
  );
});

test('buildsSearchUrl refuses dirty search words before any fetch', () => {
  assert.throws(() => cma.buildsSearchUrl('van & gogh'), /letters/);
  assert.throws(() => cma.buildsSearchUrl(''), /letters/);
  assert.throws(() => cma.buildsSearchUrl(null), /letters/);
  assert.throws(() => cma.buildsSearchUrl('a'.repeat(81)), /letters/);
});

test('parsesCma accepts the real envelope shape and keeps catalog order', () => {
  const parsed = cma.parsesCma(REAL_SHAPE, 'monet');
  assert.equal(parsed.query, 'monet');
  assert.equal(parsed.totalMatches, 18);
  assert.equal(parsed.count, 2);
  assert.equal(parsed.shown, 2);
  assert.equal(parsed.noMatches, false);
  assert.equal(parsed.droppedNotCc0, 0);
  assert.equal(parsed.artworks[0].id, 135382);
  assert.equal(parsed.artworks[0].title, 'The Red Kerchief');
  assert.equal(parsed.artworks[0].accession, '1958.39');
  assert.equal(parsed.artworks[0].creator, 'Claude Monet (French, 1840-1926)');
  assert.equal(parsed.artworks[0].creationDate, 'c. 1868-73');
  assert.equal(parsed.artworks[0].type, 'Painting');
  assert.equal(parsed.artworks[0].culture, 'France');
  assert.equal(parsed.artworks[0].technique, 'oil on fabric');
  assert.ok(parsed.artworks[0].tombstone.length > 0);
  assert.equal(parsed.artworks[0].imageUrl, 'https://openaccess-cdn.clevelandart.org/1958.39/1958.39_web.jpg');
  assert.equal(parsed.anyTruncated, false);
});

test('parsesCma drops non-CC0 artworks and reports the drop honestly', () => {
  const payload = JSON.parse(JSON.stringify(REAL_SHAPE));
  payload.data[1].share_license_status = 'Copyright';
  payload.info.total = 18;
  const parsed = cma.parsesCma(payload, 'monet');
  assert.equal(parsed.count, 1, 'the non-CC0 artwork must be dropped');
  assert.equal(parsed.artworks[0].id, 135382);
  assert.equal(parsed.droppedNotCc0, 1);
  assert.equal(parsed.noMatches, false);
});

test('parsesCma answers an all-non-CC0 result set with an honest no-matches', () => {
  const payload = JSON.parse(JSON.stringify(REAL_SHAPE));
  payload.data[0].share_license_status = '©';
  payload.data[1].share_license_status = null;
  const parsed = cma.parsesCma(payload, 'monet');
  assert.equal(parsed.noMatches, true);
  assert.equal(parsed.count, 0);
  assert.equal(parsed.droppedNotCc0, 2);
});

test('parsesCma answers an empty result list honestly', () => {
  const empty = {
    info: { total: 0, parameters: {} },
    data: []
  };
  const parsed = cma.parsesCma(empty, 'zzzqqq');
  assert.equal(parsed.noMatches, true);
  assert.equal(parsed.count, 0);
  assert.equal(parsed.totalMatches, 0);
  assert.equal(parsed.droppedNotCc0, 0);
});

test('parsesCma caps the shown artworks at five', () => {
  const payload = {
    info: { total: 7, parameters: {} },
    data: [artworkFor(1, 'One'), artworkFor(2, 'Two'), artworkFor(3, 'Three'),
      artworkFor(4, 'Four'), artworkFor(5, 'Five'), artworkFor(6, 'Six'), artworkFor(7, 'Seven')]
  };
  const parsed = cma.parsesCma(payload, 'art');
  assert.equal(parsed.count, 7);
  assert.equal(parsed.shown, cma.maxShown);
});

test('parsesCma accepts missing optional fields and empty optional arrays', () => {
  const payload = JSON.parse(JSON.stringify(REAL_SHAPE));
  delete payload.data[0].creators;
  delete payload.data[0].creation_date;
  delete payload.data[0].type;
  delete payload.data[0].culture;
  delete payload.data[0].technique;
  delete payload.data[0].tombstone;
  delete payload.data[0].images;
  const parsed = cma.parsesCma(payload, 'monet');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.artworks[0].creator, '');
  assert.equal(parsed.artworks[0].creationDate, '');
  assert.equal(parsed.artworks[0].type, '');
  assert.equal(parsed.artworks[0].culture, '');
  assert.equal(parsed.artworks[0].technique, '');
  assert.equal(parsed.artworks[0].tombstone, '');
  assert.equal(parsed.artworks[0].imageUrl, null);
});

test('parsesCma drops dirty optional fields without rejecting the payload', () => {
  const payload = JSON.parse(JSON.stringify(REAL_SHAPE));
  payload.data[0].creators = [{ description: 'Dirty\x01creator' }, { description: 'Clean Creator' }];
  payload.data[0].culture = [null, 'Dirty\x01culture', 'Clean Culture'];
  payload.data[0].images.web.url = 'https://evil.example.com/image.jpg';
  payload.data[0].creation_date = 'Dirty\x01date';
  payload.data[0].type = 'Dirty\x01type';
  payload.data[0].technique = 'Dirty\x01technique';
  payload.data[0].tombstone = 'Dirty\x01tombstone';
  const parsed = cma.parsesCma(payload, 'monet');
  assert.equal(parsed.artworks[0].creator, 'Clean Creator', 'dirty creators are skipped, clean ones kept');
  assert.equal(parsed.artworks[0].culture, 'Clean Culture');
  assert.equal(parsed.artworks[0].imageUrl, null, 'off-CDN image is dropped');
  assert.equal(parsed.artworks[0].creationDate, '', 'dirty optional date is dropped');
  assert.equal(parsed.artworks[0].type, '', 'dirty optional type is dropped');
  assert.equal(parsed.artworks[0].technique, '', 'dirty optional technique is dropped');
  assert.equal(parsed.artworks[0].tombstone, '', 'dirty optional tombstone is dropped');
  assert.equal(parsed.count, 2, 'the payload itself still parses');
});

test('parsesCma rejects drifted or dirty envelopes, fail-closed', () => {
  assert.throws(() => cma.parsesCma(null, 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma([], 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma('art', 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { info: null }), 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { info: { total: 'many' } }), 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { info: { total: -1 } }), 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: 'rows' }), 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: new Array(25).fill(artworkFor(1, 'X')) }), 'monet'),
    /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [null] }), 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [artworkFor(0, 'Zero id')] }), 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [artworkFor(1.5, 'Fractional id')] }), 'monet'),
    /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [artworkFor(1, 'Dirty\x01title')] }), 'monet'),
    /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [artworkFor(1, '')] }), 'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [Object.assign(artworkFor(1, 'T'), { accession_number: '' })] }),
    'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [Object.assign(artworkFor(1, 'T'), { accession_number: '1958/39' })] }),
    'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [Object.assign(artworkFor(1, 'T'), { accession_number: null })] }),
    'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [Object.assign(artworkFor(1, 'T'), { creators: 'one' })] }),
    'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(
    Object.assign({}, REAL_SHAPE, { data: [Object.assign(artworkFor(1, 'T'), { culture: 'France' })] }),
    'monet'), /malformed/);
  assert.throws(() => cma.parsesCma(REAL_SHAPE, 'War & Peace'), /malformed/);
  assert.throws(() => cma.parsesCma(REAL_SHAPE, ''), /malformed/);
});

test('parsesCma truncates over-long titles and tombstones honestly', () => {
  const longTitle = 'The Very Long Complete Title Of An Artwork'.repeat(4);
  const payload = {
    info: { total: 1, parameters: {} },
    data: [artworkFor(1, longTitle)]
  };
  let parsed = cma.parsesCma(payload, 'long');
  assert.equal(parsed.artworks[0].title.length, cma.maxTitleChars + 3);
  assert.ok(parsed.artworks[0].title.endsWith('...'));
  assert.equal(parsed.anyTruncated, true);
  payload.data[0].title = 'Short title';
  payload.data[0].tombstone = 'Tombstone line for a framed and unframed impressionist painting with full provenance, measurements, and credit line details.'.repeat(3);
  parsed = cma.parsesCma(payload, 'long');
  assert.equal(parsed.artworks[0].tombstone.length, cma.maxTombstoneChars + 3);
  assert.equal(parsed.anyTruncated, true);
});

test('classifiesError maps HTTP and network failures to friendly, honest text', () => {
  assert.match(cma.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(cma.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(cma.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(cma.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(cma.classifiesError(new Error('The museum request timed out.')), /timed out/);
  assert.match(cma.classifiesError(new Error('The museum response was malformed.')), /could not be read/);
  assert.match(cma.classifiesError(new Error('too large to read safely')), /too large/);
  assert.match(cma.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable/);
  assert.equal(cma.classifiesError(new Error('some other failure')), null);
  assert.equal(cma.classifiesError(null), null);
});

test('fetchesArtworks rejects a missing fetch without touching the network', async () => {
  await assert.rejects(
    () => cma.fetchesArtworks(null, 'monet'),
    /unavailable in this environment/
  );
  await assert.rejects(
    () => cma.fetchesArtworks(undefined, 'monet'),
    /unavailable in this environment/
  );
});

test('fetchesArtworks refuses dirty search words before calling fetch', async () => {
  let fetchCalls = 0;
  const countingFetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  await assert.rejects(
    () => cma.fetchesArtworks(countingFetch, 'War & Peace'),
    /letters/
  );
  assert.equal(fetchCalls, 0, 'no fetch may happen for dirty search words');
});

test('fetchesArtworks builds the URL, reads the bounded body, and parses', async () => {
  let seenUrl = '';
  let seenInit = null;
  const payload = JSON.stringify(REAL_SHAPE);
  const fetchImpl = (url, init) => {
    seenUrl = url;
    seenInit = init;
    return Promise.resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          let served = false;
          return {
            read() {
              if (served) return Promise.resolve({ done: true, value: undefined });
              served = true;
              return Promise.resolve({ done: false, value: new TextEncoder().encode(payload) });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  };
  const parsed = await cma.fetchesArtworks(fetchImpl, 'monet');
  assert.equal(
    seenUrl,
    'https://openaccess-api.clevelandart.org/api/artworks/?q=monet&has_image=1&limit=24'
  );
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(seenInit.referrerPolicy, 'no-referrer');
  assert.equal(seenInit.redirect, 'error');
  assert.equal(seenInit.headers['Accept'], 'application/json');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.artworks[0].id, 135382);
});

test('fetchesArtworks maps an HTTP failure to the friendly message honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 503, body: null });
  await assert.rejects(
    () => cma.fetchesArtworks(fetchImpl, 'monet'),
    (error) => error.message.indexOf('server problem') !== -1
      && error.originalMessage === 'HTTP 503'
  );
});

test('fetchesArtworks rejects a malformed JSON body as unreadable', async () => {
  const fetchImpl = () => Promise.resolve({
    ok: true,
    status: 200,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: new TextEncoder().encode('not json at all') });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  });
  await assert.rejects(
    () => cma.fetchesArtworks(fetchImpl, 'monet'),
    /could not be read/
  );
});
