'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../elevation-ui.js');
}
if (!ui) ui = globalThis.DaymarkElevationUi;

const GOOD_RECORD = {
  elevation: 33.0,
  text: '33 m above sea level',
  city: 'Kanyakumari',
  url: 'https://api.open-meteo.com/v1/elevation?latitude=8.0883&longitude=77.5385'
};

function makeNode(tag) {
  const node = {
    tagName: tag,
    children: [],
    attributes: {},
    listeners: {},
    textContent: '',
    disabled: false,
    value: '',
    className: '',
    classList: {
      toggle(name, force) {
        const classes = String(node.className || '').split(' ').filter(Boolean);
        const has = classes.indexOf(name) !== -1;
        const want = force === undefined ? !has : force;
        if (want && !has) classes.push(name);
        if (!want && has) classes.splice(classes.indexOf(name), 1);
        node.className = classes.join(' ');
        return want;
      }
    },
    appendChild(child) {
      node.children.push(child);
      return child;
    },
    setAttribute(name, value) { node.attributes[name] = String(value); },
    getAttribute(name) { return node.attributes[name]; },
    addEventListener(kind, fn) { node.listeners[kind] = fn; },
    removeChild(child) {
      const i = node.children.indexOf(child);
      if (i !== -1) node.children.splice(i, 1);
    },
    insertBefore(newNode, reference) {
      const i = reference ? node.children.indexOf(reference) : -1;
      if (i === -1) node.children.push(newNode);
      else node.children.splice(i, 0, newNode);
      return newNode;
    }
  };
  Object.defineProperty(node, 'firstChild', {
    get() { return node.children.length ? node.children[0] : null; }
  });
  return node;
}

function fakeDoc(existingIds) {
  const byId = {};
  Object.keys(existingIds || {}).forEach((id) => { byId[id] = existingIds[id]; });
  return {
    body: makeNode('body'),
    createElement(tag) {
      const node = makeNode(tag);
      Object.defineProperty(node, 'id', {
        get() { return node.attributes.id || ''; },
        set(value) { node.attributes.id = String(value); byId[String(value)] = node; }
      });
      return node;
    },
    getElementById(id) { return byId[id] || null; },
    register(node) { byId[node.id] = node; return node; },
    _byId: byId
  };
}

function stubApi() {
  return {
    fetchesElevation: async (fetch, cityKey) => Object.assign({}, GOOD_RECORD, { city: cityKey === 'delhi' ? 'Delhi' : GOOD_RECORD.city }),
    classifiesError: () => null
  };
}

function baseDoc() {
  const doc = fakeDoc({});
  // root.DaymarkElevation feeds the city select; stub it for determinism.
  const saved = globalThis.DaymarkElevation;
  globalThis.DaymarkElevation = {
    cities: {
      kanyakumari: { label: 'Kanyakumari', latitude: 8.0883, longitude: 77.5385 },
      delhi: { label: 'Delhi', latitude: 28.6139, longitude: 77.2090 }
    },
    defaultCity: 'kanyakumari'
  };
  doc._restoreElevation = () => { globalThis.DaymarkElevation = saved; };
  return doc;
}

test('ensureCard builds the elevation card with heading, description, city select, actions, status and result', () => {
  const doc = baseDoc();
  try {
    const card = ui.ensureCard(doc);
    assert.strictEqual(card.id, 'elevation-card');
    assert.strictEqual(card.getAttribute('aria-labelledby'), 'elevation-heading');
    assert.strictEqual(card.getAttribute('aria-describedby'), 'elevation-description');
    const texts = [];
    (function walk(n) { (n.children || []).forEach((c) => { texts.push(c.textContent); walk(c); }); })(card);
    assert.ok(texts.indexOf('Elevation') !== -1);
    assert.ok(texts.some((t) => t.indexOf('Open-Meteo') !== -1));
    const select = doc.getElementById('elevation-city');
    assert.ok(select, 'city select exists');
    assert.strictEqual(select.getAttribute('aria-label'), 'Place for the elevation reading');
    assert.strictEqual(select.children.length, 2, 'one option per listed city');
    assert.strictEqual(select.children[0].textContent, 'Kanyakumari');
    assert.strictEqual(select.children[0].getAttribute('value'), 'kanyakumari');
    assert.strictEqual(select.children[1].textContent, 'Delhi');
    assert.strictEqual(select.value, 'kanyakumari', 'default city is preselected');
  } finally { doc._restoreElevation(); }
});

test('ensureCard is idempotent: a second call returns the same card', () => {
  const doc = baseDoc();
  try {
    const first = ui.ensureCard(doc);
    const second = ui.ensureCard(doc);
    assert.strictEqual(first, second);
  } finally { doc._restoreElevation(); }
});

test('ensureCard appends to body when no anchor card exists', () => {
  const doc = baseDoc();
  try {
    const card = ui.ensureCard(doc);
    assert.strictEqual(doc.body.children.indexOf(card), 0);
  } finally { doc._restoreElevation(); }
});

test('ensureCard inserts after the newest anchor card when present', () => {
  const doc = baseDoc();
  try {
    const anchor = makeNode('aside');
    anchor.id = 'launch-card';
    const parent = makeNode('div');
    parent.appendChild(anchor);
    doc.getElementById = (id) => (id === 'launch-card' ? anchor : null);
    doc.getElementById('launch-card').parentNode = parent;
    const card = ui.ensureCard(doc);
    assert.strictEqual(parent.children[1], card);
  } finally { doc._restoreElevation(); }
});

test('attachElevationUi requires a document', () => {
  assert.throws(() => ui.attachElevationUi({ document: null }), /requires a document/);
});

test('attachElevationUi reports the unavailable module path honestly', async () => {
  const doc = baseDoc();
  try {
    const handle = ui.attachElevationUi({ document: doc, elevationApi: null, fetch: async () => { throw new Error('should not be called'); } });
    await handle.onCheck();
    assert.strictEqual(doc.getElementById('elevation-status').textContent, 'The elevation glance is unavailable in this environment.');
  } finally { doc._restoreElevation(); }
});

test('attachElevationUi reports an unavailable fetch honestly', async () => {
  const doc = baseDoc();
  try {
    const handle = ui.attachElevationUi({ document: doc, window: {}, elevationApi: stubApi(), fetch: null });
    await handle.onCheck();
    assert.strictEqual(doc.getElementById('elevation-status').textContent, 'Could not check: fetch is unavailable in this browser.');
  } finally { doc._restoreElevation(); }
});

test('onCheck passes the selected city and renders the place and reading', async () => {
  const doc = baseDoc();
  try {
    let seenCity = null;
    const spyApi = {
      fetchesElevation: async (fetch, cityKey) => { seenCity = cityKey; return GOOD_RECORD; },
      classifiesError: () => null
    };
    const handle = ui.attachElevationUi({ document: doc, elevationApi: spyApi, fetch: async () => ({}) });
    await handle.onCheck();
    assert.strictEqual(seenCity, 'kanyakumari');
    const result = doc.getElementById('elevation-result');
    assert.strictEqual(String(doc.getElementById('elevation-status').className).indexOf('is-success') !== -1, true);
    assert.ok(doc.getElementById('elevation-status').textContent.indexOf('nothing saved on this device') !== -1);
    const texts = [];
    (function walk(n) { (n.children || []).forEach((c) => { texts.push(c.textContent); walk(c); }); })(result);
    assert.ok(texts.some((t) => t === 'Kanyakumari'));
    assert.ok(texts.some((t) => t === '33 m above sea level'));

    doc.getElementById('elevation-city').value = 'delhi';
    await handle.onCheck();
    assert.strictEqual(seenCity, 'delhi');
  } finally { doc._restoreElevation(); }
});

test('onCheck shows a friendly classified error and clears the result', async () => {
  const doc = baseDoc();
  try {
    const failingApi = {
      fetchesElevation: async () => { throw new Error('HTTP 503'); },
      classifiesError: (error) => 'The elevation endpoint had a server problem. Try again in a moment.'
    };
    const handle = ui.attachElevationUi({ document: doc, elevationApi: failingApi, fetch: async () => ({}) });
    await handle.onCheck();
    assert.strictEqual(doc.getElementById('elevation-status').textContent, 'The elevation endpoint had a server problem. Try again in a moment.');
    assert.strictEqual(doc.getElementById('elevation-result').children.length, 0);
  } finally { doc._restoreElevation(); }
});

test('onCheck falls back to the raw error message when classification declines', async () => {
  const doc = baseDoc();
  try {
    const failingApi = {
      fetchesElevation: async () => { throw new Error('mystery failure'); },
      classifiesError: () => null
    };
    const handle = ui.attachElevationUi({ document: doc, elevationApi: failingApi, fetch: async () => ({}) });
    await handle.onCheck();
    assert.strictEqual(doc.getElementById('elevation-status').textContent, 'Could not check: mystery failure');
  } finally { doc._restoreElevation(); }
});

test('the busy guard blocks re-entrant checks and restores the button', async () => {
  const doc = baseDoc();
  try {
    let release = null;
    const slowApi = { fetchesElevation: () => new Promise((resolve) => { release = resolve; }), classifiesError: () => null };
    const handle = ui.attachElevationUi({ document: doc, elevationApi: slowApi, fetch: async () => ({}) });
    const first = handle.onCheck();
    const check = doc.getElementById('elevation-check');
    assert.strictEqual(check.disabled, true);
    assert.strictEqual(check.getAttribute('aria-busy'), 'true');
    const second = handle.onCheck();
    release(GOOD_RECORD);
    await Promise.all([first, second]);
    assert.strictEqual(check.disabled, false);
    assert.strictEqual(check.getAttribute('aria-busy'), 'false');
  } finally { doc._restoreElevation(); }
});

test('onClear empties the result and asks for a new check', async () => {
  const doc = baseDoc();
  try {
    const handle = ui.attachElevationUi({ document: doc, elevationApi: stubApi(), fetch: async () => ({}) });
    await handle.onCheck();
    handle.onClear();
    assert.strictEqual(doc.getElementById('elevation-result').children.length, 0);
    assert.ok(doc.getElementById('elevation-status').textContent.indexOf('Cleared') === 0);
  } finally { doc._restoreElevation(); }
});

test('check and clear buttons are wired to click listeners with preventDefault', async () => {
  const doc = baseDoc();
  try {
    ui.attachElevationUi({ document: doc, elevationApi: stubApi(), fetch: async () => ({}) });
    const check = doc.getElementById('elevation-check');
    const clear = doc.getElementById('elevation-clear');
    assert.strictEqual(typeof check.listeners.click, 'function');
    assert.strictEqual(typeof clear.listeners.click, 'function');
    let prevented = 0;
    await check.listeners.click({ preventDefault: () => { prevented += 1; } });
    assert.strictEqual(prevented, 1);
    clear.listeners.click({ preventDefault: () => { prevented += 1; } });
    assert.strictEqual(prevented, 2);
  } finally { doc._restoreElevation(); }
});

test('detach resets the busy state', async () => {
  const doc = baseDoc();
  try {
    let release = null;
    const slowApi = { fetchesElevation: () => new Promise((resolve) => { release = resolve; }), classifiesError: () => null };
    const handle = ui.attachElevationUi({ document: doc, elevationApi: slowApi, fetch: async () => ({}) });
    const pending = handle.onCheck();
    handle.detach();
    release(GOOD_RECORD);
    await pending;
    assert.strictEqual(doc.getElementById('elevation-check').disabled, false);
  } finally { doc._restoreElevation(); }
});

test('the card exposes its id for the style-coverage and contract checks', () => {
  assert.strictEqual(ui.CARD_ID, 'elevation-card');
});
