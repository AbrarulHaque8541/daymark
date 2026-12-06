'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../onthisday-logic.js');
}
if (!logic) logic = globalThis.DaymarkOnThisDay;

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

function sampleEvent(overrides) {
  return Object.assign({
    text: 'The first edition of the Guinness Book of Records is published.',
    year: 1954,
    pages: [
      {
        type: 'standard',
        title: 'Ginkgo Biloba',
        titles: { normalized: 'Guinness World Records' },
        content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Guinness_World_Records' } }
      }
    ]
  }, overrides || {});
}

function samplePayload() {
  return {
    selected: [
      sampleEvent(),
      sampleEvent({ text: 'A second curated highlight for this date.', year: 1991 })
    ]
  };
}

test('endpointUrl pins the keyless HTTPS Wikipedia selected-events feed', () => {
  assert.strictEqual(logic.endpointUrl, 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
});

test('normalizesDate resolves empty input to today from the injectable clock', () => {
  const resolved = logic.normalizesDate('', () => '2026-12-06T10:00:00.000Z');
  assert.strictEqual(resolved.date, '12-06');
  assert.strictEqual(resolved.defaulted, true);
  assert.strictEqual(logic.normalizesDate('  ', () => '2026-01-09T10:00:00.000Z').date, '01-09');
});

test('normalizesDate accepts valid explicit dates including February 29', () => {
  assert.strictEqual(logic.normalizesDate('02-29').date, '02-29');
  assert.strictEqual(logic.normalizesDate(' 12-06 ').date, '12-06');
  assert.strictEqual(logic.normalizesDate('04-30').date, '04-30');
});

test('normalizesDate refuses junk before any fetch can happen', () => {
  assert.throws(() => logic.normalizesDate('6-12'), /MM-DD/);
  assert.throws(() => logic.normalizesDate('abcdx'), /MM-DD/);
  assert.throws(() => logic.normalizesDate('13-01'), /month/);
  assert.throws(() => logic.normalizesDate('00-10'), /month/);
  assert.throws(() => logic.normalizesDate('04-31'), /does not exist/);
  assert.throws(() => logic.normalizesDate('02-30'), /does not exist/);
  assert.throws(() => logic.normalizesDate('12-00'), /does not exist/);
  assert.throws(() => logic.normalizesDate('1206'), /MM-DD/);
  assert.throws(() => logic.normalizesDate('12-067'), /MM-DD/);
  assert.throws(() => logic.normalizesDate(1206), /MM-DD/);
  assert.throws(() => logic.normalizesDate('ab-cd'), /MM-DD/);
});

test('describesYear formats BCE years honestly', () => {
  assert.strictEqual(logic.describesYear(1954), '1954');
  assert.strictEqual(logic.describesYear(-43), '43 BCE');
  assert.throws(() => logic.describesYear('1954'), /malformed/);
  assert.throws(() => logic.describesYear(1.5), /malformed/);
});

test('parsesSelected keeps the first highlights and validates pages', () => {
  const record = logic.parsesSelected(samplePayload());
  assert.strictEqual(record.count, 2);
  assert.strictEqual(record.events.length, 2);
  assert.strictEqual(record.events[0].yearLabel, '1954');
  assert.ok(record.events[0].text.indexOf('Guinness') !== -1);
  assert.strictEqual(record.events[0].title, 'Guinness World Records');
  assert.strictEqual(record.events[0].link, 'https://en.wikipedia.org/wiki/Guinness_World_Records');
});

test('parsesSelected caps the rendered list but reports the true count', () => {
  const payload = { selected: [] };
  for (let i = 0; i < 8; i += 1) {
    payload.selected.push(sampleEvent({ text: 'Highlight number ' + (i + 1), year: 1900 + i }));
  }
  const record = logic.parsesSelected(payload);
  assert.strictEqual(record.count, 8);
  assert.strictEqual(record.events.length, 5);
  assert.strictEqual(record.events[4].text, 'Highlight number 5');
});

test('parsesSelected tolerates events without pages and links without titles', () => {
  const record = logic.parsesSelected({
    selected: [
      sampleEvent({ pages: null }),
      sampleEvent({ pages: [{ title: 'Title Only' }] })
    ]
  });
  assert.strictEqual(record.events[0].title, null);
  assert.strictEqual(record.events[0].link, null);
  assert.strictEqual(record.events[1].title, 'Title Only');
  assert.strictEqual(record.events[1].link, null);
});

test('parsesSelected rejects malformed envelopes and dirty events', () => {
  assert.throws(() => logic.parsesSelected(null), /malformed/);
  assert.throws(() => logic.parsesSelected('nope'), /malformed/);
  assert.throws(() => logic.parsesSelected([]), /malformed/);
  assert.throws(() => logic.parsesSelected({}), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [] }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: ['junk'] }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [{ text: 'ok' }] }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [{ year: 1954 }] }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [{ text: 'ok', year: '1954' }] }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [{ text: 'ok', year: 100000 }] }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [{ text: 'ok', year: -5000 }] }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [{ text: '  ', year: 1954 }] }), /malformed/);
  assert.throws(() => logic.parsesSelected({
    selected: [{ text: 'bad' + String.fromCharCode(7) + 'text', year: 1954 }]
  }), /malformed/);
  assert.throws(() => logic.parsesSelected({ selected: [{ text: 'ok', year: 1954, pages: 'nope' }] }), /malformed/);
  assert.throws(() => logic.parsesSelected({
    selected: [{ text: 'ok', year: 1954, pages: ['junk'] }]
  }), /malformed/);
  assert.throws(() => logic.parsesSelected({
    selected: [sampleEvent({ pages: [{ content_urls: { desktop: { page: 'http://en.wikipedia.org/wiki/X' } } }] })]
  }), /malformed/);
  assert.throws(() => logic.parsesSelected({
    selected: [sampleEvent({ pages: [{ content_urls: 'nope' }] })]
  }), /malformed/);
});

test('parsesSelected rejects an oversized array instead of reading it all', () => {
  const huge = { selected: [] };
  for (let i = 0; i < logic.maxEntries + 1; i += 1) {
    huge.selected.push(sampleEvent({ text: 'Highlight ' + i }));
  }
  assert.throws(() => logic.parsesSelected(huge), /malformed/);
});

test('parsesSelected truncates oversized text, titles and links honestly', () => {
  const record = logic.parsesSelected({
    selected: [sampleEvent({
      text: 'T'.repeat(500),
      pages: [{ title: 'A'.repeat(200), content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/' + 'B'.repeat(400) } } }]
    })]
  });
  const event = record.events[0];
  assert.strictEqual(event.textTruncated, true);
  assert.ok(event.text.endsWith('...'));
  assert.ok(event.text.length <= 403);
  assert.strictEqual(event.titleTruncated, true);
  assert.ok(event.title.length <= 123);
  assert.strictEqual(event.linkTruncated, true);
  assert.ok(event.link.indexOf('https://en.wikipedia.org/wiki/') === 0);
});

test('classifyError explains limits, outages and timeouts in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 429')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The Wikipedia request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The Wikipedia response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The Wikipedia response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesOnThisDay calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesOnThisDay(fetchImpl, '12-06', () => '2026-12-06T10:00:00.000Z');
  assert.strictEqual(requested, 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/12-06');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.requestedUrl, requested);
  assert.strictEqual(record.date, '12-06');
  assert.strictEqual(record.defaulted, false);
});

test('fetchesOnThisDay resolves an empty date from the clock', async () => {
  let requested = null;
  const fetchImpl = async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesOnThisDay(fetchImpl, '', () => '2026-12-06T10:00:00.000Z');
  assert.strictEqual(requested, 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/12-06');
  assert.strictEqual(record.defaulted, true);
});

test('junk date input is refused before any network call', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; return okResponse('{}'); };
  await assert.rejects(() => logic.fetchesOnThisDay(fetchImpl, 'junk'), /MM-DD/);
  assert.strictEqual(calls, 0, 'no fetch may run for a refused date');
});

test('an HTTP 403 response surfaces the honest limit message', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesOnThisDay(failing, '12-06'), /limited this request/);
});

test('an HTTP 503 response surfaces the server-problem message', async () => {
  const failing = async () => ({ ok: false, status: 503, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesOnThisDay(failing, '12-06'), /server problem/);
});

test('a non-JSON body is reported as unreadable', async () => {
  const weird = async () => okResponse('<html>not json</html>');
  await assert.rejects(() => logic.fetchesOnThisDay(weird, '12-06'), /could not be read|malformed/);
});

test('a dirty envelope body is rejected after a successful fetch', async () => {
  const dirty = async () => okResponse('{"selected":[{"text":"ok"}]}');
  await assert.rejects(() => logic.fetchesOnThisDay(dirty, '12-06'), /could not be read/);
});

test('missing fetch degrades with an honest message', async () => {
  await assert.rejects(() => logic.fetchesOnThisDay(null, '12-06'), /unavailable in this environment/);
});
