'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../origin-logic.js');
}
if (!logic) logic = globalThis.DaymarkOrigin;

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

test('normalizesName: trims, collapses whitespace and keeps clean names', () => {
  assert.strictEqual(logic.normalizesName('  Arun   Kumar '), 'Arun Kumar');
  assert.strictEqual(logic.normalizesName('Ana'), 'Ana');
  assert.strictEqual(logic.normalizesName('Zoe'), 'Zoe');
});

test('normalizesName: refuses junk before any fetch', () => {
  assert.strictEqual(logic.normalizesName(null), null);
  assert.strictEqual(logic.normalizesName(undefined), null);
  assert.strictEqual(logic.normalizesName(42), null);
  assert.strictEqual(logic.normalizesName(''), null);
  assert.strictEqual(logic.normalizesName('   '), null);
  assert.strictEqual(logic.normalizesName('12345'), null);
  assert.strictEqual(logic.normalizesName('bad' + String.fromCharCode(7) + 'name'), null);
  assert.strictEqual(logic.normalizesName('a'.repeat(41)), null);
});

test('buildsOriginUrl: pinned keyless HTTPS endpoint with the name', () => {
  const url = logic.buildsOriginUrl('Arun');
  assert.ok(url.indexOf('https://api.nationalize.io/?name=') === 0, 'endpoint must stay the pinned nationalize API');
  assert.ok(url.indexOf('Arun') !== -1);
});

test('buildsOriginUrl: refuses an invalid name with plain words', () => {
  assert.throws(() => logic.buildsOriginUrl('   '), /Enter a name/);
  assert.throws(() => logic.buildsOriginUrl('a'.repeat(41)), /Enter a name/);
});

test('parsesOrigin: accepts a clean record and sorts countries by probability', () => {
  const record = logic.parsesOrigin({
    name: 'arun',
    count: 160267,
    country: [
      { country_id: 'AE', probability: 0.043476 },
      { country_id: 'IN', probability: 0.586851 },
      { country_id: 'OM', probability: 0.041515 }
    ]
  });
  assert.strictEqual(record.name, 'arun');
  assert.strictEqual(record.count, 160267);
  assert.strictEqual(record.predicted, true);
  assert.strictEqual(record.countries.length, 3);
  assert.strictEqual(record.countries[0].countryId, 'IN');
  assert.strictEqual(record.countries[0].percent, 58.7);
  assert.strictEqual(record.countries[1].countryId, 'AE');
  assert.strictEqual(record.countries[2].countryId, 'OM');
});

test('parsesOrigin: an empty country array is honest data, not an error', () => {
  const record = logic.parsesOrigin({ name: 'xqzvw', count: 3, country: [] });
  assert.strictEqual(record.predicted, false);
  assert.strictEqual(record.countries.length, 0);
});

test('parsesOrigin: caps the country list at five entries', () => {
  const payload = {
    name: 'arun',
    count: 99,
    country: [
      { country_id: 'IN', probability: 0.3 },
      { country_id: 'AE', probability: 0.2 },
      { country_id: 'OM', probability: 0.15 },
      { country_id: 'QA', probability: 0.1 },
      { country_id: 'US', probability: 0.08 },
      { country_id: 'GB', probability: 0.05 },
      { country_id: 'DE', probability: 0.02 }
    ]
  };
  const record = logic.parsesOrigin(payload);
  assert.strictEqual(record.countries.length, 5);
  assert.strictEqual(record.countries[0].countryId, 'IN');
  assert.strictEqual(record.countries[4].countryId, 'US');
});

test('parsesOrigin: rounds percentages half away from zero to one decimal', () => {
  const record = logic.parsesOrigin({ name: 'ar', count: 2, country: [{ country_id: 'IN', probability: 0.586851 }] });
  assert.strictEqual(record.countries[0].percent, 58.7);
  const record2 = logic.parsesOrigin({ name: 'ar', count: 2, country: [{ country_id: 'IN', probability: 0.125 }] });
  assert.strictEqual(record2.countries[0].percent, 12.5);
  const record3 = logic.parsesOrigin({ name: 'ar', count: 2, country: [{ country_id: 'IN', probability: 0.135 }] });
  assert.strictEqual(record3.countries[0].percent, 13.5);
});

test('parsesOrigin: rejects malformed payloads', () => {
  assert.throws(() => logic.parsesOrigin(null), /malformed/);
  assert.throws(() => logic.parsesOrigin('nope'), /malformed/);
  assert.throws(() => logic.parsesOrigin([1, 2]), /malformed/);
  assert.throws(() => logic.parsesOrigin({ count: 12, country: [] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: '', count: 12, country: [] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok' + String.fromCharCode(3), count: 12, country: [] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', country: [] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: -1, country: [] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12.5, country: [] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12 }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: 'IN' }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: [null] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: [{ country_id: 'in', probability: 0.5 }] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: [{ country_id: 'IND', probability: 0.5 }] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: [{ country_id: 'IN', probability: 1.5 }] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: [{ country_id: 'IN', probability: -0.1 }] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: [{ country_id: 'IN', probability: '0.5' }] }), /malformed/);
  assert.throws(() => logic.parsesOrigin({ name: 'ok', count: 12, country: [{ country_id: 'IN' }] }), /malformed/);
});

test('parsesOrigin: oversized names are truncated with an honest flag', () => {
  const record = logic.parsesOrigin({ name: 'n'.repeat(60), count: 1, country: [] });
  assert.strictEqual(record.name.length, 43); // 40 chars + '...'
  assert.strictEqual(record.nameTruncated, true);
});

test('classifiesError: maps known failures to plain words', () => {
  assert.ok(/limited/.test(logic.classifiesError(new Error('HTTP 429'))));
  assert.ok(/server problem/.test(logic.classifiesError(new Error('HTTP 503'))));
  assert.ok(/timed out/.test(logic.classifiesError(new Error('The request timed out.'))));
  assert.ok(/could not be read/.test(logic.classifiesError(new Error('The name origin response was malformed.'))));
  assert.ok(/too large/.test(logic.classifiesError(new Error('too large to read safely'))));
  assert.strictEqual(logic.classifiesError(new Error('surprise')), null);
});

test('fetchesOrigin: requires fetch', async () => {
  await assert.rejects(() => logic.fetchesOrigin(null, 'Arun'), /unavailable/);
});

test('fetchesOrigin: fetches, parses and returns the pinned url', async () => {
  const seen = [];
  const payload = '{"name":"arun","count":160267,"country":[{"country_id":"IN","probability":0.586851}]}';
  const record = await logic.fetchesOrigin((url, init) => {
    seen.push({ url: url, init: init });
    return Promise.resolve(makeStreamResponse(payload));
  }, '  Arun  ');
  assert.strictEqual(record.name, 'arun');
  assert.strictEqual(record.count, 160267);
  assert.strictEqual(record.countries[0].countryId, 'IN');
  assert.strictEqual(record.countries[0].percent, 58.7);
  assert.strictEqual(seen.length, 1);
  assert.ok(seen[0].url.indexOf('https://api.nationalize.io/?name=') === 0);
  assert.strictEqual(seen[0].init.cache, 'no-store');
});

test('fetchesOrigin: HTTP failures map to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesOrigin(() => Promise.resolve(makeStreamResponse('', false, 429)), 'Arun'),
    /limited/
  );
});

test('fetchesOrigin: malformed JSON maps to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesOrigin(() => Promise.resolve(makeStreamResponse('not json')), 'Arun'),
    /could not be read/
  );
});

test('fetchesOrigin: dirty payloads are refused even over HTTP 200', async () => {
  await assert.rejects(
    () => logic.fetchesOrigin(
      () => Promise.resolve(makeStreamResponse('{"name":"arun","count":12,"country":[{"country_id":"IN","probability":9}]}')),
      'Arun'
    ),
    /could not be read/
  );
});
