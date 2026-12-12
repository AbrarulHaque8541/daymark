'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let tide;
if (typeof require === 'function') {
  tide = require('../tide-logic.js');
}
if (!tide) tide = globalThis.DaymarkTide;

const PINNED_STATIONS = ['8723214', '8534720', '8443970', '8771450', '9414290', '9447130', '1612340', '9455920'];

function validPayload() {
  return {
    predictions: [
      { t: '2026-12-12 04:33', v: '0.059', type: 'L' },
      { t: '2026-12-12 11:02', v: '0.664', type: 'H' },
      { t: '2026-12-12 16:58', v: '0.146', type: 'L' },
      { t: '2026-12-12 23:05', v: '0.608', type: 'H' }
    ]
  };
}

test('the tide module pins the keyless HTTPS NOAA CO-OPS endpoint', () => {
  assert.equal(tide.endpoint, 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter');
  assert.ok(tide.docUrl.indexOf('https://api.tidesandcurrents.noaa.gov/') === 0, 'the doc link must stay on the NOAA host');
});

test('the tide module exports the documented pure surface', () => {
  for (const name of ['buildsTideUrl', 'buildsDateStamp', 'parsesTides', 'classifiesError', 'fetchesTides']) {
    assert.equal(typeof tide[name], 'function', name + ' must be a function');
  }
  assert.equal(tide.maxPayloadBytes, 256 * 1024);
  assert.equal(tide.defaultTimeoutMs, 10000);
});

test('the tide station list is the pinned whitelist of eight NOAA stations', () => {
  assert.equal(tide.stationChoices.length, 8);
  for (const choice of tide.stationChoices) {
    assert.equal(typeof choice.id, 'string');
    assert.equal(typeof choice.name, 'string');
    assert.ok(choice.name.length > 0);
  }
  assert.deepStrictEqual(tide.stationChoices.map((c) => c.id), PINNED_STATIONS);
  assert.ok(PINNED_STATIONS.indexOf(tide.defaultStation) !== -1, 'the default station must be on the whitelist');
});

test('the tide URL builder pins every query parameter and rejects free text', () => {
  const url = tide.buildsTideUrl('8534720', '20261212');
  assert.ok(url.indexOf('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?') === 0);
  assert.ok(url.indexOf('product=predictions') !== -1);
  assert.ok(url.indexOf('application=daymark') !== -1);
  assert.ok(url.indexOf('begin_date=20261212') !== -1);
  assert.ok(url.indexOf('end_date=20261212') !== -1);
  assert.ok(url.indexOf('station=8534720') !== -1);
  assert.ok(url.indexOf('datum=MLLW') !== -1);
  assert.ok(url.indexOf('time_zone=lst_ldt') !== -1);
  assert.ok(url.indexOf('units=metric') !== -1);
  assert.ok(url.indexOf('interval=hilo') !== -1);
  assert.ok(url.indexOf('format=json') !== -1);
  assert.throws(() => tide.buildsTideUrl('9999999', '20261212'), /station/);
  assert.throws(() => tide.buildsTideUrl('8534720;DROP', '20261212'), /station/);
  assert.throws(() => tide.buildsTideUrl('8534720', '2026-12-12'), /date/);
  assert.throws(() => tide.buildsTideUrl('8534720', 'abcdefgh'), /date/);
  assert.throws(() => tide.buildsTideUrl('8534720', '20261340'), /date/);
});

test('the tide date stamp builder uses the local calendar day', () => {
  assert.equal(tide.buildsDateStamp(new Date(2026, 11, 12, 23, 5)), '20261212');
  assert.equal(tide.buildsDateStamp(new Date(2027, 0, 1, 0, 0)), '20270101');
  assert.equal(tide.buildsDateStamp(new Date(2026, 2, 5, 9, 30)), '20260305');
  assert.throws(() => tide.buildsDateStamp(null), /date/);
  assert.throws(() => tide.buildsDateStamp('20261212'), /date/);
  assert.throws(() => tide.buildsDateStamp(new Date(NaN)), /date/);
});

test('the tide parser accepts the live response shape and sorts by time', () => {
  const parsed = tide.parsesTides(validPayload(), '8723214');
  assert.equal(parsed.station, '8723214');
  assert.equal(parsed.stationName, 'Virginia Key, Florida');
  assert.equal(parsed.total, 4);
  assert.equal(parsed.shown, 4);
  assert.equal(parsed.records[0].clock, '04:33');
  assert.equal(parsed.records[0].high, false);
  assert.equal(parsed.records[0].levelText, '0.06');
  assert.equal(parsed.records[1].high, true);
  assert.equal(parsed.records[1].levelText, '0.66');
  assert.ok(parsed.records[0].timeTag < parsed.records[1].timeTag, 'records must be time-ordered');
});

test('the tide parser rounds half away from zero to two decimals', () => {
  const payload = { predictions: [{ t: '2026-12-12 10:00', v: '0.125', type: 'H' }] };
  assert.equal(tide.parsesTides(payload, '8723214').records[0].levelText, '0.13');
  const negative = { predictions: [{ t: '2026-12-12 10:00', v: '-0.125', type: 'L' }] };
  assert.equal(tide.parsesTides(negative, '8723214').records[0].levelText, '-0.13');
});

test('the tide parser treats an empty prediction list as an honest empty day', () => {
  const parsed = tide.parsesTides({ predictions: [] }, '8723214');
  assert.equal(parsed.total, 0);
  assert.equal(parsed.shown, 0);
  assert.deepStrictEqual(parsed.records, []);
});

test('the tide parser rejects the error envelope and dirty payloads', () => {
  assert.throws(() => tide.parsesTides({ error: { message: 'No data was found.' } }, '8723214'), /reported/);
  assert.throws(() => tide.parsesTides(null, '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides([], '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides({ predictions: 'nope' }, '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides({ predictions: [{ t: '2026-12-12 99:33', v: '1', type: 'H' }] }, '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides({ predictions: [{ t: '2026-12-12 04:33', v: '1.2.3', type: 'H' }] }, '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides({ predictions: [{ t: '2026-12-12 04:33', v: '40', type: 'H' }] }, '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides({ predictions: [{ t: '2026-12-12 04:33', v: '0.5', type: 'X' }] }, '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides({ predictions: [{ t: '2026-12-12 04:33', v: '0.5' }] }, '8723214'), /malformed/);
  assert.throws(() => tide.parsesTides({ predictions: new Array(61).fill({ t: '2026-12-12 04:33', v: '0.5', type: 'H' }) }, '8723214'), /malformed/);
});

test('the tide parser applies the pinned station whitelist to the request', () => {
  assert.throws(() => tide.parsesTides(validPayload(), '9999999') && false, /station/);
  assert.equal(tide.parsesTides(validPayload()).station, tide.defaultStation);
});

test('the tide parser caps the shown records honestly', () => {
  assert.equal(tide.maxShown, 12);
  assert.equal(tide.maxRows, 60);
  const many = { predictions: [] };
  for (let i = 0; i < 60; i += 1) {
    many.predictions.push({ t: '2026-12-12 ' + String(Math.floor(i / 4)).padStart(2, '0') + ':' + String((i * 15) % 60).padStart(2, '0'), v: '1', type: 'H' });
  }
  const parsed = tide.parsesTides(many, '8723214');
  assert.equal(parsed.total, 60);
  assert.equal(parsed.shown, 12);
  assert.equal(parsed.records.length, 12);
});

test('the tide error classifier returns friendly messages for known failures', () => {
  assert.match(tide.classifiesError(new Error('HTTP 429')), /limited/);
  assert.match(tide.classifiesError(new Error('HTTP 404')), /not found/);
  assert.match(tide.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(tide.classifiesError(new Error('The tide request timed out.')), /timed out/);
  assert.match(tide.classifiesError(new Error('The tide response was malformed.')), /could not be read/);
  assert.match(tide.classifiesError(new Error('The tide service reported no usable data for this station and day.')), /No high\/low tide predictions/);
  assert.equal(tide.classifiesError(new Error('something else')), null);
});

function makeStreamResponse(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) bytes.push(text.charCodeAt(i));
  const chunk = new Uint8Array(bytes);
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        let done = false;
        return {
          read() {
            if (done) return Promise.resolve({ done: true, value: undefined });
            done = true;
            return Promise.resolve({ done: false, value: chunk });
          },
          cancel() { return Promise.resolve(); }
        };
      }
    }
  };
}

test('the tide fetcher reads a bounded stream and parses the payload', async () => {
  let calledUrl = '';
  let calledInit = null;
  const fetchImpl = async (url, init) => {
    calledUrl = url;
    calledInit = init;
    return makeStreamResponse(JSON.stringify(validPayload()));
  };
  const parsed = await tide.fetchesTides(fetchImpl, '8534720', '20261212');
  assert.equal(parsed.station, '8534720');
  assert.equal(parsed.total, 4);
  assert.ok(calledUrl.indexOf('station=8534720') !== -1);
  assert.equal(calledInit.cache, 'no-store');
  assert.equal(calledInit.credentials, 'omit');
  assert.equal(calledInit.referrerPolicy, 'no-referrer');
  assert.equal(calledInit.redirect, 'error');
  assert.equal(calledInit.headers.Accept, 'application/json');
});

test('the tide fetcher maps HTTP failures to friendly messages', async () => {
  const fetchImpl = async () => ({ ok: false, status: 429 });
  await assert.rejects(() => tide.fetchesTides(fetchImpl, '8723214', '20261212'), /limited/);
  const fetchImpl2 = async () => ({ ok: false, status: 404 });
  await assert.rejects(() => tide.fetchesTides(fetchImpl2, '8723214', '20261212'), /not found/);
});

test('the tide fetcher rejects a missing fetch implementation honestly', async () => {
  await assert.rejects(() => tide.fetchesTides(null, '8723214', '20261212'), /fetch is unavailable/);
  await assert.rejects(() => tide.fetchesTides(undefined, '8723214', '20261212'), /fetch is unavailable/);
});

test('the tide fetcher rejects a bad date before any request', async () => {
  let called = false;
  const fetchImpl = async () => { called = true; return makeStreamResponse('{}'); };
  await assert.rejects(() => tide.fetchesTides(fetchImpl, '8723214', 'not-a-date'), /date/);
  assert.equal(called, false, 'no request may leave the device for an invalid date');
});
