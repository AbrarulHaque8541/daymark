'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../asteroid-ui.js');
}
if (!ui) ui = globalThis.DaymarkAsteroidUi;

let logic;
if (typeof require === 'function') {
  logic = require('../asteroid-logic.js');
}
if (!logic) logic = globalThis.DaymarkAsteroid;

const fs = require('node:fs');
const path = require('node:path');

// The default fixture renders 12 result children for two records (4 lines
// + 1 brightness line each, plus the source link) and 1 extra omitted note.
const HAPPY_CHILDREN = 11;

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

function stubApi() {
  return {
    defaultDistanceChoice: '0.05',
    docUrl: 'https://ssd-api.jpl.nasa.gov/doc/cad.html',
    fetchesCloseApproaches: (fetch, choice) => logic.fetchesCloseApproaches(fetch, choice),
    classifiesError: logic.classifiesError
  };
}

function stubFetch(payloadText, ok, status) {
  const text = payloadText === undefined ? JSON.stringify(FIXTURE_PAYLOAD) : payloadText;
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) bytes.push(text.charCodeAt(i) & 0xff);
  const chunk = new Uint8Array(bytes);
  let served = false;
  return function stubbedFetch() {
    return Promise.resolve({
      ok: ok === undefined ? true : ok,
      status: status === undefined ? 200 : status,
      body: {
        getReader() {
          return {
            read() {
              if (served) return Promise.resolve({ done: true, value: undefined });
              served = true;
              return Promise.resolve({ done: false, value: chunk });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  };
}

const FIXTURE_PAYLOAD = {
  signature: { source: 'NASA/JPL SBDB Close Approach Data API', version: '1.5' },
  count: 2,
  fields: ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f', 'h'],
  data: [
    ['2026 XB', '4', '2461376.191227', '2026-Dec-01 16:35', '0.0278', '0.027', '0.028', '4.92', '4.10', '+/-01:23', '21.4'],
    ['2025 PN7', '9', '2461384.383333', '2026-Dec-09 09:12', '0.05', '0.04', '0.06', '2.4', '1.9', '+/-02:00', '']
  ]
};

function makeEnv(doc, options) {
  const opts = options || {};
  const env = {
    document: doc,
    window: {},
    asteroidApi: opts.api === undefined ? stubApi() : opts.api,
    now: () => '2026-12-11T06:00:00.000Z',
    fetch: opts.fetch === undefined ? stubFetch() : opts.fetch
  };
  if (opts.fetch === null) env.fetch = null;
  return env;
}

test('ensureCard injects the labelled form, select, buttons, status and result host', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'asteroid-card');
  assert.strictEqual(made.byId['asteroid-heading'].textContent, 'Asteroid close approach glance');
  assert.ok(made.byId['asteroid-description'].textContent.indexOf('no API key') !== -1);
  const select = made.byId['asteroid-dist'];
  assert.ok(select, 'the distance select must exist');
  assert.strictEqual(select.children.length, 3);
  assert.strictEqual(select.children[0].attributes.value, '0.05');
  assert.ok(made.byId['asteroid-check'].getAttribute('aria-label').length > 0);
  assert.ok(made.byId['asteroid-clear'].getAttribute('aria-label').length > 0);
});

test('ensureCard is idempotent and reuses an existing card', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
});

test('onCheck renders the ranked close-approach list from the real logic', async () => {
  const made = makeDoc([]);
  const handle = ui.attachAsteroidUi(makeEnv(made.doc));
  await handle.onCheck();
  const result = made.byId['asteroid-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const texts = result.children.map((child) => child._text);
  assert.ok(texts.some((t) => t.indexOf('2026 XB') !== -1));
  assert.ok(texts.some((t) => t.indexOf('2026-Dec-01 16:35 UTC') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Miss distance: 0.0278 AU') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Relative velocity: 4.9 km/s') !== -1));
  assert.ok(texts.some((t) => t.indexOf('Brightness (H): 21.4') !== -1));
  const status = made.byId['asteroid-status'];
  assert.ok(status._text.indexOf('nothing saved') !== -1);
});

test('onCheck respects the selected distance window', async () => {
  const made = makeDoc([]);
  const seen = [];
  const api = stubApi();
  api.fetchesCloseApproaches = (fetch, choice) => { seen.push(choice); return logic.fetchesCloseApproaches(fetch, choice); };
  const handle = ui.attachAsteroidUi(makeEnv(made.doc, { api: api }));
  made.byId['asteroid-dist'].value = '0.2';
  await handle.onCheck();
  assert.deepStrictEqual(seen, ['0.2']);
});

test('onCheck falls back to the default window when no select value exists', async () => {
  const made = makeDoc([]);
  const seen = [];
  const api = stubApi();
  api.fetchesCloseApproaches = (fetch, choice) => { seen.push(choice); return logic.fetchesCloseApproaches(fetch, choice); };
  const handle = ui.attachAsteroidUi(makeEnv(made.doc, { api: api }));
  made.byId['asteroid-dist'].value = '';
  await handle.onCheck();
  assert.deepStrictEqual(seen, ['0.05']);
});

test('onCheck reports an HTTP failure honestly and clears the result', async () => {
  const made = makeDoc([]);
  const handle = ui.attachAsteroidUi(makeEnv(made.doc, { fetch: stubFetch('{}', false, 429) }));
  await handle.onCheck();
  const status = made.byId['asteroid-status'];
  assert.ok(status._text.indexOf('limited this request') !== -1);
  assert.strictEqual(made.byId['asteroid-result'].children.length, 0);
});

test('onCheck reports an unavailable fetch instead of reaching the network', async () => {
  const made = makeDoc([]);
  const handle = ui.attachAsteroidUi(makeEnv(made.doc, { fetch: null }));
  await handle.onCheck();
  const status = made.byId['asteroid-status'];
  assert.ok(status._text.indexOf('fetch is unavailable') !== -1);
  assert.strictEqual(made.byId['asteroid-result'].children.length, 0);
});

test('onCheck is guarded against concurrent submissions', async () => {
  const made = makeDoc([]);
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const api = stubApi();
  api.fetchesCloseApproaches = () => {
    calls += 1;
    return gate.then(() => logic.parsesCloseApproaches(FIXTURE_PAYLOAD, '0.05'));
  };
  const handle = ui.attachAsteroidUi(makeEnv(made.doc, { api: api }));
  const first = handle.onCheck();
  await handle.onCheck();
  release();
  await first;
  assert.strictEqual(calls, 1);
});

test('onClear empties the view and the clear button reports the empty state', async () => {
  const made = makeDoc([]);
  const handle = ui.attachAsteroidUi(makeEnv(made.doc));
  await handle.onCheck();
  await handle.onClear();
  assert.strictEqual(made.byId['asteroid-result'].children.length, 0);
  assert.ok(made.byId['asteroid-status']._text.indexOf('Cleared') !== -1);
});

test('detach resets the busy state', async () => {
  const made = makeDoc([]);
  const handle = ui.attachAsteroidUi(makeEnv(made.doc));
  handle.detach();
  assert.strictEqual(made.byId['asteroid-check'].disabled, false);
});

test('the card injects itself after the newest glance card when one exists', () => {
  const anchor = makeDoc([]).doc.createElement('aside');
  anchor.id = 'rnm-card';
  const made = makeDoc([anchor]);
  ui.ensureCard(made.doc);
  const card = made.byId['asteroid-card'];
  assert.strictEqual(card.parentNode, made.doc.body);
  const index = made.doc.body.children.indexOf(anchor);
  assert.strictEqual(made.doc.body.children[index + 1], card);
});

test('the asteroid modules never persist anything on the device', () => {
  const rootDir = path.join(__dirname, '..');
  const uiSource = fs.readFileSync(path.join(rootDir, 'asteroid-ui.js'), 'utf8');
  const logicSource = fs.readFileSync(path.join(rootDir, 'asteroid-logic.js'), 'utf8');
  for (const source of [uiSource, logicSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the asteroid modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the asteroid modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the asteroid modules');
  }
});
