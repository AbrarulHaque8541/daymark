'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../worldbank-ui.js');
}
if (!ui) ui = globalThis.DaymarkWorldBankUi;

let logic;
if (typeof require === 'function') {
  logic = require('../worldbank-logic.js');
}
if (!logic) logic = globalThis.DaymarkWorldBank;

// The default fixture renders: title line, two year lines, the World Bank
// source link = 4 result children.
const HAPPY_CHILDREN = 4;

function makeDoc(bodyChildren) {
  const byId = Object.create(null);
  function makeNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      parentNode: null,
      _text: '',
      className: '',
      attributes: Object.create(null),
      listeners: Object.create(null),
      disabled: false,
      value: '',
      classList: {
        toggle(name, force) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          const index = classes.indexOf(name);
          const shouldHave = force === undefined ? index === -1 : !!force;
          if (shouldHave && index === -1) classes.push(name);
          if (!shouldHave && index !== -1) classes.splice(index, 1);
          node.className = classes.join(' ');
        },
        remove(name) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          const index = classes.indexOf(name);
          if (index !== -1) classes.splice(index, 1);
          node.className = classes.join(' ');
        },
        add(name) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          if (classes.indexOf(name) === -1) classes.push(name);
          node.className = classes.join(' ');
        }
      },
      appendChild(child) {
        child.parentNode = node;
        node.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        child.parentNode = node;
        if (!ref) {
          node.children.push(child);
          return child;
        }
        const index = node.children.indexOf(ref);
        if (index === -1) {
          node.children.push(child);
        } else {
          node.children.splice(index, 0, child);
        }
        return child;
      },
      setAttribute(name, value) { node.attributes[name] = String(value); },
      getAttribute(name) { return node.attributes[name] === undefined ? null : node.attributes[name]; },
      addEventListener(type, handler) { node.listeners[type] = handler; },
      removeChild(child) {
        const index = node.children.indexOf(child);
        if (index !== -1) node.children.splice(index, 1);
      },
      get firstChild() { return node.children[0] || null; }
    };
    return node;
  }
  const doc = {
    getElementById(id) { return byId[id] || null; },
    createElement(tag) {
      const node = makeNode(tag);
      let currentId = '';
      Object.defineProperty(node, 'id', {
        get() { return currentId; },
        set(value) {
          currentId = value;
          if (value) byId[value] = node;
        },
        configurable: true
      });
      Object.defineProperty(node, 'textContent', {
        get() { return node._text || ''; },
        set(value) {
          node._text = String(value);
          node.children.length = 0;
        },
        configurable: true
      });
      return node;
    },
    addEventListener() {},
    body: makeNode('body')
  };
  (bodyChildren || []).forEach((child) => doc.body.appendChild(child));
  return { doc: doc, byId: byId };
}

const DEFAULT_PAYLOAD = JSON.stringify([
  { page: 1, pages: 3, per_page: 6, total: 2, sourceid: '2', lastupdated: '2026-11-11' },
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
    }
  ]
]);

function stubApi() {
  return {
    normalizesCountryKey: logic.normalizesCountryKey,
    normalizesIndicatorKey: logic.normalizesIndicatorKey,
    formatsValue: logic.formatsValue,
    // The real logic pipeline (build url, fetch, bounded read, parse) so the
    // injected fetch in makeEnv is actually exercised end to end.
    fetchesIndicator: (fetch, country, indicator) => logic.fetchesIndicator(fetch, country, indicator),
    classifiesError: logic.classifiesError,
    endpoint: logic.endpoint
  };
}

function makeEnv(doc, options) {
  const opts = options || {};
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so the
    // card must never fall through to it in tests. An explicit empty window
    // makes "fetch is unavailable" deterministic in CI and in browsers.
    window: {},
    worldBankApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-16T12:00:00.000Z'
  };
  if (opts.fetch === undefined) {
    env.fetch = () => Promise.resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          let served = false;
          return {
            read() {
              if (served) return Promise.resolve({ done: true, value: undefined });
              served = true;
              const bytes = new TextEncoder().encode(opts.payload || DEFAULT_PAYLOAD);
              return Promise.resolve({ done: false, value: bytes });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  }
  return env;
}

test('ensureCard: creates the stateless world indicator card with selects and buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'worldbank-card');
  assert.strictEqual(made.byId['worldbank-card'], card);
  assert.ok(made.byId['worldbank-country'], 'the country select must exist');
  assert.strictEqual(made.byId['worldbank-country'].getAttribute('aria-label'), 'Country');
  assert.ok(made.byId['worldbank-indicator'], 'the indicator select must exist');
  assert.strictEqual(made.byId['worldbank-indicator'].getAttribute('aria-label'), 'Indicator');
  assert.ok(made.byId['worldbank-show'], 'the show button must exist');
  assert.strictEqual(made.byId['worldbank-show'].getAttribute('type'), 'submit');
  assert.ok(made.byId['worldbank-clear'], 'the clear button must exist');
  const heading = made.byId['worldbank-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
});

test('ensureCard: populates both selects from the pinned whitelists', () => {
  const made = makeDoc([]);
  ui.ensureCard(made.doc);
  const countryOptions = made.byId['worldbank-country'].children
    .filter((child) => child.tagName === 'OPTION')
    .map((child) => child.getAttribute('value'));
  assert.deepEqual(countryOptions, logic.countries.map((c) => c.code));
  const indicatorOptions = made.byId['worldbank-indicator'].children
    .filter((child) => child.tagName === 'OPTION')
    .map((child) => child.getAttribute('value'));
  assert.deepEqual(indicatorOptions, logic.indicators.map((i) => i.code));
});

test('ensureCard: inserts after the dev joke card anchor when present', () => {
  const made = makeDoc([]);
  const chuck = made.doc.createElement('aside');
  chuck.id = 'chuck-card';
  made.doc.body.appendChild(chuck);
  ui.ensureCard(made.doc);
  const siblings = made.doc.body.children;
  const worldBankIndex = siblings.findIndex((c) => c.id === 'worldbank-card');
  assert.strictEqual(worldBankIndex, 1);
});

test('onShow: renders the indicator series and the honest status line', async () => {
  const made = makeDoc([]);
  const handle = ui.attachWorldBankUi(makeEnv(made.doc));
  made.byId['worldbank-country'].value = 'IND';
  made.byId['worldbank-indicator'].value = 'SP.POP.TOTL';
  await handle.onShow();
  const texts = made.byId['worldbank-result'].children.map((c) => c.textContent);
  assert.strictEqual(made.byId['worldbank-result'].children.length, HAPPY_CHILDREN);
  assert.ok(texts.some((t) => t.indexOf('India · Population, total') === 0));
  assert.ok(texts.some((t) => t === '2023: 1,438,069,596'));
  assert.ok(texts.some((t) => t === '2022: 1,425,423,212'));
  assert.ok(texts.some((t) => t.indexOf('World Bank open data API') !== -1));
  assert.match(made.byId['worldbank-status'].textContent, /nothing saved/);
});

test('onShow: refuses an off-whitelist selection without calling fetch', async () => {
  const made = makeDoc([]);
  let fetchCalls = 0;
  const env = makeEnv(made.doc);
  env.fetch = () => { fetchCalls += 1; return Promise.resolve({ ok: true, status: 200, body: null }); };
  const handle = ui.attachWorldBankUi(env);
  made.byId['worldbank-country'].value = 'FOO; DROP';
  made.byId['worldbank-indicator'].value = 'SP.POP.TOTL';
  await handle.onShow();
  assert.strictEqual(fetchCalls, 0);
  assert.match(made.byId['worldbank-status'].textContent, /Choose a country and an indicator/);
});

test('onShow: reports a no-data window honestly', async () => {
  const made = makeDoc([]);
  const emptyEnvelope = JSON.stringify([
    { page: 1, pages: 1, per_page: 6, total: 0, sourceid: '2', lastupdated: '2026-11-11' },
    []
  ]);
  const env = makeEnv(made.doc, { payload: emptyEnvelope });
  const handle = ui.attachWorldBankUi(env);
  made.byId['worldbank-country'].value = 'WLD';
  made.byId['worldbank-indicator'].value = 'SP.DYN.LE00.IN';
  await handle.onShow();
  const texts = made.byId['worldbank-result'].children.map((c) => c.textContent);
  assert.ok(texts.some((t) => t.indexOf('No data was reported for 2021-2026') !== -1));
});

test('onShow: surfaces the friendly error and clears the old result', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc);
  env.fetch = () => Promise.resolve({ ok: false, status: 503, body: null });
  const handle = ui.attachWorldBankUi(env);
  made.byId['worldbank-country'].value = 'IND';
  made.byId['worldbank-indicator'].value = 'SP.POP.TOTL';
  await handle.onShow();
  assert.match(made.byId['worldbank-status'].textContent, /server problem/);
  assert.strictEqual(made.byId['worldbank-result'].children.length, 0);
});

test('onShow: reports a missing fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const env = makeEnv(made.doc, { fetch: null });
  const handle = ui.attachWorldBankUi(env);
  made.byId['worldbank-country'].value = 'IND';
  made.byId['worldbank-indicator'].value = 'SP.POP.TOTL';
  await handle.onShow();
  assert.match(made.byId['worldbank-status'].textContent, /fetch is unavailable/);
});

test('onShow: guards against concurrent submissions', async () => {
  const made = makeDoc([]);
  let fetchCalls = 0;
  const env = makeEnv(made.doc);
  env.fetch = () => new Promise((resolve) => {
    fetchCalls += 1;
    resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          return { read: () => Promise.resolve({ done: true, value: undefined }) };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  });
  const handle = ui.attachWorldBankUi(env);
  made.byId['worldbank-country'].value = 'IND';
  made.byId['worldbank-indicator'].value = 'SP.POP.TOTL';
  const first = handle.onShow();
  const second = handle.onShow();
  await Promise.all([first, second]);
  assert.strictEqual(fetchCalls, 1);
});

test('onClear: empties the view and keeps the card stateless', async () => {
  const made = makeDoc([]);
  const handle = ui.attachWorldBankUi(makeEnv(made.doc));
  made.byId['worldbank-country'].value = 'IND';
  made.byId['worldbank-indicator'].value = 'SP.POP.TOTL';
  await handle.onShow();
  await handle.onClear();
  assert.strictEqual(made.byId['worldbank-result'].children.length, 0);
  assert.match(made.byId['worldbank-status'].textContent, /Cleared/);
});
