'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../name-stats-logic.js');
}
if (!logic) logic = globalThis.DaymarkNameStats;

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
  assert.strictEqual(logic.normalizesName('a'.repeat(61)), null);
});

test('buildsNameStatsUrl: pinned keyless HTTPS endpoint with the name', () => {
  const url = logic.buildsNameStatsUrl('Arun');
  assert.ok(url.indexOf('https://api.agify.io/?name=') === 0, 'endpoint must stay the pinned agify API');
  assert.ok(url.indexOf('Arun') !== -1);
});

test('buildsNameStatsUrl: refuses an invalid name with plain words', () => {
  assert.throws(() => logic.buildsNameStatsUrl('   '), /Enter a name/);
  assert.throws(() => logic.buildsNameStatsUrl('a'.repeat(61)), /Enter a name/);
});

test('parsesNameStats: accepts a clean record with an age', () => {
  const record = logic.parsesNameStats({ name: 'arun', count: 5823, age: 41 });
  assert.strictEqual(record.name, 'arun');
  assert.strictEqual(record.count, 5823);
  assert.strictEqual(record.age, 41);
  assert.strictEqual(record.ageKnown, true);
});

test('parsesNameStats: age null is honest data, not an error', () => {
  const record = logic.parsesNameStats({ name: 'xqzvw', count: 12, age: null });
  assert.strictEqual(record.age, null);
  assert.strictEqual(record.ageKnown, false);
});

test('parsesNameStats: age missing is tolerated like null', () => {
  const record = logic.parsesNameStats({ name: 'xqzvw', count: 12 });
  assert.strictEqual(record.ageKnown, false);
});

test('parsesNameStats: rejects malformed payloads', () => {
  assert.throws(() => logic.parsesNameStats(null), /malformed/);
  assert.throws(() => logic.parsesNameStats('nope'), /malformed/);
  assert.throws(() => logic.parsesNameStats([1, 2]), /malformed/);
  assert.throws(() => logic.parsesNameStats({ count: 12, age: 41 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: '', count: 12, age: 41 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'ok' + String.fromCharCode(3), count: 12 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'ok', age: 41 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'ok', count: -1 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'ok', count: 12.5 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'ok', count: 12, age: 0 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'ok', count: 12, age: 151 }), /malformed/);
  assert.throws(() => logic.parsesNameStats({ name: 'ok', count: 12, age: '41' }), /malformed/);
});

test('parsesNameStats: oversized names are truncated with an honest flag', () => {
  const record = logic.parsesNameStats({ name: 'n'.repeat(80), count: 1, age: 30 });
  assert.strictEqual(record.name.length, 63); // 60 chars + '...'
  assert.strictEqual(record.nameTruncated, true);
});

test('classifiesError: maps known failures to plain words', () => {
  assert.ok(/limited/.test(logic.classifiesError(new Error('HTTP 429'))));
  assert.ok(/server problem/.test(logic.classifiesError(new Error('HTTP 503'))));
  assert.ok(/timed out/.test(logic.classifiesError(new Error('The request timed out.'))));
  assert.ok(/could not be read/.test(logic.classifiesError(new Error('The name stats response was malformed.'))));
  assert.ok(/too large/.test(logic.classifiesError(new Error('too large to read safely'))));
  assert.strictEqual(logic.classifiesError(new Error('surprise')), null);
});

test('fetchesNameStats: requires fetch', async () => {
  await assert.rejects(() => logic.fetchesNameStats(null, 'Arun'), /unavailable/);
});

test('fetchesNameStats: fetches, parses and returns the pinned url', async () => {
  const seen = [];
  const record = await logic.fetchesNameStats((url, init) => {
    seen.push({ url: url, init: init });
    return Promise.resolve(makeStreamResponse('{"name":"arun","count":5823,"age":41}'));
  }, '  Arun  ');
  assert.strictEqual(record.name, 'arun');
  assert.strictEqual(record.count, 5823);
  assert.strictEqual(record.age, 41);
  assert.strictEqual(seen.length, 1);
  assert.ok(seen[0].url.indexOf('https://api.agify.io/?name=') === 0);
  assert.strictEqual(seen[0].init.cache, 'no-store');
});

test('fetchesNameStats: HTTP failures map to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesNameStats(() => Promise.resolve(makeStreamResponse('', false, 429)), 'Arun'),
    /limited/
  );
});

test('fetchesNameStats: malformed JSON maps to plain words', async () => {
  await assert.rejects(
    () => logic.fetchesNameStats(() => Promise.resolve(makeStreamResponse('not json')), 'Arun'),
    /could not be read/
  );
});

test('fetchesNameStats: dirty payloads are refused even over HTTP 200', async () => {
  await assert.rejects(
    () => logic.fetchesNameStats(() => Promise.resolve(makeStreamResponse('{"name":"arun","count":-3}')), 'Arun'),
    /could not be read/
  );
});
