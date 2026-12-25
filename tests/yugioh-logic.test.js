'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let yugioh;
if (typeof require === 'function') {
  yugioh = require('../yugioh-logic.js');
}
if (!yugioh) yugioh = globalThis.DaymarkYugioh;

function cleanCardFixture(overrides) {
  const card = {
    id: 72714461,
    name: 'Wisdom-Eye Magician',
    type: 'Pendulum Effect Monster',
    humanReadableCardType: 'Pendulum Effect Monster',
    frameType: 'effect_pendulum',
    desc: 'If you have a Magician card in your other Pendulum Zone: you can destroy this card.',
    race: 'Spellcaster',
    atk: 1500,
    def: 2100,
    level: 4,
    card_sets: [
      { set_name: 'Shining Victories', set_code: 'SHVI-EN000', set_rarity: 'Secret Rare' },
      { set_name: '2016 Mega-Tin Mega Pack', set_code: 'MP16-EN000', set_rarity: 'Ultra Rare' }
    ],
    card_images: [
      { id: 72714461, image_url: 'https://images.ygoprodeck.com/img/cards/72714461.jpg' }
    ]
  };
  if (overrides) {
    for (const key of Object.keys(overrides)) {
      if (overrides[key] === undefined) delete card[key];
      else card[key] = overrides[key];
    }
  }
  return card;
}

function envelope(cards) {
  return { data: cards };
}

function checkIncludes(haystack, needle, label) {
  if (haystack.indexOf(needle) === -1) {
    throw new Error(label + ' expected to contain: ' + needle);
  }
}

test('parsesCard accepts a fully clean card', () => {
  const parsed = yugioh.parsesCard(cleanCardFixture());
  assert.equal(parsed.id, 72714461);
  assert.equal(parsed.name, 'Wisdom-Eye Magician');
  assert.equal(parsed.type, 'Pendulum Effect Monster');
  assert.ok(parsed.desc.length > 0);
  assert.equal(parsed.race, 'Spellcaster');
  assert.equal(parsed.frameType, 'effect_pendulum');
  assert.equal(parsed.atk, 1500);
  assert.equal(parsed.def, 2100);
  assert.equal(parsed.level, 4);
  assert.equal(parsed.imageUrl, 'https://images.ygoprodeck.com/img/cards/72714461.jpg');
  assert.equal(parsed.sets.length, 2);
  assert.equal(parsed.sets[0], 'Shining Victories - Secret Rare');
  assert.equal(parsed.sets[1], '2016 Mega-Tin Mega Pack - Ultra Rare');
});

test('parsesCard refuses a dirty required core', () => {
  assert.equal(yugioh.parsesCard(cleanCardFixture({ id: '72714461' })), null, 'string id refused');
  assert.equal(yugioh.parsesCard(cleanCardFixture({ id: 0 })), null, 'zero id refused');
  assert.equal(yugioh.parsesCard(cleanCardFixture({ id: 1.5 })), null, 'fractional id refused');
  assert.equal(yugioh.parsesCard(cleanCardFixture({ name: ' Leading space' })), null, 'leading space refused');
  assert.equal(yugioh.parsesCard(cleanCardFixture({ name: '' })), null, 'empty name refused');
  assert.equal(yugioh.parsesCard(cleanCardFixture({ type: 'bad\ttype' })), null, 'control char refused');
  assert.equal(yugioh.parsesCard(cleanCardFixture({ desc: 'x'.repeat(2001) })), null, 'oversized desc refused');
  assert.equal(yugioh.parsesCard(null), null, 'null entry refused');
  assert.equal(yugioh.parsesCard([]), null, 'array entry refused');
});

test('parsesCard degrades dirty optional fields to null', () => {
  const parsed = yugioh.parsesCard(cleanCardFixture({
    race: 42,
    frameType: 42,
    atk: '?',
    def: -5,
    level: 14
  }));
  assert.equal(parsed.race, null);
  assert.equal(parsed.frameType, null);
  assert.equal(parsed.atk, null, 'the real API serves the string ? for spell stats');
  assert.equal(parsed.def, null);
  assert.equal(parsed.level, null);
  assert.equal(parsed.name, 'Wisdom-Eye Magician', 'the required core still parses');
});

test('parsesCard degrades a dirty image and a dirty set list honestly', () => {
  const parsed = yugioh.parsesCard(cleanCardFixture({
    card_images: [{ id: 72714461, image_url: 'https://evil.example.com/img/cards/72714461.jpg' }],
    card_sets: [{ set_name: '' }, { set_name: 'Keep Me', set_rarity: 'Rare' }]
  }));
  assert.equal(parsed.imageUrl, null);
  assert.equal(parsed.sets.length, 1);
  assert.equal(parsed.sets[0], 'Keep Me - Rare');
});

test('parsesImage pins the image to the provider host with no doubled slash', () => {
  assert.equal(yugioh.parsesImage('https://images.ygoprodeck.com/img/cards/72714461.jpg'),
    'https://images.ygoprodeck.com/img/cards/72714461.jpg');
  assert.equal(yugioh.parsesImage('https://images.ygoprodeck.com/img/cards/72714461.png'),
    'https://images.ygoprodeck.com/img/cards/72714461.png');
  assert.equal(yugioh.parsesImage('https://images.ygoprodeck.com//img/cards/72714461.jpg'), null, 'doubled slash refused');
  assert.equal(yugioh.parsesImage('https://images.ygoprodeck.com/img/cards/72714461.gif'), null, 'gif refused');
  assert.equal(yugioh.parsesImage('https://cdn.example.com/img/cards/72714461.jpg'), null, 'foreign host refused');
  assert.equal(yugioh.parsesImage('http://images.ygoprodeck.com/img/cards/72714461.jpg'), null, 'plain http refused');
  assert.equal(yugioh.parsesImage(null), null);
  assert.equal(yugioh.parsesImage(72714461), null);
});

test('parsesCards validates the envelope and counts dropped entries', () => {
  const parsed = yugioh.parsesCards(envelope([
    cleanCardFixture(),
    { id: 'bad' },
    { id: 5, name: 'Broken Card' }
  ]));
  assert.equal(parsed.cards.length, 1);
  assert.equal(parsed.dropped, 2);
  assert.throws(() => yugioh.parsesCards([]), /malformed/);
  assert.throws(() => yugioh.parsesCards(envelope([])), /malformed/);
  assert.throws(() => yugioh.parsesCards(envelope({})), /malformed/);
  assert.throws(() => yugioh.parsesCards(null), /malformed/);
  assert.throws(() => yugioh.parsesCards(envelope([{ id: 'only-dirty' }])), /no readable cards/);
});

test('picksCard is deterministic under an injectable rng', () => {
  const cards = [
    cleanCardFixture({ id: 1 }),
    cleanCardFixture({ id: 2 }),
    cleanCardFixture({ id: 3 })
  ].map((card) => yugioh.parsesCard(card));
  assert.equal(yugioh.picksCard(cards, () => 0).id, 1);
  assert.equal(yugioh.picksCard(cards, () => 0.999).id, 3);
  assert.equal(yugioh.picksCard(cards, () => 0.5).id, 2);
  assert.equal(yugioh.picksCard(cards, () => 2).id, 1, 'out-of-range draws clamp to the first entry');
  assert.throws(() => yugioh.picksCard([], () => 0), /malformed/);
});

test('classifiesError maps failures to friendly typed messages', () => {
  checkIncludes(yugioh.classifiesError(new Error('HTTP 429')), 'limited this request', '429');
  checkIncludes(yugioh.classifiesError(new Error('HTTP 403')), 'limited this request', '403');
  checkIncludes(yugioh.classifiesError(new Error('HTTP 404')), 'rejected the request', '404');
  checkIncludes(yugioh.classifiesError(new Error('HTTP 500')), 'server problem', '500');
  checkIncludes(yugioh.classifiesError(new Error('The request timed out.')), 'timed out', 'timeout');
  checkIncludes(yugioh.classifiesError(new Error('too large to read')), 'too large to read safely', 'too large');
  checkIncludes(yugioh.classifiesError(new Error('The Yu-Gi-Oh! response was malformed.')), 'could not be read', 'malformed');
  assert.equal(yugioh.classifiesError(new Error('something else')), null);
  assert.equal(yugioh.classifiesError(null), null);
});

function streamBody(body) {
  const bytes = new TextEncoder().encode(body);
  let sent = false;
  return {
    cancel() {},
    getReader() {
      return {
        read: async () => {
          if (sent) return { done: true };
          sent = true;
          return { done: false, value: bytes };
        },
        cancel: async () => {}
      };
    }
  };
}

function textResponse(body) {
  return {
    ok: true,
    status: 200,
    body: streamBody(body),
    text: async () => body
  };
}

test('fetchesCard reads a clean live-shaped envelope through the bounded reader', async () => {
  let used = null;
  const fetchImpl = async (url, init) => {
    used = { url: url, init: init };
    return textResponse(JSON.stringify(envelope([cleanCardFixture()])));
  };
  const card = await yugioh.fetchesCard(fetchImpl);
  assert.equal(card.id, 72714461);
  assert.equal(card.dropped, 0);
  assert.equal(card.total, 1);
  assert.equal(used.url, 'https://db.ygoprodeck.com/api/v7/randomcard.php');
  assert.equal(used.init.cache, 'no-store');
  assert.equal(used.init.credentials, 'omit');
  assert.equal(used.init.referrerPolicy, 'no-referrer');
  assert.equal(used.init.redirect, 'error');
  assert.equal(used.init.headers['Accept'], 'application/json');
});

test('fetchesCard reports an honest dropped count for a mixed envelope', async () => {
  const mixed = [cleanCardFixture({ id: 'bad' }), cleanCardFixture({ id: 99, name: 'Mystic Mine' })];
  const card = await yugioh.fetchesCard(async () => textResponse(JSON.stringify(envelope(mixed))));
  assert.equal(card.name, 'Mystic Mine');
  assert.equal(card.dropped, 1);
  assert.equal(card.total, 1);
});

test('fetchesCard clears the timeout timer after success', async () => {
  let cleared = false;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const originalAbortController = globalThis.AbortController;
  globalThis.setTimeout = () => 42;
  globalThis.clearTimeout = () => { cleared = true; };
  globalThis.AbortController = function () { this.signal = {}; this.abort = () => {}; };
  try {
    const fetchImpl = async () => textResponse(JSON.stringify(envelope([cleanCardFixture()])));
    const card = await yugioh.fetchesCard(fetchImpl);
    assert.equal(card.id, 72714461);
    assert.equal(cleared, true, 'the abort timer was cleared');
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
    if (originalAbortController === undefined) delete globalThis.AbortController;
    else globalThis.AbortController = originalAbortController;
  }
});

test('fetchesCard refuses to run without a fetch implementation', async () => {
  let caught = null;
  try {
    await yugioh.fetchesCard(null);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'missing fetch is refused');
  checkIncludes(String(caught.message), 'unavailable in this environment', 'missing fetch');
  checkIncludes(String(yugioh.classifiesError(caught)), 'unavailable', 'classified');
});

test('fetchesCard wraps dirty payloads in a friendly typed error', async () => {
  const fetchImpl = async () => textResponse(JSON.stringify(envelope([{ id: 'dirty' }])));
  let caught = null;
  try {
    await yugioh.fetchesCard(fetchImpl);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the dirty envelope is refused');
  checkIncludes(String(caught.message), 'could not be read', 'dirty envelope');
  assert.equal(String(caught.originalMessage), 'The Yu-Gi-Oh! response had no readable cards.');
});

test('fetchesCard reports HTTP failures with the original message preserved', async () => {
  const fetchImpl = async () => ({ ok: false, status: 403, body: streamBody('') });
  let caught = null;
  try {
    await yugioh.fetchesCard(fetchImpl);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, 'the HTTP failure surfaces');
  checkIncludes(String(caught.message), 'limited this request', '403 message');
  assert.equal(String(caught.originalMessage), 'HTTP 403');
});
