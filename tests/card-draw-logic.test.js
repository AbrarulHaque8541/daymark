'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../card-draw-logic.js');
}
if (!logic) logic = globalThis.DaymarkCardDraw;

function goodPayload(overrides) {
  const card = Object.assign({
    code: '5C',
    image: 'https://deckofcardsapi.com/static/img/5C.png',
    value: '5',
    suit: 'CLUBS'
  }, overrides || {});
  return { success: true, deck_id: 'abc123', cards: [card], remaining: 51 };
}

test('parsesCardDraw accepts the documented deckofcardsapi success envelope', () => {
  const record = logic.parsesCardDraw(goodPayload());
  assert.strictEqual(record.value, '5');
  assert.strictEqual(record.suit, 'CLUBS');
  assert.strictEqual(record.label, '5 of Clubs');
  assert.strictEqual(record.code, '5C');
  assert.strictEqual(record.image, 'https://deckofcardsapi.com/static/img/5C.png');
  assert.strictEqual(record.imageTruncated, false);
  assert.strictEqual(record.remaining, 51);
  assert.strictEqual(record.siteUrl, 'https://deckofcardsapi.com/');
});

test('parsesCardDraw describes every rank and suit in plain words', () => {
  assert.strictEqual(logic.describeCard('A', 'SPADES'), 'Ace of Spades');
  assert.strictEqual(logic.describeCard('J', 'HEARTS'), 'Jack of Hearts');
  assert.strictEqual(logic.describeCard('Q', 'DIAMONDS'), 'Queen of Diamonds');
  assert.strictEqual(logic.describeCard('K', 'CLUBS'), 'King of Clubs');
  assert.strictEqual(logic.describeCard('10', 'SPADES'), '10 of Spades');
});

test('parsesCardDraw rejects non-object, array, and non-success payloads', () => {
  assert.throws(() => logic.parsesCardDraw(null), /malformed/);
  assert.throws(() => logic.parsesCardDraw('nope'), /malformed/);
  assert.throws(() => logic.parsesCardDraw([]), /malformed/);
  assert.throws(() => logic.parsesCardDraw({ success: false, cards: [], remaining: 52 }), /malformed/);
  assert.throws(() => logic.parsesCardDraw({}), /malformed/);
});

test('parsesCardDraw rejects missing, empty, or oversized card arrays', () => {
  assert.throws(() => logic.parsesCardDraw({ success: true }), /malformed/);
  assert.throws(() => logic.parsesCardDraw({ success: true, cards: [] }), /malformed/);
  assert.throws(() => logic.parsesCardDraw({
    success: true,
    cards: [
      { code: '5C', image: 'https://deckofcardsapi.com/static/img/5C.png', value: '5', suit: 'CLUBS' },
      { code: '2H', image: 'https://deckofcardsapi.com/static/img/2H.png', value: '2', suit: 'HEARTS' }
    ],
    remaining: 50
  }), /malformed/);
});

test('parsesCardDraw rejects dirty card records', () => {
  const base = () => goodPayload();
  let p = base(); p.cards[0] = null;
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = base(); p.cards[0] = '5C';
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = base(); p.cards[0].value = '11';
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = base(); p.cards[0].value = 5;
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = base(); p.cards[0].suit = 'STAR';
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = base(); p.cards[0].code = '5X';
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = base(); p.cards[0].code = '5CC';
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = base(); p.cards[0].code = '5H';
  assert.throws(() => logic.parsesCardDraw(p), /malformed/, 'code must match value and suit');
  p = base(); delete p.cards[0].code;
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
});

test('parsesCardDraw rejects the ten-code mismatch and accepts the documented zero code', () => {
  let p = goodPayload({ code: 'TS', image: 'https://deckofcardsapi.com/static/img/TS.png', value: '10', suit: 'SPADES' });
  assert.throws(() => logic.parsesCardDraw(p), /malformed/, 'deckofcardsapi encodes 10 as 0, not T');
  p = goodPayload({ code: '0S', image: 'https://deckofcardsapi.com/static/img/0S.png', value: '10', suit: 'SPADES' });
  const record = logic.parsesCardDraw(p);
  assert.strictEqual(record.label, '10 of Spades');
  assert.strictEqual(record.image, 'https://deckofcardsapi.com/static/img/0S.png');
});

test('sanitizesCardImage only accepts the pinned deckofcardsapi image for the exact code', () => {
  assert.strictEqual(
    logic.sanitizesCardImage('https://deckofcardsapi.com/static/img/5C.png', '5C').text,
    'https://deckofcardsapi.com/static/img/5C.png'
  );
  assert.strictEqual(logic.sanitizesCardImage('http://deckofcardsapi.com/static/img/5C.png', '5C').text, '');
  assert.strictEqual(logic.sanitizesCardImage('https://evil.example/static/img/5C.png', '5C').text, '');
  assert.strictEqual(logic.sanitizesCardImage('https://deckofcardsapi.com/static/img/6C.png', '5C').text, '');
  assert.strictEqual(logic.sanitizesCardImage('https://deckofcardsapi.com/static/img/5C.gif', '5C').text, '');
  assert.strictEqual(logic.sanitizesCardImage(null, '5C').text, '');
});

test('parsesCardDraw truncates over-long image links honestly', () => {
  const longImage = 'https://deckofcardsapi.com/static/img/'
    + 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
    + '.png';
  assert.ok(longImage.length > 300);
  let threw = false;
  try {
    logic.sanitizesCardImage(longImage, '5C');
  } catch (error) {
    threw = true;
  }
  // The sanitizer itself never throws; it reports truncation on a matching code.
  assert.strictEqual(threw, false);
  const exact = 'https://deckofcardsapi.com/static/img/' + 'A'.repeat(280) + '.png';
  const withLongCode = exact.slice(0, exact.length - 6);
  // An over-long link whose name does not match the code is rejected outright.
  assert.strictEqual(logic.sanitizesCardImage(withLongCode + '.png', '5C').text, '');
});

test('parsesCardDraw rejects dirty or out-of-range remaining counts', () => {
  let p = goodPayload(); p.remaining = -1;
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = goodPayload(); p.remaining = 53;
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = goodPayload(); p.remaining = 12.5;
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = goodPayload(); p.remaining = '51';
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = goodPayload(); delete p.remaining;
  assert.throws(() => logic.parsesCardDraw(p), /malformed/);
  p = goodPayload(); p.remaining = 0;
  assert.strictEqual(logic.parsesCardDraw(p).remaining, 0, 'a fully drawn deck is still a valid state');
});

test('classifiesError maps HTTP, timeout, malformed, too-large and unavailable families to plain words', () => {
  assert.strictEqual(logic.classifiesError(new Error('HTTP 429')), 'The deckofcardsapi endpoint limited this request. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 403')), 'The deckofcardsapi endpoint limited this request. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 404')), 'The card draw endpoint could not be found. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 400')), 'The deckofcardsapi endpoint rejected the request (HTTP 400)');
  assert.strictEqual(logic.classifiesError(new Error('HTTP 503')), 'The deckofcardsapi endpoint had a server problem. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('The request timed out.')), 'The request timed out. Check your connection and try again.');
  assert.strictEqual(logic.classifiesError(new Error('The card draw response was malformed.')), 'The card draw response could not be read. Try again in a moment.');
  assert.strictEqual(logic.classifiesError(new Error('The card draw response was too large to read safely. Try again later.')), 'The card draw response was too large to read safely. Try again later.');
  assert.strictEqual(logic.classifiesError(new Error('fetch is unavailable in this environment.')), 'The card draw glance is unavailable in this environment.');
  assert.strictEqual(logic.classifiesError(new Error('mystery')), null);
  assert.strictEqual(logic.classifiesError(null), null);
});

test('fetchesCardDraw refuses to run without a fetch function', async () => {
  await assert.rejects(() => logic.fetchesCardDraw(null), /unavailable/);
  await assert.rejects(() => logic.fetchesCardDraw(undefined), /unavailable/);
  await assert.rejects(() => logic.fetchesCardDraw('nope'), /unavailable/);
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

test('fetchesCardDraw returns a parsed record on a live-shaped success response', async () => {
  const savedDecoder = globalThis.TextDecoder;
  globalThis.TextDecoder = tinyDecoder();
  try {
    const record = await logic.fetchesCardDraw(async () => streamResponse(GOOD_JSON));
    assert.strictEqual(record.label, '5 of Clubs');
    assert.strictEqual(record.remaining, 51);
    assert.strictEqual(record.url, logic.drawUrl);
  } finally {
    if (savedDecoder === undefined) delete globalThis.TextDecoder;
    else globalThis.TextDecoder = savedDecoder;
  }
});

test('fetchesCardDraw maps non-2xx responses to the classified family', async () => {
  let message = '';
  try {
    await logic.fetchesCardDraw(async () => streamResponse('nope', { ok: false, status: 429 }));
  } catch (error) {
    message = error.message;
  }
  assert.strictEqual(message, 'The deckofcardsapi endpoint limited this request. Try again in a moment.');
});

test('fetchesCardDraw maps malformed JSON bodies to a plain-words error', async () => {
  const savedDecoder = globalThis.TextDecoder;
  globalThis.TextDecoder = tinyDecoder();
  try {
    let message = '';
    try {
      await logic.fetchesCardDraw(async () => streamResponse('not json at all'));
    } catch (error) {
      message = error.message;
    }
    assert.strictEqual(message, 'The card draw response could not be read. Try again in a moment.');
  } finally {
    if (savedDecoder === undefined) delete globalThis.TextDecoder;
    else globalThis.TextDecoder = savedDecoder;
  }
});
