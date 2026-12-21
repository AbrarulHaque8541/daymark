'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let logic;
if (typeof require === 'function') {
  logic = require('../meme-logic.js');
}
if (!logic) logic = globalThis.DaymarkMeme;

const HAPPY_MEME = {
  id: '181913649',
  name: 'Drake Hotline Bling',
  url: 'https://i.imgflip.com/30b1gx.jpg',
  width: 1200,
  height: 1200,
  box_count: 2,
  captions: 1597750
};

const HAPPY_ENVELOPE = {
  success: true,
  data: {
    memes: [
      HAPPY_MEME,
      {
        id: '87743020',
        name: 'Two Buttons',
        url: 'https://i.imgflip.com/1g8my4.jpg',
        width: 600,
        height: 908,
        box_count: 3,
        captions: 1236250
      }
    ]
  }
};

function makeTextResponse(text, ok) {
  return {
    ok: ok === undefined ? true : !!ok,
    status: ok === undefined ? 200 : (ok ? 200 : 404),
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            const bytes = new TextEncoder().encode(text);
            return Promise.resolve({ done: false, value: bytes });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

function stubFetch(payloadText, seenUrls) {
  return function (url) {
    if (seenUrls) seenUrls.push(url);
    return Promise.resolve(makeTextResponse(payloadText));
  };
}

test('the meme module pins the keyless HTTPS imgflip endpoint', () => {
  assert.equal(logic.endpoint, 'https://api.imgflip.com/get_memes');
  assert.equal(logic.imagePrefix, 'https://i.imgflip.com/');
  assert.equal(logic.sourcePageUrl, 'https://imgflip.com/');
  assert.deepEqual(logic.imageExtensions, ['jpg', 'png', 'gif']);
});

test('the meme module exports the documented pure surface', () => {
  for (const name of ['parsesMemes', 'picksMeme', 'classifiesError', 'fetchesMeme']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
  assert.equal(logic.maxEntries, 100);
  assert.equal(logic.maxIdChars, 20);
  assert.equal(logic.maxNameChars, 120);
  assert.equal(logic.maxImageLinkChars, 300);
});

test('parsesMemes accepts the live envelope and keeps clean optional fields', () => {
  const parsed = logic.parsesMemes(HAPPY_ENVELOPE);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, '181913649');
  assert.equal(parsed[0].name, 'Drake Hotline Bling');
  assert.equal(parsed[0].imageUrl, 'https://i.imgflip.com/30b1gx.jpg');
  assert.equal(parsed[0].width, 1200);
  assert.equal(parsed[0].height, 1200);
  assert.equal(parsed[0].boxCount, 2);
  assert.equal(parsed[0].captions, 1597750);
  assert.equal(parsed[0].sourceUrl, 'https://imgflip.com/');
});

test('parsesMemes refuses envelope shape drift', () => {
  assert.throws(() => logic.parsesMemes('not an object'), /malformed/);
  assert.throws(() => logic.parsesMemes(null), /malformed/);
  assert.throws(() => logic.parsesMemes([]), /malformed/);
  assert.throws(() => logic.parsesMemes({ success: false, data: { memes: [HAPPY_MEME] } }), /malformed/,
    'success false is refused');
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [] } }), /malformed/,
    'an empty meme list is refused');
  const tooMany = [];
  for (let i = 0; i < 101; i += 1) tooMany.push(HAPPY_MEME);
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: tooMany } }), /malformed/,
    'more than 100 entries are refused');
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [{ id: 'junk' }] } }), /malformed/,
    'no clean meme means the payload is refused');
});

test('parsesMemes requires a clean id', () => {
  const cases = [
    undefined,
    '',
    'has space',
    'semi;colon',
    'x'.repeat(21)
  ];
  for (const id of cases) {
    const entry = Object.assign({}, HAPPY_MEME, { id: id });
    assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [entry] } }), /malformed/,
      'a dirty id must be refused');
  }
});

test('parsesMemes requires a clean bounded name', () => {
  const long = Object.assign({}, HAPPY_MEME, { name: 'n'.repeat(121) });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [long] } }), /malformed/);
  const boundary = Object.assign({}, HAPPY_MEME, { name: 'n'.repeat(120) });
  assert.equal(logic.parsesMemes({ success: true, data: { memes: [boundary] } }).length, 1,
    'exactly 120 name chars are accepted');
});

test('parsesMemes pins the image host, extension and single-slash path', () => {
  const foreign = Object.assign({}, HAPPY_MEME, { url: 'https://cdn.example.com/30b1gx.jpg' });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [foreign] } }), /malformed/,
    'a foreign image host is refused');
  const protocol = Object.assign({}, HAPPY_MEME, { url: 'https://i.imgflip.com//30b1gx.jpg' });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [protocol] } }), /malformed/,
    'a double-slash path is refused');
  const ext = Object.assign({}, HAPPY_MEME, { url: 'https://i.imgflip.com/30b1gx.svg' });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [ext] } }), /malformed/,
    'a non-pinned extension is refused');
  const jpeg = Object.assign({}, HAPPY_MEME, { url: 'https://i.imgflip.com/30b1gx.jpeg' });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [jpeg] } }), /malformed/,
    'jpeg is not on the pinned extension list');
  const missing = Object.assign({}, HAPPY_MEME);
  delete missing.url;
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [missing] } }), /malformed/);
  const png = Object.assign({}, HAPPY_MEME, { url: 'https://i.imgflip.com/46e43q.png', id: '252600902' });
  assert.equal(logic.parsesMemes({ success: true, data: { memes: [png] } })[0].imageUrl,
    'https://i.imgflip.com/46e43q.png', 'png is accepted');
});

test('parsesMemes requires positive bounded dimensions', () => {
  const zero = Object.assign({}, HAPPY_MEME, { width: 0 });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [zero] } }), /malformed/);
  const big = Object.assign({}, HAPPY_MEME, { height: 10001 });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [big] } }), /malformed/);
  const dirty = Object.assign({}, HAPPY_MEME, { width: 'wide' });
  assert.throws(() => logic.parsesMemes({ success: true, data: { memes: [dirty] } }), /malformed/);
  const at = Object.assign({}, HAPPY_MEME, { height: 10000 });
  assert.equal(logic.parsesMemes({ success: true, data: { memes: [at] } }).length, 1,
    '10000 is inside the pinned bound');
});

test('parsesMemes degrades dirty optional fields to null instead of dropping the meme', () => {
  const dirty = Object.assign({}, HAPPY_MEME, { box_count: 99, captions: 'many' });
  const parsed = logic.parsesMemes({ success: true, data: { memes: [dirty] } });
  assert.equal(parsed.length, 1, 'the core still parses');
  assert.equal(parsed[0].boxCount, null);
  assert.equal(parsed[0].captions, null);
});

test('parsesMemes skips a dirty first meme and keeps a clean second one', () => {
  const mixed = JSON.parse(JSON.stringify(HAPPY_ENVELOPE));
  mixed.data.memes[0].url = 'https://evil.example/x.jpg';
  const parsed = logic.parsesMemes(mixed);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, '87743020', 'the second meme wins');
});

test('picksMeme picks deterministically from the clean survivors', () => {
  const memes = logic.parsesMemes(HAPPY_ENVELOPE);
  assert.equal(logic.picksMeme(memes, () => 0).id, '181913649');
  assert.equal(logic.picksMeme(memes, () => 0.5).id, '87743020');
  assert.equal(logic.picksMeme(memes, () => 0.999999).id, '87743020');
  assert.equal(logic.picksMeme(memes, () => 1).id, '87743020', 'rng 1 clamps to the last entry');
  assert.throws(() => logic.picksMeme([], () => 0.5), /malformed/);
});

test('fetchesMeme hits exactly the pinned keyless endpoint and picks locally', async () => {
  const seenUrls = [];
  const fetch = stubFetch(JSON.stringify(HAPPY_ENVELOPE), seenUrls);
  const meme = await logic.fetchesMeme(fetch, () => 0.25);
  assert.equal(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://api.imgflip.com/get_memes');
  assert.equal(meme.name, 'Drake Hotline Bling');
});

test('fetchesMeme refuses to reach the network without fetch', async () => {
  await assert.rejects(() => logic.fetchesMeme(undefined, () => 0.5), /fetch is unavailable/);
  await assert.rejects(() => logic.fetchesMeme('not a function', () => 0.5), /fetch is unavailable/);
});

test('fetchesMeme surfaces server problems with a friendly message', async () => {
  const fetch = function () {
    return Promise.resolve({ ok: false, status: 503, body: null });
  };
  await assert.rejects(() => logic.fetchesMeme(fetch, () => 0.5), /server problem/);
});

test('fetchesMeme reports malformed payloads honestly', async () => {
  const fetch = stubFetch('{"success":true,"data":{"memes":[]}}');
  await assert.rejects(() => logic.fetchesMeme(fetch, () => 0.5), /could not be read/);
});

test('classifiesError maps the known failure classes and passes others through', () => {
  assert.match(logic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(logic.classifiesError(new Error('The request timed out.')), /timed out/);
  assert.match(logic.classifiesError(new Error('The meme response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('payload too large to read safely')), /too large to read safely/);
  assert.equal(logic.classifiesError(new Error('something else')), null);
  assert.equal(logic.classifiesError(null), null);
});
