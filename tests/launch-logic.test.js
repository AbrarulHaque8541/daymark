'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../launch-logic.js');
}
if (!logic) logic = globalThis.DaymarkLaunch;

function goodPayload(overrides) {
  const launch = Object.assign({
    id: 'b0dc988c-ea4a-423f-81b6-6b0fbe7cc17c',
    name: 'Falcon 9 Block 5 | OneWeb 21',
    status: { id: 1, name: 'Go for Launch', abbrev: 'Go' },
    net: '2026-12-10T15:50:00Z',
    lsp_name: 'SpaceX',
    mission: 'OneWeb 21',
    pad: 'Space Launch Complex 4E',
    location: 'Vandenberg SFB, CA, USA',
    image: 'https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg',
    type: 'list'
  }, overrides || {});
  return { count: 470, results: [launch] };
}

test('parsesLaunch accepts the documented Launch Library 2 list-mode payload', () => {
  const record = logic.parsesLaunch(goodPayload());
  assert.strictEqual(record.name, 'Falcon 9 Block 5 | OneWeb 21');
  assert.strictEqual(record.status, 'Go for Launch');
  assert.strictEqual(record.net, '2026-12-10T15:50:00Z');
  assert.strictEqual(record.lsp, 'SpaceX');
  assert.strictEqual(record.mission, 'OneWeb 21');
  assert.strictEqual(record.pad, 'Space Launch Complex 4E');
  assert.strictEqual(record.location, 'Vandenberg SFB, CA, USA');
  assert.strictEqual(record.image, 'https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg');
  assert.strictEqual(record.siteUrl, 'https://thespacedevs.com/llapi/');
  assert.strictEqual(record.netMs, Date.UTC(2026, 11, 10, 15, 50, 0));
});

test('parsesLaunch tolerates null optional fields honestly', () => {
  const p = goodPayload({
    lsp_name: null,
    mission: null,
    pad: null,
    location: null,
    image: null
  });
  const record = logic.parsesLaunch(p);
  assert.strictEqual(record.lsp, '');
  assert.strictEqual(record.mission, '');
  assert.strictEqual(record.pad, '');
  assert.strictEqual(record.location, '');
  assert.strictEqual(record.image, '');
  assert.strictEqual(record.imageTruncated, false);
});

test('parsesLaunch rejects non-object, array, and wrong-shape payloads', () => {
  assert.throws(() => logic.parsesLaunch(null), /malformed/);
  assert.throws(() => logic.parsesLaunch('nope'), /malformed/);
  assert.throws(() => logic.parsesLaunch([]), /malformed/);
  assert.throws(() => logic.parsesLaunch({}), /malformed/);
  assert.throws(() => logic.parsesLaunch({ results: [] }), /malformed/);
  assert.throws(() => logic.parsesLaunch({ count: 2, results: [goodPayload().results[0], goodPayload().results[0]] }), /malformed/);
});

test('parsesLaunch rejects dirty launch records', () => {
  const base = () => goodPayload();
  let p = base(); p.results[0] = null;
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = base(); p.results[0] = 'Falcon 9';
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = base(); p.results[0].name = '';
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = base(); p.results[0].name = 42;
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = base(); p.results[0].name = ' padded';
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = base(); p.results[0].name = 'line' + String.fromCharCode(10) + 'break';
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = base(); delete p.results[0].name;
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
});

test('parsesLaunch rejects dirty or missing status blocks', () => {
  let p = goodPayload(); p.results[0].status = null;
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = goodPayload(); p.results[0].status = 'Go';
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = goodPayload(); p.results[0].status = {};
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = goodPayload(); p.results[0].status = { id: 1, name: '' };
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = goodPayload(); p.results[0].status = { id: 1, name: 7 };
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
});

test('parsesLaunch rejects loose or impossible NET timestamps', () => {
  let p = goodPayload(); p.results[0].net = '2026-12-10T15:50:00';
  assert.throws(() => logic.parsesLaunch(p), /malformed/, 'missing Z is rejected');
  p = goodPayload(); p.results[0].net = '2026-12-10 15:50:00Z';
  assert.throws(() => logic.parsesLaunch(p), /malformed/, 'missing T is rejected');
  p = goodPayload(); p.results[0].net = '2026-12-10T15:50:00.000Z';
  assert.throws(() => logic.parsesLaunch(p), /malformed/, 'millisecond form is rejected');
  p = goodPayload(); p.results[0].net = '2026-13-10T15:50:00Z';
  assert.throws(() => logic.parsesLaunch(p), /malformed/, 'month 13 is rejected');
  p = goodPayload(); p.results[0].net = '2026-02-30T15:50:00Z';
  assert.throws(() => logic.parsesLaunch(p), /malformed/, 'February 30 is rejected');
  p = goodPayload(); p.results[0].net = '2026-12-10T25:50:00Z';
  assert.throws(() => logic.parsesLaunch(p), /malformed/, 'hour 25 is rejected');
  p = goodPayload(); delete p.results[0].net;
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
  p = goodPayload(); p.results[0].net = 1765381800000;
  assert.throws(() => logic.parsesLaunch(p), /malformed/);
});

test('isIsoUtc and parsesIsoMs agree on the accepted window of timestamps', () => {
  assert.strictEqual(logic.isIsoUtc('2026-12-10T15:50:00Z'), true);
  assert.strictEqual(logic.isIsoUtc('1999-01-01T00:00:00Z'), true);
  assert.strictEqual(logic.isIsoUtc('2026-12-10t15:50:00z'), false);
  assert.strictEqual(logic.isIsoUtc('2026-12-10T15:50:0Z'), false);
  assert.strictEqual(logic.parsesIsoMs('2026-12-10T15:50:00Z'), Date.UTC(2026, 11, 10, 15, 50, 0));
  assert.ok(Number.isNaN(logic.parsesIsoMs('2026-12-10T15:50:00')));
  assert.ok(Number.isNaN(logic.parsesIsoMs('nope')));
});

test('parsesLaunch truncates over-long fields with honest flags', () => {
  const longName = 'F'.repeat(180);
  let p = goodPayload({ name: longName });
  let record = logic.parsesLaunch(p);
  assert.strictEqual(record.name.length, 120);
  assert.strictEqual(record.nameTruncated, true);
  p = goodPayload({ mission: 'M'.repeat(260) });
  record = logic.parsesLaunch(p);
  assert.strictEqual(record.mission.length, 200);
  assert.strictEqual(record.missionTruncated, true);
  p = goodPayload({ lsp_name: 'S'.repeat(90) });
  record = logic.parsesLaunch(p);
  assert.strictEqual(record.lsp.length, 80);
  assert.strictEqual(record.lspTruncated, true);
  p = goodPayload();
  record = logic.parsesLaunch(p);
  assert.strictEqual(record.nameTruncated, false);
});

test('sanitizesLaunchImage only accepts the pinned thespacedevs media space', () => {
  assert.strictEqual(
    logic.sanitizesLaunchImage('https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg').text,
    'https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg'
  );
  assert.strictEqual(logic.sanitizesLaunchImage('http://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/images/falcon_9.jpeg').text, '');
  assert.strictEqual(logic.sanitizesLaunchImage('https://evil.example/media/images/falcon_9.jpeg').text, '');
  assert.strictEqual(logic.sanitizesLaunchImage('https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/').text, '', 'a bare prefix is not an image');
  assert.strictEqual(logic.sanitizesLaunchImage(null).text, '');
  assert.strictEqual(logic.sanitizesLaunchImage(undefined).text, '');
  assert.strictEqual(logic.sanitizesLaunchImage(42).text, '');
});

test('describesCountdown renders plain T-minus language', () => {
  const net = Date.UTC(2026, 11, 10, 15, 50, 0);
  assert.strictEqual(logic.describesCountdown(net, net - 3 * 86400000), 'T-minus 3 days 0 hours');
  assert.strictEqual(logic.describesCountdown(net, net - 36 * 3600000 - 5 * 60000), 'T-minus 1 day 12 hours 5 minutes');
  assert.strictEqual(logic.describesCountdown(net, net - 5 * 3600000 - 2 * 60000), 'T-minus 5 hours 2 minutes');
  assert.strictEqual(logic.describesCountdown(net, net - 90 * 1000), 'T-minus 1 minutes');
  assert.strictEqual(logic.describesCountdown(net, net + 60000), 'underway or complete');
  assert.strictEqual(logic.describesCountdown(net, net), 'underway or complete');
  assert.strictEqual(logic.describesCountdown(NaN, net), '');
  assert.strictEqual(logic.describesCountdown(net, NaN), '');
});

test('classifiesError maps HTTP, timeout, malformed, too-large and unavailable families to plain words', () => {
  assert.strictEqual(logic.classifiesError(new Error('HTTP 429')), 'The launch library limited this request. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 403')), 'The launch library limited this request. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 404')), 'The launch endpoint could not be found. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 400')), 'The launch library rejected the request (HTTP 400)');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 503')), 'The launch library had a server problem. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('The request timed out.')), 'The request timed out. Check your connection and try again.');
  assert.strictEqual(logic.classifiesError(new Error('The launch response was malformed.')), 'The launch response could not be read. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('The launch response was too large to read safely. Try again later.')), 'The launch response was too large to read safely. Try again later.');
  assert.strictEqual(logic.classifiesError(new Error('fetch is unavailable in this environment.')), 'The launch glance is unavailable in this environment.');
  assert.strictEqual(logic.classifiesError(new Error('mystery')), null);
  assert.strictEqual(logic.classifiesError(null), null);
});

test('fetchesLaunch refuses to run without a fetch function', async () => {
  await assert.rejects(() => logic.fetchesLaunch(null), /unavailable/);
  await assert.rejects(() => logic.fetchesLaunch(undefined), /unavailable/);
  await assert.rejects(() => logic.fetchesLaunch('nope'), /unavailable/);
});

function streamResponse(text, options) {
  const opts = options || {};
  const encoderBytes = [];
  for (let i = 0; i < text.length; i += 1) encoderBytes.push(text.charCodeAt(i) & 0xff);
  const chunks = opts.chunks || [new Uint8Array(encoderBytes)];
  let index = 0;
  return {
    ok: opts.ok !== false,
    status: opts.status === undefined ? 200 : opts.status,
    headers: { get: () => (opts.contentLength === undefined ? null : String(opts.contentLength)) },
    body: {
      cancel: async () => {},
      getReader: () => ({
        read: async () => (index < chunks.length ? { done: false, value: chunks[index++] } : { done: true }),
        cancel: async () => {},
        releaseLock: () => {}
      })
    }
  };
}

function tinyDecoder() {
  function Decoder() {}
  Decoder.prototype.decode = function (chunk) {
    if (!chunk) return '';
    let out = '';
    const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
    return out;
  };
  return Decoder;
}

const GOOD_JSON = JSON.stringify(goodPayload());

test('fetchesLaunch returns a parsed record on a live-shaped success response', async () => {
  const savedDecoder = globalThis.TextDecoder;
  globalThis.TextDecoder = tinyDecoder();
  try {
    const record = await logic.fetchesLaunch(async () => streamResponse(GOOD_JSON));
    assert.strictEqual(record.name, 'Falcon 9 Block 5 | OneWeb 21');
    assert.strictEqual(record.net, '2026-12-10T15:50:00Z');
    assert.strictEqual(record.url, logic.launchUrl);
  } finally {
    if (savedDecoder === undefined) delete globalThis.TextDecoder;
    else globalThis.TextDecoder = savedDecoder;
  }
});

test('fetchesLaunch maps non-2xx responses to the classified family', async () => {
  let message = '';
  try {
    await logic.fetchesLaunch(async () => streamResponse('nope', { ok: false, status: 429 }));
  } catch (error) {
    message = error.message;
  }
  assert.strictEqual(message, 'The launch library limited this request. Try again in a moment.');
});

test('fetchesLaunch maps malformed JSON bodies to a plain-words error', async () => {
  const savedDecoder = globalThis.TextDecoder;
  globalThis.TextDecoder = tinyDecoder();
  try {
    let message = '';
    try {
      await logic.fetchesLaunch(async () => streamResponse('not json at all'));
    } catch (error) {
      message = error.message;
    }
    assert.strictEqual(message, 'The launch response could not be read. Try again in a moment.');
  } finally {
    if (savedDecoder === undefined) delete globalThis.TextDecoder;
    else globalThis.TextDecoder = savedDecoder;
  }
});
