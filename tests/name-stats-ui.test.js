'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../name-stats-ui.js');
}
if (!ui) ui = globalThis.DaymarkNameStatsUi;

let logic;
if (typeof require === 'function') {
  logic = require('../name-stats-logic.js');
}
if (!logic) logic = globalThis.DaymarkNameStats;

const fs = require('node:fs');
const path = require('node:path');

function makeDoc(bodyChildren) {
  const byId = Object.create(null);
  const created = [];
  function makeNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      className: '',
      attributes: Object.create(null),
      listeners: Object.create(null),
      disabled: false,
      value: '',
      id: '',
      classList: {
        toggle(name, force) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          const index = classes.indexOf(name);
          const shouldHave = force === undefined ? index === -1 : !!force;
          if (shouldHave && index === -1) classes.push(name);
          if (!shouldHave && index !== -1) classes.splice(index, 1);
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
    created.push(node);
    return node;
  }
  const doc = {
    getElementById(id) { return byId[id] || null; },
    createElement(tag) {
      const node = makeNode(tag);
      if (node.tagName === 'ASIDE' || node.tagName === 'H2' || node.tagName === 'P'
        || node.tagName === 'FORM' || node.tagName === 'LABEL' || node.tagName === 'INPUT'
        || node.tagName === 'BUTTON' || node.tagName === 'DIV') {
        // register ids at set time via a proxy-ish approach below
      }
      return node;
    },
    addEventListener() {},
    body: makeNode('body')
  };
  // intercept id assignment by re-defining on created nodes
  created.forEach(() => {});
  const originalCreate = doc.createElement;
  doc.createElement = function (tag) {
    const node = originalCreate(tag);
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
  };
  (bodyChildren || []).forEach((child) => doc.body.appendChild(child));
  return { doc: doc, byId: byId };
}

function stubApi() {
  return {
    normalizesName: logic.normalizesName,
    fetchesNameStats: logic.fetchesNameStats,
    classifiesError: logic.classifiesError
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
    nameStatsApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-06T12:00:00.000Z'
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
              const text = opts.payload || '{"name":"arun","count":5823,"age":41}';
              const bytes = [];
              for (let i = 0; i < text.length; i += 1) bytes.push(text.charCodeAt(i) & 0xff);
              return Promise.resolve({ done: false, value: new Uint8Array(bytes) });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  }
  return env;
}

test('ensureCard: creates the stateless name card with a labelled input', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'name-card');
  assert.strictEqual(made.byId['name-card'], card);
  const input = made.byId['name-stats-name'];
  assert.ok(input, 'the name input must exist');
  assert.strictEqual(input.getAttribute('maxlength'), '60');
  const label = made.byId['name-heading'];
  assert.ok(label, 'the heading must exist for aria-labelledby');
});

test('ensureCard: inserts after the art card anchor when present', () => {
  const art = makeDoc([]).doc.createElement('aside');
  art.id = 'art-card';
  const made = makeDoc([art]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(art.parentNode.children.indexOf(card), 1, 'name card must follow the art card');
});

test('ensureCard: falls back to the weather card anchor', () => {
  const weather = makeDoc([]).doc.createElement('aside');
  weather.id = 'weather-card';
  const made = makeDoc([weather]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(weather.parentNode.children.indexOf(card), 1);
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
});

test('attachNameStatsUi: requires a document', () => {
  assert.throws(() => ui.attachNameStatsUi({}), /requires a document/);
});

test('attachNameStatsUi: a clean lookup renders age, count and source lines', async () => {
  const made = makeDoc([]);
  const handle = ui.attachNameStatsUi(makeEnv(made.doc));
  made.byId['name-stats-name'].value = '  Arun  ';
  await handle.onCheck();
  const result = made.byId['name-result'];
  const texts = result.children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('Name: arun') !== -1);
  assert.ok(texts.indexOf('Estimated median age: 41 years') !== -1);
  assert.ok(texts.indexOf('5823 records') !== -1);
  assert.ok(texts.indexOf('agify.io') !== -1);
  assert.ok(/Updated · 2026-12-06 12:00 UTC · nothing saved on this device/.test(made.byId['name-status'].textContent));
  assert.ok(/is-success/.test(made.byId['name-status'].className));
});

test('attachNameStatsUi: an unknown age renders the honest fallback line', async () => {
  const made = makeDoc([]);
  const handle = ui.attachNameStatsUi(makeEnv(made.doc, { payload: '{"name":"xqzvw","count":12,"age":null}' }));
  made.byId['name-stats-name'].value = 'xqzvw';
  await handle.onCheck();
  const texts = made.byId['name-result'].children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('No age estimate yet') !== -1);
  assert.ok(texts.indexOf('12 records') !== -1);
});

test('attachNameStatsUi: an empty or junk name is refused before fetch', async () => {
  let fetchCalls = 0;
  const made = makeDoc([]);
  const handle = ui.attachNameStatsUi(makeEnv(made.doc, { fetch: () => { fetchCalls += 1; return Promise.resolve({ ok: true }); } }));
  made.byId['name-stats-name'].value = '   ';
  await handle.onCheck();
  assert.strictEqual(fetchCalls, 0, 'no fetch may happen for a junk name');
  assert.ok(/Enter a name made of letters/.test(made.byId['name-status'].textContent));
});

test('attachNameStatsUi: API failures surface a friendly status', async () => {
  const made = makeDoc([]);
  const failing = stubApi();
  failing.fetchesNameStats = () => Promise.reject(new Error('HTTP 429'));
  const handle = ui.attachNameStatsUi(makeEnv(made.doc, { api: failing, fetch: () => Promise.resolve({ ok: true }) }));
  made.byId['name-stats-name'].value = 'Arun';
  await handle.onCheck();
  assert.ok(/limited this request/.test(made.byId['name-status'].textContent));
});

test('attachNameStatsUi: a missing fetch surfaces the browser message', async () => {
  const made = makeDoc([]);
  const handle = ui.attachNameStatsUi(makeEnv(made.doc, { fetch: null }));
  made.byId['name-stats-name'].value = 'Arun';
  await handle.onCheck();
  assert.ok(/fetch is unavailable/.test(made.byId['name-status'].textContent));
});

test('attachNameStatsUi: busy guard ignores a second concurrent check', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesNameStats = () => gate.then(() => logic.parsesNameStats({ name: 'arun', count: 1, age: 41 }));
  const handle = ui.attachNameStatsUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }) }));
  made.byId['name-stats-name'].value = 'Arun';
  const first = handle.onCheck();
  await handle.onCheck(); // must be ignored while the first is in flight
  release();
  await first;
  const result = made.byId['name-result'];
  assert.strictEqual(result.children.length, 4, 'only one render may land');
});

test('attachNameStatsUi: Clear empties the result and explains itself', async () => {
  const made = makeDoc([]);
  const handle = ui.attachNameStatsUi(makeEnv(made.doc));
  made.byId['name-stats-name'].value = 'Arun';
  await handle.onCheck();
  handle.onClear();
  assert.strictEqual(made.byId['name-result'].children.length, 0);
  assert.ok(/Cleared/.test(made.byId['name-status'].textContent));
});

test('attachNameStatsUi: the check button is disabled while busy', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesNameStats = () => gate.then(() => logic.parsesNameStats({ name: 'arun', count: 1, age: 41 }));
  const handle = ui.attachNameStatsUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }) }));
  made.byId['name-stats-name'].value = 'Arun';
  const pending = handle.onCheck();
  assert.strictEqual(made.byId['name-check'].disabled, true, 'the check button must be disabled while busy');
  release();
  await pending;
  assert.strictEqual(made.byId['name-check'].disabled, false);
});

test('attachNameStatsUi: truncation is disclosed in the card', async () => {
  const made = makeDoc([]);
  const handle = ui.attachNameStatsUi(makeEnv(made.doc, { payload: '{"name":"' + 'n'.repeat(80) + '","count":1,"age":30}' }));
  made.byId['name-stats-name'].value = 'nnnn';
  await handle.onCheck();
  const texts = made.byId['name-result'].children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('shortened to fit') !== -1);
});

test('the card source stays clean: no timers, no storage, no saved state', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'name-stats-ui.js'), 'utf8');
  assert.ok(source.indexOf('setTimeout') === -1, 'no timers are allowed in this card');
  assert.ok(source.indexOf('setInterval') === -1, 'no polling is allowed in this card');
  assert.ok(source.indexOf('localStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('sessionStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('FULL_CONTENT_FROM_') === -1, 'no placeholder content is allowed');
  assert.ok(source.indexOf('TODO:') === -1, 'no TODOs are allowed');
});
