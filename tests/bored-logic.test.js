'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../bored-logic.js');
}
if (!logic) logic = globalThis.DaymarkBoredom;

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

const sampleActivity = () => ({
  activity: 'Learn how the internet works',
  availability: 0.1,
  type: 'education',
  participants: 1,
  price: 0,
  accessibility: 'Few to no challenges',
  duration: 'minutes',
  kidFriendly: true,
  link: 'https://www.khanacademy.org/',
  key: '9414706'
});

test('normalizeActivityType treats empty values as any category', () => {
  assert.strictEqual(logic.normalizesActivityType(null), '');
  assert.strictEqual(logic.normalizesActivityType(undefined), '');
  assert.strictEqual(logic.normalizesActivityType(''), '');
  assert.strictEqual(logic.normalizesActivityType('   '), '');
});

test('normalizeActivityType accepts documented types case-insensitively', () => {
  assert.strictEqual(logic.normalizesActivityType('education'), 'education');
  assert.strictEqual(logic.normalizesActivityType('  EDUCATION '), 'education');
  assert.strictEqual(logic.normalizesActivityType('BusyWork'), 'busywork');
  logic.activityTypes.forEach((t) => {
    assert.strictEqual(logic.normalizesActivityType(t), t);
  });
});

test('normalizeActivityType fails closed on junk types', () => {
  assert.strictEqual(logic.normalizesActivityType('12x'), null);
  assert.strictEqual(logic.normalizesActivityType('random'), null);
  assert.strictEqual(logic.normalizesActivityType('anything'), null);
});

test('buildsActivityUrl pins the keyless bored-api.appbrewery.com endpoint', () => {
  assert.strictEqual(logic.buildsActivityUrl(''), 'https://bored-api.appbrewery.com/random');
  assert.strictEqual(logic.buildsActivityUrl(null), 'https://bored-api.appbrewery.com/random');
  assert.strictEqual(logic.buildsActivityUrl('cooking'), 'https://bored-api.appbrewery.com/random?type=cooking');
  assert.strictEqual(logic.buildsActivityUrl('  DIY  '), 'https://bored-api.appbrewery.com/random?type=diy');
  let thrown = null;
  try { logic.buildsActivityUrl('not a type'); } catch (error) { thrown = error; }
  assert.ok(thrown && thrown.message.includes('activity type was not recognized'));
});

test('parsesActivity reads an activity into an honest record', () => {
  const record = logic.parsesActivity(sampleActivity());
  assert.ok(record.activity.includes('Learn how the internet works'));
  assert.strictEqual(record.activityTruncated, false);
  assert.strictEqual(record.type, 'education');
  assert.strictEqual(record.participants, 1);
  assert.strictEqual(record.price, 0);
  assert.strictEqual(record.kidFriendly, true);
  assert.strictEqual(record.link, 'https://www.khanacademy.org/');
  assert.strictEqual(record.siteUrl, 'https://bored-api.appbrewery.com/');
});

test('parsesActivity accepts a sparse payload without failing', () => {
  const record = logic.parsesActivity({ activity: 'Do a puzzle.' });
  assert.strictEqual(record.activity, 'Do a puzzle.');
  assert.strictEqual(record.type, '');
  assert.strictEqual(record.participants, null);
  assert.strictEqual(record.price, null);
  assert.strictEqual(record.kidFriendly, null);
  assert.strictEqual(record.link, '');
  assert.strictEqual(record.linkTruncated, false);
});

test('parsesActivity throws on malformed payloads', () => {
  assert.throws(() => logic.parsesActivity(null), /malformed/);
  assert.throws(() => logic.parsesActivity([]), /malformed/);
  assert.throws(() => logic.parsesActivity({}), /malformed/);
  assert.throws(() => logic.parsesActivity({ activity: '   ' }), /malformed/);
  assert.throws(() => logic.parsesActivity({ activity: 'x', error: true }), /malformed/);
});

test('parsesActivity rejects unknown type names and out-of-range numbers', () => {
  assert.throws(() => logic.parsesActivity({ activity: 'x', type: 'mystery' }), /malformed/);
  assert.throws(() => logic.parsesActivity({ activity: 'x', participants: 0 }), /malformed/);
  assert.throws(() => logic.parsesActivity({ activity: 'x', participants: 2.5 }), /malformed/);
  assert.throws(() => logic.parsesActivity({ activity: 'x', participants: 99 }), /malformed/);
  assert.throws(() => logic.parsesActivity({ activity: 'x', price: 4 }), /malformed/);
  assert.throws(() => logic.parsesActivity({ activity: 'x', kidFriendly: 'yes' }), /malformed/);
});

test('parsesActivity truncates very long activity text honestly', () => {
  const payload = sampleActivity();
  payload.activity = 'a'.repeat(500);
  const record = logic.parsesActivity(payload);
  assert.strictEqual(record.activityTruncated, true);
  assert.strictEqual(record.activity.length, logic.maxActivityChars);
});

test('parsesActivity drops non-HTTPS links and truncates long links honestly', () => {
  const http = logic.parsesActivity(Object.assign(sampleActivity(), { link: 'http://example.net/' }));
  assert.strictEqual(http.link, '');
  const https = logic.parsesActivity(Object.assign(sampleActivity(), { link: 'https://example.net/' }));
  assert.strictEqual(https.link, 'https://example.net/');
  const long = logic.parsesActivity(Object.assign(sampleActivity(), { link: 'https://example.net/' + 'p'.repeat(300) }));
  assert.strictEqual(long.linkTruncated, true);
  assert.strictEqual(long.link.length, logic.maxLinkChars);
});

test('parsesActivity trims surrounding whitespace from text fields', () => {
  const payload = sampleActivity();
  payload.activity = '  Padded activity.  ';
  payload.accessibility = '  Few to no challenges  ';
  const record = logic.parsesActivity(payload);
  assert.strictEqual(record.activity, 'Padded activity.');
  assert.strictEqual(record.accessibility, 'Few to no challenges');
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The activity request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The activity response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The activity response was too large to read safely. Try again later.')).includes('too large'));
  assert.ok(logic.classifiesError(new Error('The activity type was not recognized.')).includes('documented activity types'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesActivity calls the public keyless endpoint for the requested type', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(sampleActivity())); };
  const record = await logic.fetchesActivity(fetchImpl, '');
  assert.strictEqual(requested, 'https://bored-api.appbrewery.com/random');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, requested);
  assert.strictEqual(record.requestedType, '');
  await logic.fetchesActivity(fetchImpl, 'education');
  assert.strictEqual(requested, 'https://bored-api.appbrewery.com/random?type=education');
});

test('a typed record is stamped with the requested type', async () => {
  const fetchImpl = async () => okResponse(JSON.stringify(sampleActivity()));
  const record = await logic.fetchesActivity(fetchImpl, '  EDUCATION  ');
  assert.strictEqual(record.requestedType, 'education');
  assert.strictEqual(record.url, 'https://bored-api.appbrewery.com/random?type=education');
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesActivity(failing, ''); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The bored-api.appbrewery.com endpoint limited this request. Try again in a moment.');
  const notFound = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  message = '';
  try { await logic.fetchesActivity(notFound, 'music'); } catch (error) { message = error.message; }
  assert.ok(message.includes('was not found'));
});

test('a non-JSON payload is rejected as malformed', async () => {
  let message = '';
  try {
    await logic.fetchesActivity(async () => okResponse('<html>blocked</html>'), '');
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('an oversized payload is rejected with an honest limit message', async () => {
  const big = sampleActivity();
  big.activity = 'x'.repeat(300 * 1024);
  let message = '';
  try {
    await logic.fetchesActivity(async () => okResponse(JSON.stringify(big)), '');
  } catch (error) { message = error.message; }
  assert.ok(message.includes('too large'));
});

test('an unrecognized type degrades with the documented-types message', async () => {
  let message = '';
  try { await logic.fetchesActivity(async () => okResponse(JSON.stringify(sampleActivity())), 'bogus'); }
  catch (error) { message = error.message; }
  assert.ok(message.includes('documented activity types'));
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesActivity(null, ''); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
