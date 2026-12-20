'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let logic;
if (typeof require === 'function') {
  logic = require('../fruit-logic.js');
}
if (!logic) logic = globalThis.DaymarkFruit;

const HAPPY_PAYLOAD = {
  name: 'Banana',
  id: 2,
  family: 'Musaceae',
  order: 'Zingiberales',
  genus: 'Musa',
  nutritions: {
    calories: 96,
    fat: 0.2,
    sugar: 17.2,
    carbohydrates: 22.0,
    protein: 1.0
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

test('the fruit module pins the keyless HTTPS fruityvice endpoint', () => {
  assert.equal(logic.endpoint, 'https://www.fruityvice.com');
  assert.equal(logic.fruitPathPrefix, '/api/fruit/');
  assert.equal(logic.fruitPagePrefix, 'https://www.fruityvice.com/api/fruit/');
  assert.ok(Array.isArray(logic.fruits) && logic.fruits.length >= 20, 'a pinned fruit whitelist must exist');
});

test('the fruit module exports the documented pure surface', () => {
  for (const name of ['buildsFruitUrl', 'drawsFruitName', 'parsesFruit', 'classifiesError', 'fetchesFruit']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
  assert.equal(logic.maxDrawAttempts, 4);
  assert.equal(logic.maxNutrition, 2000);
});

test('the pinned whitelist only holds clean lowercase fruit names', () => {
  for (const name of logic.fruits) {
    assert.equal(typeof name, 'string', 'whitelist entries must be strings');
    assert.ok(/^[a-z]+$/.test(name), name + ' must be a single lowercase word');
    assert.ok(name.length >= 2 && name.length <= 20, name + ' must be bounded');
  }
  const seen = Object.create(null);
  for (const name of logic.fruits) {
    assert.ok(!seen[name], name + ' must not repeat in the whitelist');
    seen[name] = true;
  }
});

test('buildsFruitUrl only accepts whitelist names', () => {
  assert.equal(logic.buildsFruitUrl('banana'), 'https://www.fruityvice.com/api/fruit/banana');
  assert.equal(logic.buildsFruitUrl('apple'), 'https://www.fruityvice.com/api/fruit/apple');
  assert.throws(() => logic.buildsFruitUrl('coconut'), /pinned whitelist/, 'coconut is not in the pinned list');
  assert.throws(() => logic.buildsFruitUrl('Banana'), /pinned whitelist/, 'mixed case is refused');
  assert.throws(() => logic.buildsFruitUrl('ban ana'), /pinned whitelist/);
  assert.throws(() => logic.buildsFruitUrl('banana;drop'), /pinned whitelist/);
  assert.throws(() => logic.buildsFruitUrl(''), /pinned whitelist/);
  assert.throws(() => logic.buildsFruitUrl(42), /pinned whitelist/);
  assert.throws(() => logic.buildsFruitUrl(null), /pinned whitelist/);
});

test('drawsFruitName only returns whitelist names for extreme rolls', () => {
  assert.equal(logic.drawsFruitName(() => 0), logic.fruits[0]);
  assert.equal(logic.drawsFruitName(() => 0.999999), logic.fruits[logic.fruits.length - 1]);
  assert.equal(logic.drawsFruitName(() => 1), logic.fruits[logic.fruits.length - 1]);
  for (let i = 0; i < 50; i += 1) {
    const name = logic.drawsFruitName(Math.random);
    assert.ok(logic.fruits.indexOf(name) !== -1, 'draw ' + name + ' must be whitelisted');
  }
});

test('parsesFruit accepts the live envelope shape and keeps clean optional fields', () => {
  const parsed = logic.parsesFruit(HAPPY_PAYLOAD, 'banana');
  assert.equal(parsed.requestedName, 'banana');
  assert.equal(parsed.id, 2);
  assert.equal(parsed.name, 'Banana');
  assert.equal(parsed.family, 'Musaceae');
  assert.equal(parsed.order, 'Zingiberales');
  assert.equal(parsed.genus, 'Musa');
  assert.deepEqual(parsed.nutritions, {
    calories: 96, fat: 0.2, sugar: 17.2, carbohydrates: 22.0, protein: 1.0
  });
  assert.equal(parsed.sourceUrl, 'https://www.fruityvice.com/api/fruit/banana');
});

test('parsesFruit requires the name to echo the requested whitelist entry', () => {
  assert.throws(() => logic.parsesFruit(HAPPY_PAYLOAD, 'apple'), /malformed/, 'a different fruit is refused');
  assert.throws(() => logic.parsesFruit(HAPPY_PAYLOAD, 'BANANA'), /pinned whitelist/, 'uppercase requests are refused');
  const lying = Object.assign({}, HAPPY_PAYLOAD, { name: 'Plantain' });
  assert.throws(() => logic.parsesFruit(lying, 'banana'), /malformed/, 'a mismatched name is refused');
  assert.throws(() => logic.parsesFruit('not an object', 'banana'), /malformed/);
  assert.throws(() => logic.parsesFruit(null, 'banana'), /malformed/);
  const hugeId = Object.assign({}, HAPPY_PAYLOAD, { id: 4000 });
  assert.throws(() => logic.parsesFruit(hugeId, 'banana'), /malformed/, 'an out-of-range id is refused');
  const floatId = Object.assign({}, HAPPY_PAYLOAD, { id: 2.5 });
  assert.throws(() => logic.parsesFruit(floatId, 'banana'), /malformed/);
});

test('parsesFruit requires a clean bounded name', () => {
  const noName = Object.assign({}, HAPPY_PAYLOAD, { name: '' });
  assert.throws(() => logic.parsesFruit(noName, 'banana'), /malformed/);
  const longName = Object.assign({}, HAPPY_PAYLOAD, { name: new Array(62).join('x') });
  assert.throws(() => logic.parsesFruit(longName, 'banana'), /malformed/);
  const numberName = Object.assign({}, HAPPY_PAYLOAD, { name: 42 });
  assert.throws(() => logic.parsesFruit(numberName, 'banana'), /malformed/);
});

test('parsesFruit degrades dirty optional fields to null instead of dropping the draw', () => {
  const dirty = {
    name: 'Banana',
    id: 2,
    family: 42,
    order: '',
    genus: new Array(82).join('x'),
    nutritions: {
      calories: '96',
      fat: -1,
      sugar: 99999,
      carbohydrates: null,
      protein: 1.0
    }
  };
  const parsed = logic.parsesFruit(dirty, 'banana');
  assert.equal(parsed.name, 'Banana', 'the core still parses');
  assert.equal(parsed.family, null);
  assert.equal(parsed.order, null);
  assert.equal(parsed.genus, null);
  assert.equal(parsed.nutritions.calories, null, 'a string number degrades to null');
  assert.equal(parsed.nutritions.fat, null, 'a negative number degrades to null');
  assert.equal(parsed.nutritions.sugar, null, 'an over-range number degrades to null');
  assert.equal(parsed.nutritions.carbohydrates, null, 'a null number degrades to null');
  assert.equal(parsed.nutritions.protein, 1.0, 'the clean protein survives');
});

test('parsesFruit tolerates a missing nutritions envelope honestly', () => {
  const sparse = { name: 'Banana', id: 2 };
  const parsed = logic.parsesFruit(sparse, 'banana');
  assert.equal(parsed.name, 'Banana');
  assert.equal(parsed.nutritions, null);
  const arrayNutritions = Object.assign({}, HAPPY_PAYLOAD, { nutritions: [1, 2] });
  const parsed2 = logic.parsesFruit(arrayNutritions, 'banana');
  assert.equal(parsed2.nutritions, null, 'an array nutritions envelope degrades to null');
});

test('fetchesFruit hits exactly the pinned keyless endpoint', async () => {
  const seenUrls = [];
  const fetch = stubFetch(JSON.stringify(HAPPY_PAYLOAD), seenUrls);
  const parsed = await logic.fetchesFruit(fetch, () => 1 / logic.fruits.length);
  assert.equal(seenUrls.length, 1);
  assert.equal(seenUrls[0], 'https://www.fruityvice.com/api/fruit/' + parsed.requestedName);
  assert.equal(parsed.requestedName, 'banana');
  assert.equal(parsed.name, 'Banana');
});

test('fetchesFruit redraws honestly on missing names (HTTP 404)', async () => {
  const seenUrls = [];
  let calls = 0;
  const fetch = function (url) {
    calls += 1;
    seenUrls.push(url);
    if (calls === 1) return Promise.resolve(makeTextResponse('', false));
    return Promise.resolve(makeTextResponse(JSON.stringify(HAPPY_PAYLOAD)));
  };
  const parsed = await logic.fetchesFruit(fetch, () => 1 / logic.fruits.length);
  assert.equal(calls, 2, 'the 404 triggers exactly one redraw');
  assert.equal(seenUrls[0], seenUrls[1], 'the redraw uses the same pinned url shape');
  assert.equal(parsed.name, 'Banana');
});

test('fetchesFruit reports an honest error when every draw misses', async () => {
  let calls = 0;
  const fetch = function () {
    calls += 1;
    return Promise.resolve(makeTextResponse('', false));
  };
  await assert.rejects(
    () => logic.fetchesFruit(fetch, () => 1 / logic.fruits.length),
    /could not find an available fruit after 4 draws/
  );
  assert.equal(calls, 4, 'exactly maxDrawAttempts draws are made');
});

test('fetchesFruit refuses to reach the network without fetch', async () => {
  await assert.rejects(() => logic.fetchesFruit(undefined), /fetch is unavailable/);
  await assert.rejects(() => logic.fetchesFruit('not a function'), /fetch is unavailable/);
});

test('fetchesFruit surfaces server problems with a friendly message', async () => {
  const fetch = function () {
    return Promise.resolve({ ok: false, status: 503, body: null });
  };
  await assert.rejects(() => logic.fetchesFruit(fetch, () => 1 / logic.fruits.length), /server problem/);
});

test('classifiesError maps the known failure classes and passes others through', () => {
  assert.match(logic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(logic.classifiesError(new Error('The request timed out.')), /timed out/);
  assert.match(logic.classifiesError(new Error('The fruit response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('payload too large to read safely')), /too large to read safely/);
  assert.equal(logic.classifiesError(new Error('something else')), null);
  assert.equal(logic.classifiesError(null), null);
});
