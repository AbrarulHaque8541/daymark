'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let worldbank;
if (typeof require === 'function') {
  worldbank = require('../worldbank-logic.js');
}
if (!worldbank) worldbank = globalThis.DaymarkWorldBank;

// A trimmed copy of the LIVE probed envelope shape for IND/SP.POP.TOTL
// (api.worldbank.org answers with [metadata, rows], newest year first).
const REAL_SHAPE = [
  { page: 1, pages: 3, per_page: 6, total: 5, sourceid: '2', lastupdated: '2026-11-11' },
  [
    {
      indicator: { id: 'SP.POP.TOTL', value: 'Population, total' },
      country: { id: 'IN', value: 'India' },
      countryiso3code: 'IND',
      date: '2023',
      value: 1438069596,
      unit: '',
      obs_status: '',
      decimal: 0
    },
    {
      indicator: { id: 'SP.POP.TOTL', value: 'Population, total' },
      country: { id: 'IN', value: 'India' },
      countryiso3code: 'IND',
      date: '2022',
      value: 1425423212,
      unit: '',
      obs_status: '',
      decimal: 0
    },
    {
      indicator: { id: 'SP.POP.TOTL', value: 'Population, total' },
      country: { id: 'IN', value: 'India' },
      countryiso3code: 'IND',
      date: '2021',
      value: 1407563842,
      unit: '',
      obs_status: '',
      decimal: 0
    }
  ]
];

function rowFor(year, value) {
  return {
    indicator: { id: 'SP.POP.TOTL', value: 'Population, total' },
    country: { id: 'IN', value: 'India' },
    countryiso3code: 'IND',
    date: String(year),
    value: value,
    unit: '',
    obs_status: '',
    decimal: 0
  };
}

test('the module pins the keyless HTTPS World Bank endpoint', () => {
  assert.equal(worldbank.endpoint, 'https://api.worldbank.org/v2');
  assert.ok(
    worldbank.endpoint.indexOf('https://') === 0,
    'the endpoint must be HTTPS'
  );
});

test('the module exports the documented pure surface', () => {
  for (const name of [
    'normalizesCountryKey',
    'normalizesIndicatorKey',
    'formatsValue',
    'buildsIndicatorUrl',
    'parsesWorldBank',
    'classifiesError',
    'fetchesIndicator'
  ]) {
    assert.equal(typeof worldbank[name], 'function', name + ' must be a function');
  }
  assert.equal(worldbank.maxPayloadBytes, 256 * 1024);
  assert.equal(worldbank.defaultTimeoutMs, 10000);
});

test('the country and indicator whitelists are pinned and include the defaults', () => {
  const codes = worldbank.countries.map((c) => c.code);
  for (const code of ['IND', 'USA', 'GBR', 'CHN', 'JPN', 'BRA', 'NGA', 'DEU', 'WLD']) {
    assert.ok(codes.indexOf(code) !== -1, code + ' must be whitelisted');
  }
  const indicators = worldbank.indicators.map((i) => i.code);
  for (const code of ['SP.POP.TOTL', 'NY.GDP.MKTP.CD', 'SP.DYN.LE00.IN', 'SP.URB.TOTL.IN.ZS']) {
    assert.ok(indicators.indexOf(code) !== -1, code + ' must be whitelisted');
  }
  assert.equal(worldbank.defaultCountryCode, 'IND');
  assert.equal(worldbank.defaultIndicatorCode, 'SP.POP.TOTL');
});

test('normalizesCountryKey accepts only whitelisted codes, case-insensitively', () => {
  assert.equal(worldbank.normalizesCountryKey('ind'), 'IND');
  assert.equal(worldbank.normalizesCountryKey('  wld '), 'WLD');
  assert.equal(worldbank.normalizesCountryKey('IN'), null, 'two-letter code is not on the whitelist');
  assert.equal(worldbank.normalizesCountryKey('FOO; DROP'), null);
  assert.equal(worldbank.normalizesCountryKey(''), null);
  assert.equal(worldbank.normalizesCountryKey(null), null);
  assert.equal(worldbank.normalizesCountryKey(7), null);
});

test('normalizesIndicatorKey accepts only whitelisted codes', () => {
  assert.equal(worldbank.normalizesIndicatorKey('sp.pop.totl'), 'SP.POP.TOTL');
  assert.equal(worldbank.normalizesIndicatorKey(' SP.DYN.LE00.IN '), 'SP.DYN.LE00.IN');
  assert.equal(worldbank.normalizesIndicatorKey('EN.ATM.CO2E.PC'), null);
  assert.equal(worldbank.normalizesIndicatorKey('pop'), null);
  assert.equal(worldbank.normalizesIndicatorKey(undefined), null);
});

test('buildsIndicatorUrl builds the pinned request with an exact 6-year window', () => {
  assert.equal(
    worldbank.buildsIndicatorUrl('ind', 'SP.POP.TOTL', 2023),
    'https://api.worldbank.org/v2/country/IND/indicator/SP.POP.TOTL?format=json&per_page=6&date=2018:2023'
  );
  assert.equal(
    worldbank.buildsIndicatorUrl('USA', 'NY.GDP.MKTP.CD', 2026),
    'https://api.worldbank.org/v2/country/USA/indicator/NY.GDP.MKTP.CD?format=json&per_page=6&date=2021:2026'
  );
});

test('buildsIndicatorUrl refuses dirty keys and bad years before any fetch', () => {
  assert.throws(() => worldbank.buildsIndicatorUrl('XXX', 'SP.POP.TOTL', 2023), /country/);
  assert.throws(() => worldbank.buildsIndicatorUrl('IND', 'free.text', 2023), /indicator/);
  assert.throws(() => worldbank.buildsIndicatorUrl('IND', 'SP.POP.TOTL', 2023.5), /year/);
  assert.throws(() => worldbank.buildsIndicatorUrl('IND', 'SP.POP.TOTL', 1959), /year/);
  assert.throws(() => worldbank.buildsIndicatorUrl('IND', 'SP.POP.TOTL', '2023'), /year/);
});

test('formatsValue is deterministic, grouped, and locale-free', () => {
  assert.equal(worldbank.formatsValue(1438069596), '1,438,069,596');
  assert.equal(worldbank.formatsValue(0), '0');
  assert.equal(worldbank.formatsValue(72.003), '72');
  assert.equal(worldbank.formatsValue(35.067), '35.07');
  assert.equal(worldbank.formatsValue(3500906030644.76), '3,500,906,030,644.76');
  assert.equal(worldbank.formatsValue(-5), '');
  assert.equal(worldbank.formatsValue(NaN), '');
  assert.equal(worldbank.formatsValue('2023'), '');
});

test('parsesWorldBank accepts the real envelope shape and sorts newest first', () => {
  const parsed = worldbank.parsesWorldBank(REAL_SHAPE, 'IND', 'SP.POP.TOTL', 2023);
  assert.equal(parsed.countryCode, 'IND');
  assert.equal(parsed.countryName, 'India');
  assert.equal(parsed.indicatorCode, 'SP.POP.TOTL');
  assert.equal(parsed.indicatorName, 'Population, total');
  assert.equal(parsed.count, 3);
  assert.equal(parsed.shown, 3);
  assert.equal(parsed.noData, false);
  assert.deepEqual(parsed.values.map((v) => v.year), [2023, 2022, 2021]);
  assert.equal(parsed.anyNameTruncated, false);
});

test('parsesWorldBank drops reported null-year gaps without rejecting the payload', () => {
  const payload = [
    REAL_SHAPE[0],
    [rowFor(2023, 1438069596), rowFor(2022, null), rowFor(2021, 1407563842)]
  ];
  const parsed = worldbank.parsesWorldBank(payload, 'IND', 'SP.POP.TOTL', 2023);
  assert.equal(parsed.count, 2);
  assert.deepEqual(parsed.values.map((v) => v.year), [2023, 2021]);
});

test('parsesWorldBank answers an all-gap or empty row list honestly', () => {
  const allGaps = worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [rowFor(2023, null), rowFor(2022, null)]],
    'IND', 'SP.POP.TOTL', 2023
  );
  assert.equal(allGaps.noData, true);
  assert.equal(allGaps.count, 0);
  const emptyRows = worldbank.parsesWorldBank(
    [REAL_SHAPE[0], []], 'IND', 'SP.POP.TOTL', 2023
  );
  assert.equal(emptyRows.noData, true);
  assert.equal(emptyRows.countryName, 'India', 'name falls back to the pinned whitelist label');
});

test('parsesWorldBank caps history to the five most recent reported years', () => {
  const payload = [
    REAL_SHAPE[0],
    [rowFor(2023, 1), rowFor(2022, 2), rowFor(2021, 3), rowFor(2020, 4), rowFor(2019, 5), rowFor(2018, 6)]
  ];
  const parsed = worldbank.parsesWorldBank(payload, 'IND', 'SP.POP.TOTL', 2023);
  assert.equal(parsed.count, 6);
  assert.equal(parsed.shown, worldbank.maxHistoryShown);
  assert.equal(parsed.values[0].year, 2023);
});

test('parsesWorldBank rejects drifted or dirty envelopes, fail-closed', () => {
  assert.throws(() => worldbank.parsesWorldBank(null, 'IND', 'SP.POP.TOTL', 2023), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank([], 'IND', 'SP.POP.TOTL', 2023), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank([REAL_SHAPE[0]], 'IND', 'SP.POP.TOTL', 2023), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank([REAL_SHAPE[0], 'rows'], 'IND', 'SP.POP.TOTL', 2023), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank([REAL_SHAPE[0], {}], 'IND', 'SP.POP.TOTL', 2023), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(REAL_SHAPE, 'USA', 'SP.POP.TOTL', 2023), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(REAL_SHAPE, 'IND', 'NY.GDP.MKTP.CD', 2023), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [Object.assign(rowFor(2023, 1), { date: '20x3' })]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [Object.assign(rowFor(2023, 1), { date: '1999' })]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [Object.assign(rowFor(2023, 1), { value: -2 })]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [Object.assign(rowFor(2023, 1), { value: 'many' })]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [Object.assign(rowFor(2023, 1), { country: { id: 'IN', value: 'India\x01' } })]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [Object.assign(rowFor(2023, 1), { indicator: { id: 'SP.POP.TOTL', value: '' } })]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [null]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
  assert.throws(() => worldbank.parsesWorldBank(
    [REAL_SHAPE[0], [rowFor(2023, 1), rowFor(2022, 2), rowFor(2021, 3), rowFor(2020, 4), rowFor(2019, 5), rowFor(2018, 6), rowFor(2017, 7)]],
    'IND', 'SP.POP.TOTL', 2023
  ), /malformed/);
});

test('parsesWorldBank truncates over-long names honestly instead of rejecting', () => {
  const longName = 'Population, total'.repeat(12);
  const payload = [
    REAL_SHAPE[0],
    [Object.assign(rowFor(2023, 1438069596), {
      indicator: { id: 'SP.POP.TOTL', value: longName }
    })]
  ];
  const parsed = worldbank.parsesWorldBank(payload, 'IND', 'SP.POP.TOTL', 2023);
  assert.equal(parsed.indicatorName.length, worldbank.maxIndicatorNameChars + 3);
  assert.ok(parsed.indicatorName.endsWith('...'));
  assert.equal(parsed.anyNameTruncated, true);
});

test('classifiesError maps HTTP and network failures to friendly, honest text', () => {
  assert.match(worldbank.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(worldbank.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(worldbank.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(worldbank.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(worldbank.classifiesError(new Error('The indicator request timed out.')), /timed out/);
  assert.match(worldbank.classifiesError(new Error('The indicator response was malformed.')), /could not be read/);
  assert.match(worldbank.classifiesError(new Error('too large to read safely')), /too large/);
  assert.match(worldbank.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable/);
  assert.equal(worldbank.classifiesError(new Error('some other failure')), null);
  assert.equal(worldbank.classifiesError(null), null);
});

test('fetchesIndicator rejects a missing fetch without touching the network', async () => {
  await assert.rejects(
    () => worldbank.fetchesIndicator(null, 'IND', 'SP.POP.TOTL', 2023),
    /unavailable in this environment/
  );
  await assert.rejects(
    () => worldbank.fetchesIndicator(undefined, 'IND', 'SP.POP.TOTL', 2023),
    /unavailable in this environment/
  );
});

test('fetchesIndicator refuses dirty keys before calling fetch', async () => {
  let fetchCalls = 0;
  const countingFetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  await assert.rejects(
    () => worldbank.fetchesIndicator(countingFetch, 'FOO', 'SP.POP.TOTL', 2023),
    /country/
  );
  assert.equal(fetchCalls, 0, 'no fetch may happen for a dirty key');
});

test('fetchesIndicator builds the URL, reads the bounded body, and parses', async () => {
  let seenUrl = '';
  let seenInit = null;
  const payload = JSON.stringify(REAL_SHAPE);
  const fetchImpl = (url, init) => {
    seenUrl = url;
    seenInit = init;
    return Promise.resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          let served = false;
          return {
            read() {
              if (served) return Promise.resolve({ done: true, value: undefined });
              served = true;
              return Promise.resolve({ done: false, value: new TextEncoder().encode(payload) });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  };
  const parsed = await worldbank.fetchesIndicator(fetchImpl, 'IND', 'SP.POP.TOTL', 2023);
  assert.equal(
    seenUrl,
    'https://api.worldbank.org/v2/country/IND/indicator/SP.POP.TOTL?format=json&per_page=6&date=2018:2023'
  );
  assert.equal(seenInit.cache, 'no-store');
  assert.equal(seenInit.credentials, 'omit');
  assert.equal(seenInit.referrerPolicy, 'no-referrer');
  assert.equal(seenInit.redirect, 'error');
  assert.equal(seenInit.headers['Accept'], 'application/json');
  assert.equal(parsed.count, 3);
  assert.equal(parsed.values[0].value, 1438069596);
});

test('fetchesIndicator maps an HTTP failure to the friendly message honestly', async () => {
  const fetchImpl = () => Promise.resolve({ ok: false, status: 503, body: null });
  await assert.rejects(
    () => worldbank.fetchesIndicator(fetchImpl, 'IND', 'SP.POP.TOTL', 2023),
    (error) => error.message.indexOf('server problem') !== -1
      && error.originalMessage === 'HTTP 503'
  );
});

test('fetchesIndicator rejects a malformed JSON body as unreadable', async () => {
  const fetchImpl = () => Promise.resolve({
    ok: true,
    status: 200,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: new TextEncoder().encode('not json at all') });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  });
  await assert.rejects(
    () => worldbank.fetchesIndicator(fetchImpl, 'IND', 'SP.POP.TOTL', 2023),
    /could not be read/
  );
});
