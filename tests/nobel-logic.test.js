'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let nobel;
if (typeof require === 'function') {
  nobel = require('../nobel-logic.js');
}
if (!nobel) nobel = globalThis.DaymarkNobel;

function fixturePayload(year) {
  return {
    nobelPrizes: [
      {
        awardYear: String(year),
        category: { en: 'Physics', no: 'Fysikk', se: 'Fysik' },
        categoryFullName: { en: 'The Nobel Prize in Physics' },
        dateAwarded: year + '-12-10',
        prizeAmount: 121573,
        prizeAmountAdjusted: 3220334,
        links: [{ rel: 'nobelPrize', href: 'https://api.nobelprize.org/2/nobelPrize/phy/' + year }],
        laureates: [
          {
            id: '18',
            knownName: { en: 'Albert Einstein' },
            fullName: { en: 'Albert Einstein' },
            portion: '1',
            sortOrder: '1',
            motivation: { en: 'for his services to Theoretical Physics', se: 'some text' },
            links: [{ rel: 'laureate', href: 'https://api.nobelprize.org/2/laureate/18' }]
          }
        ]
      },
      {
        awardYear: String(year),
        category: { en: 'Literature', no: 'Litteratur', se: 'Litteratur' },
        categoryFullName: { en: 'The Nobel Prize in Literature' },
        dateAwarded: year + '-12-10',
        prizeAmount: 121573,
        prizeAmountAdjusted: 3220334,
        links: [{ rel: 'nobelPrize', href: 'https://api.nobelprize.org/2/nobelPrize/lit/' + year }],
        laureates: [
          {
            id: '590',
            knownName: { en: 'Anatole France' },
            fullName: { en: 'Jacques Anatole Thibault' },
            portion: '1',
            sortOrder: '1',
            motivation: { en: 'in recognition of his brilliant literary achievements' },
            links: [{ rel: 'laureate', href: 'https://api.nobelprize.org/2/laureate/590' }]
          }
        ]
      }
    ]
  };
}

function controlChar() { return String.fromCharCode(9); }

function makeTextResponse(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 255;
  return {
    ok: true,
    status: 200,
    headers: { get: () => String(text.length) },
    body: {
      getReader: () => {
        let done = false;
        return {
          read: async () => {
            if (done) return { done: true };
            done = true;
            return { done: false, value: bytes };
          },
          cancel: async () => {}
        };
      },
      cancel: async () => {}
    }
  };
}

test('the year URL is pinned and only accepts the recorded Nobel window', () => {
  assert.equal(nobel.buildsYearUrl(1921), 'https://api.nobelprize.org/2.1/nobelPrizes?nobelPrizeYear=1921&format=json');
  assert.throws(() => nobel.buildsYearUrl(1900), /range/);
  assert.throws(() => nobel.buildsYearUrl(2026), /range/);
  assert.throws(() => nobel.buildsYearUrl(1921.5), /range/);
  assert.throws(() => nobel.buildsYearUrl('1921'), /range/);
  assert.throws(() => nobel.buildsYearUrl(NaN), /range/);
});

test('the year draw stays inside the window and honours the injectable rng', () => {
  assert.equal(nobel.drawsYear(() => 0), 1901);
  assert.equal(nobel.drawsYear(() => 0.999999), 2025);
  assert.throws(() => nobel.drawsYear(() => 1), /draw was malformed/);
  assert.throws(() => nobel.drawsYear(() => -0.1), /draw was malformed/);
  assert.throws(() => nobel.drawsYear(() => NaN), /draw was malformed/);
  for (let i = 0; i < 50; i += 1) {
    const year = nobel.drawsYear();
    assert.ok(year >= 1901 && year <= 2025, 'drawn year must stay in range');
  }
});

test('the parser accepts a healthy year payload and keeps only clean rows', () => {
  const parsed = nobel.parsesPrizes(fixturePayload(1921), 1921);
  assert.equal(parsed.year, 1921);
  assert.equal(parsed.prizes.length, 2);
  assert.equal(parsed.prizes[0].category, 'Physics');
  assert.equal(parsed.prizes[0].laureates[0].name, 'Albert Einstein');
  assert.equal(parsed.prizes[0].laureates[0].motivation, 'for his services to Theoretical Physics');
  assert.equal(parsed.prizes[0].laureates[0].display.truncated, false);
});

test('the parser is fail-closed on dirty payloads', () => {
  assert.throws(() => nobel.parsesPrizes(null, 1921), /malformed/);
  assert.throws(() => nobel.parsesPrizes('nope', 1921), /malformed/);
  assert.throws(() => nobel.parsesPrizes([], 1921), /malformed/);
  assert.throws(() => nobel.parsesPrizes({}, 1921), /malformed/);
  assert.throws(() => nobel.parsesPrizes({ nobelPrizes: new Array(21) }, 1921), /malformed/);
  const wrongYear = fixturePayload(1921);
  wrongYear.nobelPrizes[0].awardYear = '1920';
  assert.throws(() => nobel.parsesPrizes(wrongYear, 1921), /malformed/);
  const noCategory = fixturePayload(1921);
  noCategory.nobelPrizes[0].category = { en: '   ' };
  assert.throws(() => nobel.parsesPrizes(noCategory, 1921), /malformed/);
  const noLaureates = fixturePayload(1921);
  noLaureates.nobelPrizes[0].laureates = [];
  assert.throws(() => nobel.parsesPrizes(noLaureates, 1921), /malformed/);
  const dirtyId = fixturePayload(1921);
  dirtyId.nobelPrizes[0].laureates[0].id = '18x';
  assert.throws(() => nobel.parsesPrizes(dirtyId, 1921), /malformed/);
  const dirtyName = fixturePayload(1921);
  dirtyName.nobelPrizes[0].laureates[0].knownName = { en: '' };
  dirtyName.nobelPrizes[0].laureates[0].fullName = { en: '' };
  assert.throws(() => nobel.parsesPrizes(dirtyName, 1921), /malformed/);
  const dirtyMotivation = fixturePayload(1921);
  dirtyMotivation.nobelPrizes[0].laureates[0].motivation = { en: 'line' + String.fromCharCode(10) + 'break' };
  const droppedMotivation = nobel.parsesPrizes(dirtyMotivation, 1921);
  assert.equal(droppedMotivation.prizes[0].laureates[0].motivation, null, 'a dirty optional motivation is dropped, not rendered');
});

test('an empty year is the honest no-prizes result, not an error', () => {
  const parsed = nobel.parsesPrizes({ nobelPrizes: [] }, 1941);
  assert.equal(parsed.year, 1941);
  assert.deepEqual(parsed.prizes, []);
  assert.equal(nobel.choosesSpotlight(parsed, () => 0), null);
});

test('a missing motivation degrades honestly instead of rejecting the laureate', () => {
  const payload = fixturePayload(1969);
  delete payload.nobelPrizes[0].laureates[0].motivation;
  const parsed = nobel.parsesPrizes(payload, 1969);
  assert.equal(parsed.prizes[0].laureates[0].motivation, null);
});

test('the spotlight chooser picks inside the drawn payload deterministically', () => {
  const parsed = nobel.parsesPrizes(fixturePayload(1921), 1921);
  const first = nobel.choosesSpotlight(parsed, () => 0);
  assert.equal(first.year, 1921);
  assert.equal(first.category, 'Physics');
  assert.equal(first.name, 'Albert Einstein');
  assert.equal(first.profileUrl, 'https://www.nobelprize.org/');
  const second = nobel.choosesSpotlight(parsed, () => 0.99);
  assert.equal(second.category, 'Literature');
  assert.equal(second.name, 'Anatole France');
});

test('display truncation caps stay honest', () => {
  const payload = fixturePayload(1921);
  payload.nobelPrizes[0].laureates[0].motivation = { en: 'x'.repeat(600) };
  const parsed = nobel.parsesPrizes(payload, 1921);
  const motivation = parsed.prizes[0].laureates[0].motivationDisplay;
  assert.equal(motivation.text.length, nobel.maxMotivationDisplay);
  assert.equal(motivation.truncated, true);
  const longName = fixturePayload(1921);
  longName.nobelPrizes[0].laureates[0].knownName = { en: 'n'.repeat(121) };
  longName.nobelPrizes[0].laureates[0].fullName = { en: 'm'.repeat(121) };
  assert.throws(() => nobel.parsesPrizes(longName, 1921), /malformed/);
});

test('the fetch path retries empty years and returns a clean spotlight', async () => {
  const emptyEnvelope = JSON.stringify({ nobelPrizes: [] });
  const goodEnvelope = JSON.stringify(fixturePayload(1901));
  const requests = [];
  const fetchImpl = async (url) => {
    requests.push(url);
    return makeTextResponse(requests.length === 1 ? emptyEnvelope : goodEnvelope);
  };
  const spotlight = await nobel.fetchesSpotlight(fetchImpl, () => 0);
  assert.equal(spotlight.year, 1901);
  assert.equal(spotlight.category, 'Physics');
  assert.equal(requests.length, 2);
  assert.ok(requests[0].indexOf('nobelPrizeYear=1901') !== -1);
  assert.ok(requests[1].indexOf('nobelPrizeYear=1901') !== -1);
});

test('the fetch path fails honestly when every drawn year is empty', async () => {
  const emptyEnvelope = JSON.stringify({ nobelPrizes: [] });
  const fetchImpl = async () => makeTextResponse(emptyEnvelope);
  await assert.rejects(() => nobel.fetchesSpotlight(fetchImpl, () => 0), /No Nobel Prize records/);
});

test('the fetch path rejects a non-function fetch', async () => {
  await assert.rejects(() => nobel.fetchesSpotlight(null), /fetch is unavailable/);
});

test('error classification stays user-friendly and fail-open to raw messages', () => {
  assert.equal(nobel.classifiesError(new Error('HTTP 429')), 'The public Nobel Prize API limited this request. Try again in a moment.');
  assert.equal(nobel.classifiesError(new Error('HTTP 503')), 'The Nobel Prize API had a server problem. Try again in a moment.');
  assert.equal(nobel.classifiesError(new Error('The request timed out.')), 'The request timed out. Check your connection and try again.');
  assert.equal(nobel.classifiesError(new Error('No Nobel Prize records were found for the drawn years. Try again in a moment.')), 'No Nobel Prize records were found for the drawn years. Try again in a moment.');
  assert.equal(nobel.classifiesError(new Error('mystery')), null);
});
