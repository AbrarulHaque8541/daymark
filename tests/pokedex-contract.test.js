'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../pokedex-logic.js');
}
if (!logic) logic = globalThis.DaymarkPokedex;

// Contract pins: the Pokedex glance card must stay keyless, bounded and honest.

test('the pinned endpoint stays keyless and HTTPS-only', () => {
  assert.ok(logic.endpointBase.indexOf('https://pokeapi.co/api/v2/pokemon-species/') === 0);
  assert.strictEqual(logic.buildsPokedexUrl(25), 'https://pokeapi.co/api/v2/pokemon-species/25/');
});

test('the bounded read cap stays at 256KB', () => {
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024);
});

test('the National Dex pin stays at 1025', () => {
  assert.strictEqual(logic.maxDexId, 1025);
  assert.strictEqual(logic.normalizesDexId(1025), 1025);
  assert.strictEqual(logic.normalizesDexId(1026), null);
});

test('honest truncation caps stay disclosed', () => {
  assert.strictEqual(logic.maxNameChars, 60);
  assert.strictEqual(logic.maxGenusChars, 120);
  assert.strictEqual(logic.maxFlavorChars, 400);
});
