'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../art-logic.js');
}
if (!logic) logic = globalThis.DaymarkArt;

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

function sampleObject(overrides) {
  return Object.assign({
    objectID: 435831,
    isPublicDomain: true,
    title: 'Young Woman Drawing',
    artistDisplayName: 'Marie Denis',
    objectDate: '1733',
    medium: 'Red chalk and graphite',
    culture: 'French',
    objectURL: 'https://www.metmuseum.org/art/collection/search/435831',
    primaryImageSmall: 'https://images.metmuseum.org/CRDImages/dp/web-large/DP-12998-001.jpg'
  }, overrides || {});
}

const listEnvelope = { total: 3, objectIDs: [435831, 435832, 435833] };

test('pinned endpoints are keyless and HTTPS-only', () => {
  assert.strictEqual(logic.listUrl, 'https://collectionapi.metmuseum.org/public/collection/v1/objects');
  assert.strictEqual(logic.objectUrl, 'https://collectionapi.metmuseum.org/public/collection/v1/objects/');
  assert.ok(logic.listUrl.indexOf('https://') === 0, 'list endpoint must be HTTPS');
  assert.ok(logic.objectUrl.indexOf('https://') === 0, 'object endpoint must be HTTPS');
});

test('the curated department table is non-empty with a valid default', () => {
  assert.ok(Array.isArray(logic.departments) && logic.departments.length >= 3);
  let defaultFound = false;
  for (let i = 0; i < logic.departments.length; i += 1) {
    const department = logic.departments[i];
    assert.ok(typeof department.id === 'number' && department.id >= 1);
    assert.ok(typeof department.name === 'string' && department.name.trim());
    if (department.id === logic.defaultDepartmentId) defaultFound = true;
  }
  assert.strictEqual(defaultFound, true, 'the default department must be in the table');
});

test('normalizesDepartment resolves empty input to the default', () => {
  assert.strictEqual(logic.normalizesDepartment('').id, logic.defaultDepartmentId);
  assert.strictEqual(logic.normalizesDepartment(null).name, 'European Paintings');
  assert.strictEqual(logic.normalizesDepartment('  ').name, 'European Paintings');
});

test('normalizesDepartment matches names case-insensitively and by id string', () => {
  assert.strictEqual(logic.normalizesDepartment('musical instruments').id, 18);
  assert.strictEqual(logic.normalizesDepartment('The Cloisters').id, 7);
  assert.strictEqual(logic.normalizesDepartment('18').id, 18);
});

test('normalizesDepartment refuses junk before any fetch', () => {
  assert.throws(() => logic.normalizesDepartment('Van Gogh'), /curated Met collections/);
  assert.throws(() => logic.normalizesDepartment('999'), /curated Met collections/);
  assert.throws(() => logic.normalizesDepartment(18), /curated Met collections/);
  assert.throws(() => logic.normalizesDepartment('bad' + String.fromCharCode(7) + 'dept'), /curated Met collections/);
});

test('buildsListUrl pins the departmentIds query parameter', () => {
  assert.strictEqual(
    logic.buildsListUrl(11),
    'https://collectionapi.metmuseum.org/public/collection/v1/objects?departmentIds=11'
  );
});

test('parsesList validates the envelope and every id', () => {
  const parsed = logic.parsesList(listEnvelope);
  assert.strictEqual(parsed.total, 3);
  assert.strictEqual(parsed.objectIDs.length, 3);
  assert.throws(() => logic.parsesList(null), /malformed/);
  assert.throws(() => logic.parsesList([]), /malformed/);
  assert.throws(() => logic.parsesList({ total: 1 }), /malformed/);
  assert.throws(() => logic.parsesList({ total: 0, objectIDs: [1] }), /malformed/);
  assert.throws(() => logic.parsesList({ total: 1, objectIDs: [] }), /malformed/);
  assert.throws(() => logic.parsesList({ total: 1, objectIDs: ['x'] }), /malformed/);
  assert.throws(() => logic.parsesList({ total: 1, objectIDs: [0] }), /malformed/);
  assert.throws(() => logic.parsesList({ total: 1, objectIDs: [1.5] }), /malformed/);
  assert.throws(() => logic.parsesList({ total: '3', objectIDs: [1] }), /malformed/);
});

test('parsesList rejects an oversized id pool with an honest message', () => {
  const huge = { total: logic.maxIds + 1, objectIDs: [] };
  for (let i = 0; i < logic.maxIds + 1; i += 1) huge.objectIDs.push(i + 1);
  assert.throws(() => logic.parsesList(huge), /too large/);
});

test('parsesObject keeps clean records and drops optional empties to null', () => {
  const record = logic.parsesObject(sampleObject({ artistDisplayName: '', culture: null }));
  assert.strictEqual(record.objectId, 435831);
  assert.strictEqual(record.title, 'Young Woman Drawing');
  assert.strictEqual(record.artist, null);
  assert.strictEqual(record.date, '1733');
  assert.strictEqual(record.culture, null);
  assert.strictEqual(record.objectUrl, 'https://www.metmuseum.org/art/collection/search/435831');
  assert.strictEqual(record.imageUrl, 'https://images.metmuseum.org/CRDImages/dp/web-large/DP-12998-001.jpg');
});

test('parsesObject is fail-closed on dirty or non-public records', () => {
  assert.throws(() => logic.parsesObject(null), /malformed/);
  assert.throws(() => logic.parsesObject('nope'), /malformed/);
  assert.throws(() => logic.parsesObject({ title: 'x' }), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ objectID: 0 })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ objectID: 1.5 })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ title: '' })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ title: '  ' })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ title: 'bad' + String.fromCharCode(7) + 'title' })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ isPublicDomain: false })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ objectURL: 'http://www.metmuseum.org/art/collection/search/435831' })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ primaryImageSmall: 'https://evil.example/x.jpg' })), /malformed/);
  assert.throws(() => logic.parsesObject(sampleObject({ medium: 42 })), /malformed/);
});

test('parsesObject truncates oversized fields honestly', () => {
  const record = logic.parsesObject(sampleObject({
    title: 'T'.repeat(300),
    artistDisplayName: 'A'.repeat(200),
    medium: 'M'.repeat(300),
    objectURL: 'https://www.metmuseum.org/art/collection/search/' + 'x'.repeat(400)
  }));
  assert.strictEqual(record.titleTruncated, true);
  assert.ok(record.title.endsWith('...'));
  assert.ok(record.title.length <= 203);
  assert.strictEqual(record.artistTruncated, true);
  assert.ok(record.medium.length <= 203);
  assert.ok(record.objectUrl.length <= 303);
  assert.ok(record.objectUrl.indexOf('https://www.metmuseum.org/art/') === 0);
});

test('classifyError explains limits, misses, outages and timeouts in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 429')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('No usable artwork'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The Met Museum request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The Met Museum response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The Met Museum response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesArtSpotlight runs the pinned two-call flow with no-store', async () => {
  const requested = [];
  const inits = [];
  const fetchImpl = async (url, init) => {
    requested.push(url);
    inits.push(init);
    if (url === logic.listUrl + '?departmentIds=11') {
      return okResponse(JSON.stringify(listEnvelope));
    }
    const objectId = Number(url.slice(logic.objectUrl.length));
    return okResponse(JSON.stringify(sampleObject({ objectID: objectId })));
  };
  const record = await logic.fetchesArtSpotlight(fetchImpl, '', () => 0.5);
  assert.strictEqual(requested.length, 2);
  assert.strictEqual(requested[0], logic.listUrl + '?departmentIds=11');
  assert.strictEqual(requested[1], logic.objectUrl + '435832', 'roll 0.5 over a 3-id pool picks the middle id');
  assert.strictEqual(inits[0].cache, 'no-store');
  assert.strictEqual(inits[1].cache, 'no-store');
  assert.strictEqual(record.department, 'European Paintings');
  assert.strictEqual(record.departmentId, 11);
  assert.strictEqual(record.poolSize, 3);
  assert.strictEqual(record.objectId, 435832);
});

test('an explicit department selection reaches the pinned list endpoint', async () => {
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(url);
    if (url === logic.listUrl + '?departmentIds=18') {
      return okResponse(JSON.stringify(listEnvelope));
    }
    const objectId = Number(url.slice(logic.objectUrl.length));
    return okResponse(JSON.stringify(sampleObject({ objectID: objectId })));
  };
  const record = await logic.fetchesArtSpotlight(fetchImpl, 'Musical Instruments', () => 0);
  assert.strictEqual(requested[0], logic.listUrl + '?departmentIds=18');
  assert.strictEqual(record.department, 'Musical Instruments');
});

test('a non-public-domain record triggers a retry with the next id', async () => {
  let objectCalls = 0;
  const fetchImpl = async (url) => {
    if (url.indexOf('/objects/') !== -1) {
      objectCalls += 1;
      const objectId = Number(url.slice(logic.objectUrl.length));
      if (objectCalls === 1) return okResponse(JSON.stringify(sampleObject({ objectID: objectId, isPublicDomain: false })));
      return okResponse(JSON.stringify(sampleObject({ objectID: objectId })));
    }
    return okResponse(JSON.stringify(listEnvelope));
  };
  const record = await logic.fetchesArtSpotlight(fetchImpl, '', () => 0);
  assert.strictEqual(objectCalls, 2, 'the retry ladder must skip the rejected record');
  assert.strictEqual(record.objectId, 435832);
});

test('a dirty object that stays dirty through the ladder surfaces an honest message', async () => {
  const fetchImpl = async (url) => {
    if (url.indexOf('/objects/') !== -1) return okResponse(JSON.stringify({ objectID: 1, title: '' }));
    return okResponse(JSON.stringify(listEnvelope));
  };
  await assert.rejects(() => logic.fetchesArtSpotlight(fetchImpl, '', () => 0), /No usable artwork|could not be read/);
});

test('a missing id pool after a successful list read is reported honestly', async () => {
  const fetchImpl = async (url) => {
    if (url === logic.listUrl + '?departmentIds=11') {
      return okResponse(JSON.stringify({ total: 1 }));
    }
    return okResponse(JSON.stringify(sampleObject()));
  };
  await assert.rejects(() => logic.fetchesArtSpotlight(fetchImpl, '', () => 0), /could not be read/);
});

test('an HTTP 403 list response surfaces the honest limit message', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesArtSpotlight(failing, '', () => 0), /limited this request/);
});

test('an HTTP 503 list response surfaces the server-problem message', async () => {
  const failing = async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesArtSpotlight(failing, '', () => 0), /server problem/);
});

test('a non-JSON body is reported as unreadable', async () => {
  const weird = async () => okResponse('<html>not json</html>');
  await assert.rejects(() => logic.fetchesArtSpotlight(weird, '', () => 0), /could not be read|malformed/);
});

test('an out-of-range rng is rejected instead of silently picking', async () => {
  const fetchImpl = async (url) => {
    if (url === logic.listUrl + '?departmentIds=11') {
      return okResponse(JSON.stringify(listEnvelope));
    }
    return okResponse(JSON.stringify(sampleObject()));
  };
  await assert.rejects(() => logic.fetchesArtSpotlight(fetchImpl, '', () => 1.2), /malformed/);
});

test('missing fetch degrades with an honest message', async () => {
  await assert.rejects(() => logic.fetchesArtSpotlight(null, '', () => 0), /unavailable in this environment/);
});
