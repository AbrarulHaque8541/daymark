'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../meal-logic.js');
}
if (!logic) logic = globalThis.DaymarkMeal;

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

function samplePayload() {
  return {
    meals: [{
      idMeal: '52807',
      strMeal: 'Baingan Bharta',
      strCategory: 'Vegetarian',
      strArea: 'India',
      strInstructions: 'Rinse the baingan in water.\r\nPat dry with a kitchen napkin.\r\nRoast on an open flame.',
      strMealThumb: 'https://www.themealdb.com/images/media/meals/urtpqw1487341259.jpg',
      strYoutube: 'https://www.youtube.com/watch?v=-84Zz2EP4h4'
    }]
  };
}

test('buildsMealUrl pins the keyless TheMealDB endpoint', () => {
  assert.strictEqual(logic.buildsMealUrl(), 'https://www.themealdb.com/api/json/v1/1/random.php');
});

test('parsesMeal reads the TheMealDB envelope into an honest record', () => {
  const record = logic.parsesMeal(samplePayload());
  assert.strictEqual(record.name, 'Baingan Bharta');
  assert.strictEqual(record.nameTruncated, false);
  assert.strictEqual(record.category, 'Vegetarian');
  assert.strictEqual(record.area, 'India');
  assert.ok(record.excerpt.includes('Roast on an open flame.'));
  assert.strictEqual(record.excerptTruncated, false);
  assert.strictEqual(record.imageUrl, 'https://www.themealdb.com/images/media/meals/urtpqw1487341259.jpg');
});

test('parsesMeal normalizes CRLF recipe instructions', () => {
  const payload = samplePayload();
  payload.meals[0].strInstructions = 'Step one.\r\nStep two.\rStep three.';
  const record = logic.parsesMeal(payload);
  assert.ok(record.excerpt.includes('Step one.\nStep two.\nStep three.'));
});

test('parsesMeal tolerates missing optional fields', () => {
  const payload = { meals: [{ strMeal: 'Simple Toast' }] };
  const record = logic.parsesMeal(payload);
  assert.strictEqual(record.name, 'Simple Toast');
  assert.strictEqual(record.category, '');
  assert.strictEqual(record.area, '');
  assert.strictEqual(record.excerpt, '');
  assert.strictEqual(record.excerptTruncated, false);
  assert.strictEqual(record.imageUrl, '');
});

test('parsesMeal rejects null optional fields without losing the meal', () => {
  const payload = samplePayload();
  payload.meals[0].strCategory = null;
  payload.meals[0].strArea = null;
  const record = logic.parsesMeal(payload);
  assert.strictEqual(record.category, '');
  assert.strictEqual(record.area, '');
  assert.strictEqual(record.name, 'Baingan Bharta');
});

test('parsesMeal throws on malformed payloads', () => {
  assert.throws(() => logic.parsesMeal(null), /malformed/);
  assert.throws(() => logic.parsesMeal('nope'), /malformed/);
  assert.throws(() => logic.parsesMeal([1, 2]), /malformed/);
  assert.throws(() => logic.parsesMeal({}), /no meal/);
  assert.throws(() => logic.parsesMeal({ meals: [] }), /no meal/);
  assert.throws(() => logic.parsesMeal({ meals: ['not an object'] }), /malformed/);
  assert.throws(() => logic.parsesMeal({ meals: [{}] }), /malformed/);
  assert.throws(() => logic.parsesMeal({ meals: [{ strMeal: '' }] }), /malformed/);
  assert.throws(() => logic.parsesMeal({ meals: [{ strMeal: '   ' }] }), /malformed/);
  assert.throws(() => logic.parsesMeal({ meals: [{ strMeal: 42 }] }), /malformed/);
  assert.throws(() => logic.parsesMeal({ meals: [{ strMeal: 'bad' + String.fromCharCode(7) + 'name' }] }), /malformed/);
});

test('parsesMeal caps oversized fields honestly', () => {
  const payload = samplePayload();
  payload.meals[0].strMeal = 'N'.repeat(500);
  payload.meals[0].strInstructions = 'R'.repeat(900);
  const record = logic.parsesMeal(payload);
  assert.strictEqual(record.nameTruncated, true);
  assert.ok(record.name.endsWith('...'));
  assert.ok(record.name.length <= 123);
  assert.strictEqual(record.excerptTruncated, true);
  assert.ok(record.excerpt.endsWith('...'));
  assert.ok(record.excerpt.length <= 403);
});

test('parsesMeal only accepts HTTPS TheMealDB image links', () => {
  const payload = samplePayload();
  payload.meals[0].strMealThumb = 'http://www.themealdb.com/images/media/meals/x.jpg';
  assert.strictEqual(logic.parsesMeal(payload).imageUrl, '');
  payload.meals[0].strMealThumb = 'https://evil.example/images/media/meals/x.jpg';
  assert.strictEqual(logic.parsesMeal(payload).imageUrl, '');
  payload.meals[0].strMealThumb = 42;
  assert.strictEqual(logic.parsesMeal(payload).imageUrl, '');
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The meal request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The meal response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The meal response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesMeal calls the public keyless endpoint with no-store', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesMeal(fetchImpl);
  assert.strictEqual(requested, 'https://www.themealdb.com/api/json/v1/1/random.php');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, requested);
  assert.ok(record.name.includes('Baingan Bharta'));
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  await assert.rejects(() => logic.fetchesMeal(failing), /limited this request/);
});

test('a non-JSON body is reported as malformed', async () => {
  const weird = async () => okResponse('<html>not json</html>');
  await assert.rejects(() => logic.fetchesMeal(weird), /could not be read|malformed/);
});

test('missing fetch degrades with an honest message', async () => {
  await assert.rejects(() => logic.fetchesMeal(null), /unavailable in this environment/);
});
