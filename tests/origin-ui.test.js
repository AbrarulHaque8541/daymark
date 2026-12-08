'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../origin-ui.js');
}
if (!ui) ui = globalThis.DaymarkOriginUi;

let logic;
if (typeof require === 'function') {
  logic = require('../origin-logic.js');
}
if (!logic) logic = globalThis.DaymarkOrigin;

const fs = require('node:fs');
const path = require('node:path');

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
    normalizesName: logic.normalizesName,
    fetchesOrigin: logic.fetchesOrigin,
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
    originApi: opts.api || stubApi(),
    fetch: opts.fetch,
    now: () => '2026-12-08T12:00:00.000Z'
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
              const text = opts.payload || '{"name":"arun","count":160267,"country":[{"country_id":"IN","probability":0.586851}]}';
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

test('ensureCard: creates the stateless origin card with a labelled input', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'origin-card');
  assert.strictEqual(made.byId['origin-card'], card);
  const input = made.byId['origin-name'];
  assert.ok(input, 'the name input must exist');
  assert.strictEqual(input.getAttribute('maxlength'), '40');
  const heading = made.byId['origin-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
});

test('ensureCard: inserts after the card-draw card anchor when present', () => {
  const cardDraw = makeDoc([]).doc.createElement('aside');
  cardDraw.id = 'card-draw-card';
  const made = makeDoc([cardDraw]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(cardDraw.parentNode.children.indexOf(card), 1, 'origin card must follow the card-draw card');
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

test('attachOriginUi: requires a document', () => {
  assert.throws(() => ui.attachOriginUi({}), /requires a document/);
});

test('attachOriginUi: a clean lookup renders sorted countries, count and source lines', async () => {
  const made = makeDoc([]);
  const handle = ui.attachOriginUi(makeEnv(made.doc));
  made.byId['origin-name'].value = '  Arun  ';
  await handle.onCheck();
  const result = made.byId['origin-result'];
  const texts = result.children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('Name: arun') !== -1);
  assert.ok(texts.indexOf('1. IN, 58.7% likely') !== -1);
  assert.ok(texts.indexOf('160267 records') !== -1);
  assert.ok(texts.indexOf('nationalize.io') !== -1);
  assert.ok(/Updated · 2026-12-08 12:00 UTC · nothing saved on this device/.test(made.byId['origin-status'].textContent));
  assert.ok(/is-success/.test(made.byId['origin-status'].className));
});

test('attachOriginUi: an empty prediction renders the honest fallback line', async () => {
  const made = makeDoc([]);
  const handle = ui.attachOriginUi(makeEnv(made.doc, { payload: '{"name":"xqzvw","count":3,"country":[]}' }));
  made.byId['origin-name'].value = 'xqzvw';
  await handle.onCheck();
  const texts = made.byId['origin-result'].children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('No country prediction yet') !== -1);
  assert.ok(texts.indexOf('3 records') !== -1);
});

test('attachOriginUi: an empty or junk name is refused before fetch', async () => {
  let fetchCalls = 0;
  const made = makeDoc([]);
  const handle = ui.attachOriginUi(makeEnv(made.doc, { fetch: () => { fetchCalls += 1; return Promise.resolve({ ok: true }); } }));
  made.byId['origin-name'].value = '   ';
  await handle.onCheck();
  assert.strictEqual(fetchCalls, 0, 'no fetch may happen for a junk name');
  assert.ok(/Enter a name made of letters/.test(made.byId['origin-status'].textContent));
});

test('attachOriginUi: API failures surface a friendly status', async () => {
  const made = makeDoc([]);
  const failing = stubApi();
  failing.fetchesOrigin = () => Promise.reject(new Error('HTTP 429'));
  const handle = ui.attachOriginUi(makeEnv(made.doc, { api: failing, fetch: () => Promise.resolve({ ok: true }) }));
  made.byId['origin-name'].value = 'Arun';
  await handle.onCheck();
  assert.ok(/limited this request/.test(made.byId['origin-status'].textContent));
  assert.strictEqual(made.byId['origin-result'].children.length, 0, 'a failed lookup must clear stale results');
});

test('attachOriginUi: a missing fetch surfaces the browser message', async () => {
  const made = makeDoc([]);
  const handle = ui.attachOriginUi(makeEnv(made.doc, { fetch: null }));
  made.byId['origin-name'].value = 'Arun';
  await handle.onCheck();
  assert.ok(/fetch is unavailable/.test(made.byId['origin-status'].textContent));
});

test('attachOriginUi: busy guard ignores a second concurrent check', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesOrigin = () => gate.then(() => logic.parsesOrigin({ name: 'arun', count: 1, country: [{ country_id: 'IN', probability: 0.5 }] }));
  const handle = ui.attachOriginUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }) }));
  made.byId['origin-name'].value = 'Arun';
  const first = handle.onCheck();
  await handle.onCheck(); // must be ignored while the first is in flight
  release();
  await first;
  const result = made.byId['origin-result'];
  assert.strictEqual(result.children.length, 4, 'only one render may land');
});

test('attachOriginUi: Clear empties the result and explains itself', async () => {
  const made = makeDoc([]);
  const handle = ui.attachOriginUi(makeEnv(made.doc));
  made.byId['origin-name'].value = 'Arun';
  await handle.onCheck();
  handle.onClear();
  assert.strictEqual(made.byId['origin-result'].children.length, 0);
  assert.ok(/Cleared/.test(made.byId['origin-status'].textContent));
});

test('attachOriginUi: the check button is disabled while busy', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesOrigin = () => gate.then(() => logic.parsesOrigin({ name: 'arun', count: 1, country: [{ country_id: 'IN', probability: 0.5 }] }));
  const handle = ui.attachOriginUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }) }));
  made.byId['origin-name'].value = 'Arun';
  const pending = handle.onCheck();
  assert.strictEqual(made.byId['origin-check'].disabled, true, 'the check button must be disabled while busy');
  release();
  await pending;
  assert.strictEqual(made.byId['origin-check'].disabled, false);
});

test('attachOriginUi: truncation is disclosed in the card', async () => {
  const made = makeDoc([]);
  const handle = ui.attachOriginUi(makeEnv(made.doc, { payload: '{"name":"' + 'n'.repeat(60) + '","count":1,"country":[]}' }));
  made.byId['origin-name'].value = 'nnnn';
  await handle.onCheck();
  const texts = made.byId['origin-result'].children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('shortened to fit') !== -1);
});

test('the card source stays clean: no timers, no storage, no saved state', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'origin-ui.js'), 'utf8');
  assert.ok(source.indexOf('setTimeout') === -1, 'no timers are allowed in this card');
  assert.ok(source.indexOf('setInterval') === -1, 'no polling is allowed in this card');
  assert.ok(source.indexOf('localStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('sessionStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('FULL_CONTENT_FROM_') === -1, 'no placeholder content is allowed');
  assert.ok(source.indexOf('TODO:') === -1, 'no TODOs are allowed');
});
