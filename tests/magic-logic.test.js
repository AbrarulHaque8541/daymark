'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let magic;
if (typeof require === 'function') {
  magic = require('../magic-logic.js');
}
if (!magic) magic = globalThis.DaymarkMagic;

// A trimmed copy of the LIVE probed envelope shape (api.scryfall.com
// answers with a flat card object; only fields the parser reads are kept).
const REAL_CARD = {
  object: 'card',
  id: 'b82a13bf-da32-4c12-a9dd-271d8ca45c21',
  oracle_id: 'e537bd23-7368-459b-badf-b7b7c112c88a',
  multiverse_ids: [563008],
  name: 'Elder Brain',
  lang: 'en',
  released_at: '2022-06-10',
  uri: 'https://api.scryfall.com/cards/b82a13bf-da32-4c12-a9dd-271d8ca45c21',
  scryfall_uri: 'https://scryfall.com/card/clb/125/elder-brain?utm_source=api',
  layout: 'normal',
  highres_image: true,
  mana_cost: '{2}{U}{U}',
  oracle_text: 'Whenever you draw your third card each turn, target opponent mills four cards.',
  artist: 'Olena Richards',
  set: 'clb',
  set_name: 'Commander Legends: Battle for Baldur\'s Gate',
  set_uri: 'https://api.scryfall.com/sets/clb',
  type_line: 'Creature — Brain Beast',
  image_uris: {
    small: 'https://cards.scryfall.io/small/front/b/8/b82a13bf-da32-4c12-a9dd-271d8ca45c21.jpg?1657702634',
    normal: 'https://cards.scryfall.io/normal/front/b/8/b82a13bf-da32-4c12-a9dd-271d8ca45c21.jpg?1657702634'
  }
};

function cardFor(overrides) {
  return Object.assign(JSON.parse(JSON.stringify(REAL_CARD)), overrides || {});
}

test('the module exports the documented pure surface', () => {
  for (const name of ['buildsCardUrl', 'parsesCard', 'classifiesError', 'fetchesCard']) {
    assert.equal(typeof magic[name], 'function', name + ' must be a function');
  }
});

test('buildsCardUrl takes no arguments and returns the pinned constant', () => {
  assert.equal(magic.buildsCardUrl(), 'https://api.scryfall.com/cards/random');
  assert.equal(magic.buildsCardUrl('anything'), 'https://api.scryfall.com/cards/random');
});

test('parses a clean live-probed card', () => {
  const card = magic.parsesCard(cardFor());
  assert.equal(card.id, 'b82a13bf-da32-4c12-a9dd-271d8ca45c21');
  assert.equal(card.name, 'Elder Brain');
  assert.equal(card.pageUri, 'https://scryfall.com/card/clb/125/elder-brain?utm_source=api');
  assert.equal(card.imageUri, 'https://cards.scryfall.io/normal/front/b/8/b82a13bf-da32-4c12-a9dd-271d8ca45c21.jpg?1657702634');
  assert.equal(card.set, 'clb');
  assert.equal(card.manaCost, '{2}{U}{U}');
  assert.equal(card.releasedAt, '2022-06-10');
  assert.equal(card.artist, 'Olena Richards');
  assert.equal(card.oracleTruncated, false);
  assert.ok(card.oracleDisplay.indexOf('mills four cards') !== -1);
});

test('rejects a payload that is not a card object', () => {
  for (const payload of [null, undefined, 42, 'card', [], { object: 'list' }, {}]) {
    assert.throws(() => magic.parsesCard(payload), /malformed/);
  }
});

test('rejects a dirty or absent id', () => {
  for (const id of [undefined, null, 12345, '', 'short', 'has space', 'x'.repeat(65)]) {
    assert.throws(() => magic.parsesCard(cardFor({ id: id })), /malformed/);
  }
});

test('rejects a dirty or absent name', () => {
  for (const name of [undefined, null, '', 7, 'x'.repeat(201)]) {
    assert.throws(() => magic.parsesCard(cardFor({ name: name })), /malformed/);
  }
});

test('refuses a scryfall_uri that is not pinned to the scryfall.com/card host', () => {
  for (const uri of [
    '//scryfall.com/card/clb/125/elder-brain',
    'http://scryfall.com/card/clb/125/elder-brain',
    'https://evil.example.com/card/clb/125/elder-brain',
    'https://scryfall.com/not-a-card',
    undefined,
    null
  ]) {
    assert.throws(() => magic.parsesCard(cardFor({ scryfall_uri: uri })), /malformed/);
  }
});

test('falls back to the first card face image for two-faced cards', () => {
  const transform = cardFor({
    layout: 'transform',
    oracle_text: null,
    image_uris: undefined,
    card_faces: [
      {
        name: 'Delver of Secrets',
        oracle_text: 'At the beginning of your upkeep, look at the top card of your library.',
        image_uris: {
          normal: 'https://cards.scryfall.io/normal/front/a/b/abff6c81-65a4-48fa-ba8f-580f87ef3ff9.jpg'
        }
      },
      { name: 'Insectile Aberration', oracle_text: 'Flying.' }
    ]
  });
  const card = magic.parsesCard(transform);
  assert.equal(card.imageUri, 'https://cards.scryfall.io/normal/front/a/b/abff6c81-65a4-48fa-ba8f-580f87ef3ff9.jpg');
  assert.ok(card.oracleDisplay.indexOf('Delver of Secrets') === -1);
  assert.ok(card.oracleDisplay.indexOf('look at the top card') !== -1);
  assert.ok(card.oracleDisplay.indexOf(' // Flying.') === -1, 'only the first face text is used');
});

test('a card with no usable image degrades to imageUri null', () => {
  const card = magic.parsesCard(cardFor({ image_uris: undefined, card_faces: undefined }));
  assert.equal(card.imageUri, null);
});

test('image_uris off the pinned CDN host are refused, not rendered', () => {
  const card = magic.parsesCard(cardFor({
    image_uris: { normal: 'https://evil.example.com/steal.jpg' },
    card_faces: undefined
  }));
  assert.equal(card.imageUri, null);
});

test('a face image off the pinned CDN host is refused too', () => {
  const card = magic.parsesCard(cardFor({
    image_uris: undefined,
    card_faces: [{ image_uris: { normal: 'javascript:alert(1)' } }]
  }));
  assert.equal(card.imageUri, null);
});

test('optional fields degrade to null instead of dropping the card', () => {
  const card = magic.parsesCard(cardFor({
    set: 42,
    set_name: '',
    type_line: null,
    mana_cost: 7,
    released_at: 'not-a-date',
    artist: 'x'.repeat(101),
    oracle_text: 99
  }));
  assert.equal(card.name, 'Elder Brain');
  assert.equal(card.set, null);
  assert.equal(card.setName, null);
  assert.equal(card.typeLine, null);
  assert.equal(card.manaCost, null);
  assert.equal(card.releasedAt, null);
  assert.equal(card.artist, null);
  assert.equal(card.oracleText, null);
  assert.equal(card.oracleDisplay, null);
});

test('long oracle text is honestly truncated for display', () => {
  const longText = 'Tap: add one mana of any color. '.repeat(20);
  const card = magic.parsesCard(cardFor({ oracle_text: longText }));
  assert.equal(card.oracleTruncated, true);
  assert.ok(card.oracleDisplay.endsWith('...'));
  assert.ok(card.oracleDisplay.length <= magic.maxShownOracleChars + 3);
});

test('oversized oracle text degrades to null instead of dropping the card', () => {
  const card = magic.parsesCard(cardFor({ oracle_text: 'x'.repeat(1201) }));
  assert.equal(card.name, 'Elder Brain');
  assert.equal(card.oracleText, null);
  assert.equal(card.oracleDisplay, null);
});

test('a valid but different release date parses cleanly', () => {
  const card = magic.parsesCard(cardFor({ released_at: '1993-08-05' }));
  assert.equal(card.releasedAt, '1993-08-05');
});

test('classifiesError maps HTTP and network failures to friendly text', () => {
  assert.ok(magic.classifiesError(new Error('HTTP 503')).indexOf('server problem') !== -1);
  assert.ok(magic.classifiesError(new Error('HTTP 429')).indexOf('limited this request') !== -1);
  assert.ok(magic.classifiesError(new Error('The card request timed out.')).indexOf('timed out') !== -1);
  assert.ok(magic.classifiesError(new Error('The card response was malformed.')).indexOf('could not be read') !== -1);
  assert.ok(magic.classifiesError(new Error('The card data was too large to read safely. Try again later.')).indexOf('too large') !== -1);
  assert.equal(magic.classifiesError(new Error('something else')), null);
});

test('fetchesCard requires a fetch implementation', async () => {
  await assert.rejects(() => magic.fetchesCard(undefined), /fetch is unavailable/);
});
