'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../poem-logic.js');
}
if (!logic) logic = globalThis.DaymarkPoem;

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

const samplePayload = () => ([
  {
    title: 'The Road Not Taken',
    author: 'Robert Frost',
    lines: [
      'Two roads diverged in a yellow wood,',
      'And sorry I could not travel both',
      '',
      'And be one traveler, long I stood'
    ],
    linecount: '4'
  }
]);

test('buildsPoemUrl pins the keyless PoetryDB endpoint', () => {
  assert.strictEqual(logic.buildsPoemUrl(), 'https://poetrydb.org/random');
});

test('normalizesAuthor falls back to an honest unknown-author label', () => {
  assert.strictEqual(logic.normalizesAuthor('Robert Frost'), 'Robert Frost');
  assert.strictEqual(logic.normalizesAuthor('  Emily Dickinson  '), 'Emily Dickinson');
  assert.strictEqual(logic.normalizesAuthor(''), 'Unknown author');
  assert.strictEqual(logic.normalizesAuthor('   '), 'Unknown author');
  assert.strictEqual(logic.normalizesAuthor(null), 'Unknown author');
  assert.strictEqual(logic.normalizesAuthor(undefined), 'Unknown author');
  assert.strictEqual(logic.normalizesAuthor(42), 'Unknown author');
});

test('parsesPoem reads the PoetryDB response into an honest record', () => {
  const record = logic.parsesPoem(samplePayload());
  assert.strictEqual(record.title, 'The Road Not Taken');
  assert.strictEqual(record.titleTruncated, false);
  assert.strictEqual(record.author, 'Robert Frost');
  assert.strictEqual(record.authorTruncated, false);
  assert.strictEqual(record.lineCount, 4);
  assert.ok(record.excerpt.includes('Two roads diverged in a yellow wood,'));
  assert.ok(record.excerpt.includes('And be one traveler, long I stood'));
  assert.ok(record.excerpt.includes('\n\n'), 'stanza breaks are kept as blank separators');
  assert.strictEqual(record.excerptTruncated, false);
});

test('parsesPoem throws on malformed payloads', () => {
  assert.throws(() => logic.parsesPoem(null), /malformed/);
  assert.throws(() => logic.parsesPoem('nope'), /malformed/);
  assert.throws(() => logic.parsesPoem({}), /malformed/);
  assert.throws(() => logic.parsesPoem([]), /no poem/);
  assert.throws(() => logic.parsesPoem([{}]), /malformed/);
  assert.throws(() => logic.parsesPoem([{ title: '', author: 'A', lines: ['x'] }]), /malformed/);
  assert.throws(() => logic.parsesPoem([{ title: 'T', author: 'A' }]), /malformed/);
  assert.throws(() => logic.parsesPoem([{ title: 'T', author: 'A', lines: [] }]), /malformed/);
  assert.throws(() => logic.parsesPoem([{ title: 'T', author: 'A', lines: ['ok', 42] }]), /malformed/);
  assert.throws(() => logic.parsesPoem([{ title: 'T', author: 'A', lines: ['bad\x01char'] }]), /malformed/);
  assert.throws(() => logic.parsesPoem([{ title: 'T\u0007', author: 'A', lines: ['x'] }]), /malformed/);
});

test('parsesPoem caps an oversized poem honestly', () => {
  const payload = [{
    title: 'Big poem',
    author: 'A. Poet',
    lines: []
  }];
  for (let i = 0; i < 500; i += 1) payload[0].lines.push('line ' + i);
  const record = logic.parsesPoem(payload);
  assert.strictEqual(record.excerptTruncated, true);
  assert.strictEqual(record.lineCount, 500);
});

test('parsesPoem flags honest truncation on oversized fields', () => {
  const payload = samplePayload();
  payload[0].title = 'T'.repeat(500);
  payload[0].author = 'A'.repeat(300);
  const record = logic.parsesPoem(payload);
  assert.strictEqual(record.titleTruncated, true);
  assert.ok(record.title.endsWith('...'));
  assert.strictEqual(record.authorTruncated, true);
  assert.ok(record.author.endsWith('...'));
});

test('excerptFrom reports the line cap without hiding the cut', () => {
  const lines = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const shaped = logic.excerptFrom(lines);
  assert.strictEqual(shaped.truncated, true);
  assert.ok(shaped.text.startsWith('one'));
  assert.ok(!shaped.text.includes('ten'));
  assert.strictEqual(logic.excerptFrom(null).text, '');
  assert.strictEqual(logic.excerptFrom([]).text, '');
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The poem request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The poem response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The poem response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesPoem calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesPoem(fetchImpl);
  assert.strictEqual(requested, 'https://poetrydb.org/random');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, requested);
  assert.strictEqual(record.title, 'The Road Not Taken');
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesPoem(failing); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The public PoetryDB limited this request. Try again in a moment.');
  const notFound = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  message = '';
  try { await logic.fetchesPoem(notFound); } catch (error) { message = error.message; }
  assert.ok(message.includes('was not found'));
});

test('a non-JSON payload is rejected as malformed', async () => {
  let message = '';
  try {
    await logic.fetchesPoem(async () => okResponse('<html>blocked</html>'));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('an oversized payload is rejected with an honest limit message', async () => {
  const big = samplePayload();
  big[0].padding = 'x'.repeat(300 * 1024);
  let message = '';
  try {
    await logic.fetchesPoem(async () => okResponse(JSON.stringify(big)));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('too large'));
});

test('an empty poem list degrades with an honest message', async () => {
  let message = '';
  try {
    await logic.fetchesPoem(async () => okResponse('[]'));
  } catch (error) { message = error.message; }
  assert.ok(message.includes('no poem'));
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesPoem(null); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
