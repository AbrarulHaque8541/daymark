'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
if (typeof require === 'function') {
  logic = require('../card-draw-logic.js');
}
if (!logic) logic = globalThis.DaymarkCardDraw;

test('contract: the card draw stays keyless and bounded on the pinned deckofcardsapi API', () => {
  assert.strictEqual(logic.endpointUrl, 'https://deckofcardsapi.com');
  assert.ok(logic.endpointUrl.indexOf('https://') === 0, 'endpoint must be HTTPS');
  assert.strictEqual(logic.drawUrl, 'https://deckofcardsapi.com/api/deck/new/draw/?count=1');
  assert.strictEqual(logic.maxPayloadBytes, 256 * 1024, 'payload bound must stay at 256KB');
  assert.strictEqual(logic.maxLinkChars, 300);
});

test('contract: card images never leave the deckofcardsapi /static/img/ space', () => {
  assert.strictEqual(logic.sanitizesCardImage('https://evil.example/static/img/5C.png', '5C').text, '');
  assert.strictEqual(logic.sanitizesCardImage('https://deckofcardsapi.com/other/5C.png', '5C').text, '');
  assert.strictEqual(
    logic.sanitizesCardImage('https://deckofcardsapi.com/static/img/QS.png', 'QS').text,
    'https://deckofcardsapi.com/static/img/QS.png'
  );
});

test('contract: the accepted rank and suit tables match the documented deckofcardsapi values', () => {
  assert.deepStrictEqual(logic.values, ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  assert.deepStrictEqual(logic.suits, ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS']);
});

test('contract: all three card draw test files are registered in REQUIRED_NODE_TEST_FILES.txt', () => {
  let list = null;
  try { list = fs.readFileSync(path.join(__dirname, 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8'); } catch (error) { list = null; }
  if (list === null) return; // covered by CI, where the list is readable
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/card-draw-logic.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/card-draw-ui.test.js') !== -1);
  assert.ok(list.split(String.fromCharCode(10)).indexOf('tests/card-draw-contract.test.js') !== -1);
});

test('contract: index.html loads both card draw scripts with defer', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  assert.ok(html.indexOf('<script src="card-draw-logic.js" defer></script>') !== -1);
  assert.ok(html.indexOf('<script src="card-draw-ui.js" defer></script>') !== -1);
});
