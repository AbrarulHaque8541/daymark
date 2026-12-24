'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let cocktail;
if (typeof require === 'function') {
  cocktail = require('../cocktail-logic.js');
}
if (!cocktail) cocktail = globalThis.DaymarkCocktail;

function cleanEnvelope(overrides) {
  const drink = Object.assign({
    idDrink: '13214',
    strDrink: 'Pisco Sour',
    strCategory: 'Cocktail',
    strIBA: 'New Era Drinks',
    strAlcoholic: 'Alcoholic',
    strGlass: 'Cocktail glass',
    strInstructions: 'Shake with ice, strain, garnish with bitters.',
    strDrinkThumb: 'https://www.thecocktaildb.com/images/media/drink/pisco.jpg',
    strIngredient1: 'Pisco',
    strMeasure1: '4.5 cl ',
    strIngredient2: 'Lime juice',
    strMeasure2: '2 cl',
    strIngredient3: null,
    strMeasure3: null
  }, overrides || {});
  return { drinks: [drink] };
}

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

test('the module parses a clean single-drink envelope', () => {
  const parsed = cocktail.parsesCocktail(cleanEnvelope());
  assert.equal(parsed.id, 13214);
  assert.equal(parsed.name, 'Pisco Sour');
  assert.equal(parsed.category, 'Cocktail');
  assert.equal(parsed.alcoholClass, 'Alcoholic');
  assert.equal(parsed.glass, 'Cocktail glass');
  assert.equal(parsed.ibaBadge, 'New Era Drinks');
  assert.equal(parsed.instructions, 'Shake with ice, strain, garnish with bitters.');
  assert.equal(parsed.thumbUrl, 'https://www.thecocktaildb.com/images/media/drink/pisco.jpg');
  assert.equal(parsed.ingredients.length, 2);
  assert.equal(parsed.ingredients[0].name, 'Pisco');
  assert.equal(parsed.ingredients[0].measure, '4.5 cl');
  assert.equal(parsed.ingredients[1].measure, '2 cl');
});

test('a non-object envelope is refused', () => {
  assert.throws(() => cocktail.parsesCocktail(null), /malformed/);
  assert.throws(() => cocktail.parsesCocktail([]), /malformed/);
  assert.throws(() => cocktail.parsesCocktail('x'), /malformed/);
});

test('a drinks array that is not exactly one entry is refused', () => {
  assert.throws(() => cocktail.parsesCocktail({ drinks: [] }), /malformed/);
  assert.throws(() => cocktail.parsesCocktail({ drinks: [cleanEnvelope().drinks[0], cleanEnvelope().drinks[0]] }), /malformed/);
});

test('a dirty required core drops the whole drink', () => {
  assert.throws(() => cocktail.parsesCocktail(cleanEnvelope({ idDrink: 'abc' })), /malformed/);
  assert.throws(() => cocktail.parsesCocktail(cleanEnvelope({ idDrink: '' })), /malformed/);
  assert.throws(() => cocktail.parsesCocktail(cleanEnvelope({ idDrink: '99999999999' })), /malformed/);
  assert.throws(() => cocktail.parsesCocktail(cleanEnvelope({ idDrink: 13214 })), /malformed/);
  assert.throws(() => cocktail.parsesCocktail(cleanEnvelope({ strDrink: '' })), /malformed/);
  assert.throws(() => cocktail.parsesCocktail(cleanEnvelope({ strDrink: 'a'.repeat(81) })), /malformed/);
  assert.throws(() => cocktail.parsesCocktail(cleanEnvelope({ strDrink: 'bad\nname' })), /malformed/);
});

test('dirty optional fields degrade to null', () => {
  const parsed = cocktail.parsesCocktail(cleanEnvelope({
    strCategory: 'a'.repeat(81),
    strGlass: 'glass\nbroken',
    strIBA: null,
    strInstructions: 'a'.repeat(2001),
    strDrinkThumb: 'https://cdn.example.net/evil.jpg',
    strAlcoholic: 'Alcoholic\n'
  }));
  assert.equal(parsed.category, null);
  assert.equal(parsed.glass, null);
  assert.equal(parsed.ibaBadge, null);
  assert.equal(parsed.instructions, null);
  assert.equal(parsed.thumbUrl, null);
  assert.equal(parsed.alcoholClass, null);
  assert.equal(parsed.name, 'Pisco Sour');
});

test('missing optional fields degrade to null without throwing', () => {
  const drink = cleanEnvelope().drinks[0];
  delete drink.strCategory;
  delete drink.strDrinkThumb;
  const parsed = cocktail.parsesCocktail({ drinks: [drink] });
  assert.equal(parsed.category, null);
  assert.equal(parsed.thumbUrl, null);
});

test('thumbnails are pinned to the same-host media prefix with a safe extension', () => {
  const ok = cocktail.parsesCocktail(cleanEnvelope({ strDrinkThumb: 'https://www.thecocktaildb.com/images/media/drink/abc123.png' }));
  assert.equal(ok.thumbUrl, 'https://www.thecocktaildb.com/images/media/drink/abc123.png');
  const gif = cocktail.parsesCocktail(cleanEnvelope({ strDrinkThumb: 'https://www.thecocktaildb.com/images/media/drink/abc.gif' }));
  assert.equal(gif.thumbUrl, 'https://www.thecocktaildb.com/images/media/drink/abc.gif');
  const bad = [
    'https://evil.example.com/images/media/drink/x.jpg',
    'http://www.thecocktaildb.com/images/media/drink/x.jpg',
    'https://www.thecocktaildb.com/images/media/drink/x.jpeg',
    'https://www.thecocktaildb.com/images/media/drink//x.jpg',
    'https://www.thecocktaildb.com/images/media/drink/x.jpg?query=1',
    'https://www.thecocktaildb.com/images/media/drink/x.svg'
  ];
  for (const url of bad) {
    const parsed = cocktail.parsesCocktail(cleanEnvelope({ strDrinkThumb: url }));
    assert.equal(parsed.thumbUrl, null, url);
  }
});

test('ingredient pairs stop at the first empty slot and degrade dirty measures', () => {
  const parsed = cocktail.parsesCocktail(cleanEnvelope({ strMeasure1: 'a'.repeat(31) }));
  assert.equal(parsed.ingredients.length, 2);
  assert.equal(parsed.ingredients[0].measure, null);
  assert.equal(parsed.ingredients[0].name, 'Pisco');
  const empty = cocktail.parsesCocktail(cleanEnvelope({ strIngredient1: null }));
  assert.equal(empty.ingredients.length, 0);
  const dirtyName = cocktail.parsesCocktail(cleanEnvelope({ strIngredient1: 'a'.repeat(61), strIngredient2: 'Rum' }));
  assert.equal(dirtyName.ingredients.length, 0);
});

test('the fetch path requires a fetch implementation', async () => {
  await assert.rejects(() => cocktail.fetchesRandomCocktail(undefined), /unavailable/);
});

test('the fetch path parses a clean envelope over a bounded response', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return textResponse(JSON.stringify(cleanEnvelope()));
  };
  const parsed = await cocktail.fetchesRandomCocktail(fetchImpl);
  assert.equal(parsed.name, 'Pisco Sour');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, cocktail.endpoint);
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].init.redirect, 'error');
});

test('HTTP failures are classified with friendly typed errors', async () => {
  let err = null;
  try {
    await cocktail.fetchesRandomCocktail(async () => ({ ok: false, status: 503, body: streamBody('') }));
  } catch (caught) {
    err = caught;
  }
  assert.ok(err, 'the 503 call must reject');
  assert.match(err.message, /server problem/);
  assert.equal(err.originalMessage, 'HTTP 503');
  await assert.rejects(
    () => cocktail.fetchesRandomCocktail(async () => ({ ok: false, status: 429, body: streamBody('') })),
    /limited this request/
  );
});

test('a malformed body is classified, not thrown raw', async () => {
  const err = await assert.rejects(
    () => cocktail.fetchesRandomCocktail(async () => textResponse('not json')),
    /could not be read/
  );
  const empty = await assert.rejects(
    () => cocktail.fetchesRandomCocktail(async () => textResponse(JSON.stringify({ drinks: [] }))),
    /could not be read/
  );
  });

test('the timeout timer is always cleared', async () => {
  let cleared = 0;
  const root = globalThis;
  const originalClear = root.clearTimeout;
  const originalAbort = root.AbortController;
  root.clearTimeout = () => { cleared += 1; };
  root.AbortController = function () {
    return { signal: {}, abort() {} };
  };
  if (typeof root.setTimeout !== 'function') root.setTimeout = () => 0;
  try {
    await cocktail.fetchesRandomCocktail(async () => textResponse(JSON.stringify(cleanEnvelope())));
  } finally {
    root.clearTimeout = originalClear;
    root.AbortController = originalAbort;
  }
  assert.ok(cleared >= 1, 'clearTimeout must run even on success');
});
