'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let nasa;
if (typeof require === 'function') {
  nasa = require('../nasa-logic.js');
}
if (!nasa) nasa = globalThis.DaymarkNasa;

function makeBody(text) {
  const bytes = new TextEncoder().encode(text);
  let sent = false;
  return {
    getReader() {
      return {
        read() {
          if (sent) return Promise.resolve({ done: true });
          sent = true;
          return Promise.resolve({ done: false, value: bytes });
        },
        cancel() { return Promise.resolve(); }
      };
    },
    cancel() { return Promise.resolve(); }
  };
}

function cleanItem(overrides) {
  const base = {
    href: 'https://images-assets.nasa.gov/image/PIA25433/collection.json',
    links: [{ href: 'https://images-assets.nasa.gov/image/PIA25433/PIA25433~thumb.jpg', rel: 'preview' }],
    data: [{
      center: 'JPL',
      date_created: '2022-11-11T00:00:00Z',
      description: 'The dusty face of the Eagle Nebula in infrared light.',
      keywords: ['nebula', 'WISE'],
      nasa_id: 'PIA25433',
      title: 'Eagle Nebula in Infrared'
    }]
  };
  return Object.assign({}, base, overrides || {});
}

test('parsesStamp accepts only strict calendar-checked UTC stamps', () => {
  assert.equal(nasa.parsesStamp('2022-11-11T00:00:00Z'), '2022-11-11T00:00:00Z');
  assert.equal(nasa.parsesStamp('1958-10-01T00:00:00Z'), '1958-10-01T00:00:00Z', 'the archive founding year survives');
  assert.equal(nasa.parsesStamp('2024-02-29T00:00:00Z'), '2024-02-29T00:00:00Z', 'a leap Feb 29 survives');
  assert.equal(nasa.parsesStamp('2026-02-29T00:00:00Z'), null, 'a non-leap Feb 29 is refused');
  assert.equal(nasa.parsesStamp('2026-13-01T00:00:00Z'), null, 'month 13 is refused');
  assert.equal(nasa.parsesStamp('2026-04-31T00:00:00Z'), null, 'April 31 is refused');
  assert.equal(nasa.parsesStamp('2022-11-11 00:00:00Z'), null, 'a space separator is refused');
  assert.equal(nasa.parsesStamp('2022-11-11T00:00:00'), null, 'a missing Z is refused');
  assert.equal(nasa.parsesStamp('2022-11-11T24:00:00Z'), null, 'hour 24 is refused');
  assert.equal(nasa.parsesStamp('2022-11-11T00:60:00Z'), null, 'minute 60 is refused');
  assert.equal(nasa.parsesStamp('1899-12-31T23:59:59Z'), null, 'year 1899 is refused');
  assert.equal(nasa.parsesStamp('2101-01-01T00:00:00Z'), null, 'year 2101 is refused');
  assert.equal(nasa.parsesStamp('not-a-timestamp'), null);
  assert.equal(nasa.parsesStamp(42), null);
  assert.equal(nasa.parsesStamp(null), null);
});

test('parsesEntry accepts a clean entry and echoes the optional core', () => {
  const entry = nasa.parsesEntry(cleanItem());
  assert.equal(entry.id, 'PIA25433');
  assert.equal(entry.title, 'Eagle Nebula in Infrared');
  assert.equal(entry.stamp, '2022-11-11T00:00:00Z');
  assert.equal(entry.center, 'JPL');
  assert.equal(entry.description, 'The dusty face of the Eagle Nebula in infrared light.');
  assert.deepEqual(entry.keywords, ['nebula', 'WISE']);
  assert.equal(entry.image, 'https://images-assets.nasa.gov/image/PIA25433/PIA25433~thumb.jpg');
});

test('parsesEntry requires id and title and degrades every optional field honestly', () => {
  assert.equal(nasa.parsesEntry(cleanItem({ data: [{ nasa_id: 'bad id!', title: 'x' }] })), null, 'a dirty id drops the entry');
  assert.equal(nasa.parsesEntry(cleanItem({ data: [{ nasa_id: 'PIA25433', title: '' }] })), null, 'an empty title drops the entry');
  assert.equal(nasa.parsesEntry(cleanItem({ data: [] })), null, 'an empty data array drops the entry');
  assert.equal(nasa.parsesEntry(cleanItem({ data: 'nope' })), null, 'a non-array data drops the entry');
  assert.equal(nasa.parsesEntry(cleanItem({ data: [{ nasa_id: 42, title: 'x' }] })), null);
  const degraded = nasa.parsesEntry(cleanItem({
    data: [{ nasa_id: 'PIA25433', title: 'Eagle Nebula in Infrared', date_created: 'long ago', center: '', description: 42, keywords: 'none' }],
    links: [{ href: 'https://evil.example/x.jpg' }]
  }));
  assert.equal(degraded.id, 'PIA25433', 'a clean id still survives');
  assert.equal(degraded.stamp, null);
  assert.equal(degraded.center, null);
  assert.equal(degraded.description, null);
  assert.equal(degraded.keywords, null);
  assert.equal(degraded.image, null, 'a foreign image host is refused');
  assert.equal(nasa.parsesEntry(null), null);
  assert.equal(nasa.parsesEntry('text'), null);
  assert.equal(nasa.parsesEntry([]), null);
});

test('parsesEntry only ever accepts images on the pinned first-party asset host', () => {
  const foreign = nasa.parsesEntry(cleanItem({ links: [{ href: 'https://evil.example/pic.jpg' }] }));
  assert.equal(foreign.image, null);
  const protocol = nasa.parsesEntry(cleanItem({ links: [{ href: '//evil.example/pic.jpg' }] }));
  assert.equal(protocol.image, null);
  const executable = nasa.parsesEntry(cleanItem({ links: [{ href: 'https://images-assets.nasa.gov/image/PIA25433/pic.exe' }] }));
  assert.equal(executable.image, null);
  const json = nasa.parsesEntry(cleanItem({ links: [{ href: 'https://images-assets.nasa.gov/image/PIA25433/collection.json' }] }));
  assert.equal(json.image, null, 'a collection manifest is not an image');
  const doubled = nasa.parsesEntry(cleanItem({ links: [{ href: 'https://images-assets.nasa.gov//image/PIA25433/pic.jpg' }] }));
  assert.equal(doubled.image, null, 'a doubled slash is refused');
  const png = nasa.parsesEntry(cleanItem({ links: [{ href: 'https://images-assets.nasa.gov/image/PIA25433/pic.png' }] }));
  assert.equal(png.image, 'https://images-assets.nasa.gov/image/PIA25433/pic.png', 'a clean png survives');
});

test('parsesKeywords degrades as a whole when one word is dirty', () => {
  const dirty = nasa.parsesEntry(cleanItem({ data: [{ nasa_id: 'PIA25433', title: 'T', keywords: ['ok', 42] }] }));
  assert.equal(dirty.keywords, null);
  const long = [];
  for (let i = 0; i < 9; i += 1) long.push('k' + i);
  const tooMany = nasa.parsesEntry(cleanItem({ data: [{ nasa_id: 'PIA25433', title: 'T', keywords: long }] }));
  assert.equal(tooMany.keywords, null);
});

test('parsesCollection drops dirty entries with an honest count', () => {
  const parsed = nasa.parsesCollection({ collection: { items: [
    cleanItem(),
    cleanItem({ data: [{ nasa_id: 'bad id!', title: 'x' }] }),
    cleanItem({ data: [{ nasa_id: 'GSFC_20171208_Archive_e001861', title: 'Aurora from the ISS', date_created: '2017-12-08T00:00:00Z' }] })
  ] } });
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.dropped, 1);
  assert.equal(parsed.scanned, 3);
});

test('parsesCollection refuses malformed payloads and zero survivors', () => {
  assert.throws(() => nasa.parsesCollection(null), /malformed/);
  assert.throws(() => nasa.parsesCollection('nope'), /malformed/);
  assert.throws(() => nasa.parsesCollection([]), /malformed/);
  assert.throws(() => nasa.parsesCollection({}), /malformed/);
  assert.throws(() => nasa.parsesCollection({ collection: { items: cleanItem() } }), /malformed/);
  assert.throws(() => nasa.parsesCollection({ collection: { items: [] } }), /malformed/);
  assert.throws(() => nasa.parsesCollection({ collection: { items: [cleanItem({ data: [] })] } }), /no readable images/);
  const tooMany = [];
  for (let i = 0; i < 101; i += 1) tooMany.push(cleanItem({ data: [{ nasa_id: 'ID' + i, title: 'T' }] }));
  assert.throws(() => nasa.parsesCollection({ collection: { items: tooMany } }), /malformed/);
});

test('parsesCollection sorts newest-first, sinks undated entries, cap stays 8', () => {
  const parsed = nasa.parsesCollection({ collection: { items: [
    cleanItem({ data: [{ nasa_id: 'OLD1', title: 'Old', date_created: '2020-01-01T00:00:00Z' }] }),
    cleanItem({ data: [{ nasa_id: 'NEW1', title: 'New', date_created: '2024-06-01T00:00:00Z' }] }),
    cleanItem({ data: [{ nasa_id: 'NODATE', title: 'Undated' }] })
  ] } });
  assert.equal(parsed.entries[0].id, 'NEW1');
  assert.equal(parsed.entries[1].id, 'OLD1');
  assert.equal(parsed.entries[2].id, 'NODATE', 'an undated entry sinks to the tail');
  assert.equal(nasa.maxEntries, 8);
});

test('classifiesError maps failure classes to friendly messages', () => {
  assert.ok(nasa.classifiesError(new Error('HTTP 429')).indexOf('limited') !== -1);
  assert.ok(nasa.classifiesError(new Error('HTTP 404')).indexOf('rejected') !== -1);
  assert.ok(nasa.classifiesError(new Error('HTTP 503')).indexOf('server problem') !== -1);
  assert.ok(nasa.classifiesError(new Error('request timed out')).indexOf('timed out') !== -1);
  assert.ok(nasa.classifiesError(new Error('data was too large')).indexOf('too large') !== -1);
  assert.ok(nasa.classifiesError(new Error('response was malformed')).indexOf('could not be read') !== -1);
  assert.ok(nasa.classifiesError(new Error('fetch is unavailable in this environment.')).indexOf('unavailable in this environment') !== -1);
  assert.equal(nasa.classifiesError(new Error('mystery')), null);
  assert.equal(nasa.classifiesError(null), null);
});

test('fetchesEntries loads a real spotlight from a stubbed fetch on the pinned URL', async () => {
  const calls = [];
  const response = {
    ok: true,
    status: 200,
    body: makeBody(JSON.stringify({ collection: { items: [
      cleanItem(),
      cleanItem({ data: [{ nasa_id: 'GSFC_20171208_Archive_e001861', title: 'Aurora from the ISS' }] }),
      cleanItem({ data: [] })
    ] } }))
  };
  const fetchImpl = async (url, init) => {
    calls.push({ url: url, init: init });
    return response;
  };
  const parsed = await nasa.fetchesEntries(fetchImpl);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://images-api.nasa.gov/search?q=nebula&media_type=image');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.dropped, 1);
  assert.equal(parsed.total, 2);
});

test('fetchesEntries refuses non-200 responses with a typed friendly error', async () => {
  const fetchImpl = async () => ({ ok: false, status: 404, body: makeBody('') });
  let caught = null;
  try {
    await nasa.fetchesEntries(fetchImpl);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('rejected') !== -1);
  assert.equal(caught.originalMessage, 'HTTP 404');
});

test('fetchesEntries refuses a fetch-less environment with a typed error', async () => {
  let caught = null;
  try {
    await nasa.fetchesEntries(null);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the fetch must fail');
  assert.ok(caught.message.indexOf('unavailable in this environment') !== -1);
});
