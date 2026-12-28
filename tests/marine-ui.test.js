'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let marine;
if (typeof require === 'function') {
  marine = require('../marine-logic.js');
}
if (!marine) marine = globalThis.DaymarkMarine;

let ui;
if (typeof require === 'function') {
  ui = require('../marine-ui.js');
}
if (!ui) ui = globalThis.DaymarkMarineUi;

// A tiny DOM stub with real-ish semantics: textContent as an enumerable
// accessor that clears children on set, and an id registry so
// getElementById finds every node the card creates, exactly like a real
// document.
function makeElement(tag, registry, id) {
  const element = {
    tagName: String(tag).toUpperCase(),
    children: [],
    attributes: {},
    className: '',
    listeners: {},
    parentNode: null,
    disabled: false,
    value: ''
  };
  let idValue = id || '';
  Object.defineProperty(element, 'id', {
    enumerable: true,
    get() { return idValue; },
    set(v) {
      if (idValue && registry[idValue] === element) delete registry[idValue];
      idValue = String(v);
      if (idValue && registry) registry[idValue] = element;
    }
  });
  Object.defineProperty(element, 'textContent', {
    enumerable: true,
    get() {
      if (element.children.length > 0) return '';
      return element.text || '';
    },
    set(value) {
      element.children = [];
      element.text = String(value);
    }
  });
  element.setAttribute = function (name, value) {
    element.attributes[name] = String(value);
    if (name === 'id') element.id = String(value);
  };
  element.getAttribute = function (name) { return element.attributes[name]; };
  element.appendChild = function (child) {
    element.children.push(child);
    child.parentNode = element;
    return child;
  };
  element.insertBefore = function (child, anchor) {
    const index = anchor ? element.children.indexOf(anchor) : -1;
    if (index === -1) element.children.push(child);
    else element.children.splice(index, 0, child);
    child.parentNode = element;
    return child;
  };
  element.removeChild = function (child) {
    const index = element.children.indexOf(child);
    if (index !== -1) element.children.splice(index, 1);
  };
  element.addEventListener = function (name, handler) {
    element.listeners[name] = element.listeners[name] || [];
    element.listeners[name].push(handler);
  };
  element.classList = {
    toggles: {},
    toggle(name, on) { element.classList.toggles[name] = on === true; }
  };
  return element;
}

function makeDocument() {
  const registry = {};
  const doc = {
    readyState: 'complete',
    body: null
  };
  doc.body = makeElement('body', registry);
  doc.getElementById = function (id) { return registry[id] || null; };
  doc.createElement = function (tag) { return makeElement(tag, registry); };
  doc.addEventListener = function () {};
  doc.__registry = registry;
  // A static anchor card so the marine card mounts right after it.
  doc.body.appendChild(makeElement('aside', registry, 'nasa-card'));
  return doc;
}

function stubMarineApi(overrides) {
  const api = {
    findsSpot: (id) => (id === 'lisbon' ? { id: 'lisbon', name: 'Lisbon', country: 'PT' } : null),
    listsSpots: () => [
      { index: 0, id: 'santander', name: 'Santander', country: 'ES' },
      { index: 1, id: 'lisbon', name: 'Lisbon', country: 'PT' }
    ],
    fetchesForecast: async () => ({
      time: '2026-12-28T10:00', height: 0.9, direction: 210, period: 5.5,
      compass: 'SW', droppedHours: 0, readableHours: 2
    }),
    classifiesError: () => null,
    siteUrl: 'https://open-meteo.com/'
  };
  return Object.assign(api, overrides || {});
}

function mountedUi(env) {
  const doc = env && env.document ? env.document : makeDocument();
  const settings = Object.assign({ document: doc }, env || {});
  const handle = ui.attachMarineUi(settings);
  handle.__doc = doc;
  return handle;
}

function pickSpot(handle, spotId) {
  const doc = handle.__doc;
  const select = doc.getElementById('marine-spot');
  select.value = spotId;
  return handle;
}

async function settle(promise) {
  let result = null;
  let failure = null;
  await Promise.resolve(promise).then((value) => { result = value; }, (error) => { failure = error; });
  if (failure) throw failure;
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  return result;
}

test('ensureCard mounts the marine card after the nasa anchor', () => {
  const doc = makeDocument();
  const card = ui.ensureCard(doc);
  assert.equal(card.id, 'marine-card');
  assert.equal(card.parentNode, doc.body);
  const index = doc.body.children.indexOf(card);
  assert.equal(doc.body.children[index - 1].id, 'nasa-card');
  assert.equal(card.children[0].textContent, 'Marine waves');
});

test('ensureCard reuses an existing card instead of duplicating it', () => {
  const doc = makeDocument();
  const first = ui.ensureCard(doc);
  const second = ui.ensureCard(doc);
  assert.equal(first, second);
  assert.equal(doc.body.children.filter((child) => child.id === 'marine-card').length, 1);
});

test('the spot select is populated from the pinned whitelist only', () => {
  const doc = makeDocument();
  ui.ensureCard(doc);
  const select = doc.getElementById('marine-spot');
  const pinned = marine.listsSpots();
  assert.equal(select.children.length, pinned.length);
  assert.equal(select.children[0].getAttribute('value'), pinned[0].id);
  assert.ok(select.children[1].textContent.indexOf(pinned[1].name) !== -1);
  for (const option of select.children) {
    assert.ok(pinned.some((spot) => spot.id === option.getAttribute('value')),
      'every option comes from the pinned whitelist');
  }
});

test('attachMarineUi renders a clean forecast with honest details', async () => {
  const doc = makeDocument();
  const clock = () => '2026-12-28T10:05:00Z';
  const handle = pickSpot(mountedUi({ document: doc, now: clock, marineApi: stubMarineApi() }), 'lisbon');
  await settle(handle.onRefresh());
  const result = doc.getElementById('marine-result');
  const text = result.children.map((child) => child.textContent).join(' | ');
  assert.ok(text.indexOf('Lisbon') !== -1, 'the spot name renders: ' + text);
  assert.ok(text.indexOf('0.9 m') !== -1, 'the wave height renders');
  assert.ok(text.indexOf('210') !== -1 && text.indexOf('SW') !== -1, 'direction and compass render');
  assert.ok(text.indexOf('5.5 s period') !== -1, 'the period renders');
  assert.ok(text.indexOf('open-meteo.com') === -1 || text.indexOf('Open-Meteo Marine API') !== -1);
  const status = doc.getElementById('marine-status');
  assert.ok(status.textContent.indexOf('Updated') !== -1);
  assert.ok(status.textContent.indexOf('nothing saved on this device') !== -1);
});

test('attachMarineUi degrades missing direction and period honestly', async () => {
  const doc = makeDocument();
  const handle = mountedUi({
    document: doc,
    marineApi: stubMarineApi({
      fetchesForecast: async () => ({
        time: '2026-12-28T10:00', height: 1.2, direction: null, period: null,
        compass: null, droppedHours: 1, readableHours: 3
      })
    })
  });
  await settle(handle.onRefresh());
  const text = doc.getElementById('marine-result').children.map((child) => child.textContent).join(' | ');
  assert.ok(text.indexOf('direction unavailable') !== -1);
  assert.ok(text.indexOf('period unavailable') !== -1);
  assert.ok(text.indexOf('1 unusable forecast hour(s) dropped') !== -1);
});

test('attachMarineUi shows the friendly error and clears stale results', async () => {
  const doc = makeDocument();
  const handle = mountedUi({
    document: doc,
    marineApi: stubMarineApi({
      fetchesForecast: async () => { throw new Error('The marine request timed out.'); },
      classifiesError: () => 'The request timed out. Check your connection and try again.'
    })
  });
  await settle(handle.onRefresh());
  const status = doc.getElementById('marine-status');
  assert.ok(status.textContent.indexOf('timed out') !== -1);
  assert.equal(doc.getElementById('marine-result').children.length, 0);
});

test('attachMarineUi reports a missing module instead of throwing', async () => {
  const doc = makeDocument();
  const handle = mountedUi({ document: doc, marineApi: null });
  await settle(handle.onRefresh());
  assert.ok(doc.getElementById('marine-status').textContent.indexOf('unavailable in this environment') !== -1);
});

test('attachMarineUi reports a missing fetch instead of throwing', async () => {
  const doc = makeDocument();
  const handle = mountedUi({ document: doc, fetch: null, window: {}, marineApi: stubMarineApi() });
  await settle(handle.onRefresh());
  assert.ok(doc.getElementById('marine-status').textContent.indexOf('fetch is unavailable') !== -1);
});

test('the busy guard blocks re-entry and re-enables the button', async () => {
  const doc = makeDocument();
  let release = null;
  const handle = mountedUi({
    document: doc,
    marineApi: stubMarineApi({
      fetchesForecast: () => new Promise((resolve) => { release = resolve; })
    })
  });
  const button = doc.getElementById('marine-refresh');
  const first = handle.onRefresh();
  await settle(handle.onRefresh());
  assert.equal(button.disabled, true, 'the button is disabled while busy');
  release({
    time: '2026-12-28T10:00', height: 1, direction: 90, period: 4,
    compass: 'E', droppedHours: 0, readableHours: 1
  });
  await settle(first);
  assert.equal(button.disabled, false, 'the button re-enables after the fetch');
});

test('the clear action empties the result and explains itself', async () => {
  const doc = makeDocument();
  const handle = pickSpot(mountedUi({ document: doc, marineApi: stubMarineApi() }), 'lisbon');
  await settle(handle.onRefresh());
  assert.ok(doc.getElementById('marine-result').children.length > 0);
  await settle(handle.onClear());
  assert.equal(doc.getElementById('marine-result').children.length, 0);
  assert.ok(doc.getElementById('marine-status').textContent.indexOf('Cleared') !== -1);
});

test('clear is ignored while a fetch is in flight', async () => {
  const doc = makeDocument();
  let release = null;
  const handle = mountedUi({
    document: doc,
    marineApi: stubMarineApi({
      fetchesForecast: () => new Promise((resolve) => { release = resolve; })
    })
  });
  const first = handle.onRefresh();
  await settle(handle.onClear());
  assert.ok(doc.getElementById('marine-status').textContent.indexOf('Cleared') === -1);
  release({
    time: '2026-12-28T10:00', height: 1, direction: 90, period: 4,
    compass: 'E', droppedHours: 0, readableHours: 1
  });
  await settle(first);
});

test('detach resets the busy state', async () => {
  const doc = makeDocument();
  let release = null;
  const handle = mountedUi({
    document: doc,
    marineApi: stubMarineApi({
      fetchesForecast: () => new Promise((resolve) => { release = resolve; })
    })
  });
  const pending = handle.onRefresh();
  handle.detach();
  release({
    time: '2026-12-28T10:00', height: 1, direction: 90, period: 4,
    compass: 'E', droppedHours: 0, readableHours: 1
  });
  await settle(pending);
  assert.equal(doc.getElementById('marine-refresh').disabled, false);
});

test('the marine modules never persist anything on the device', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const rootDir = path.join(__dirname, '..');
  for (const name of ['marine-logic.js', 'marine-ui.js']) {
    const source = fs.readFileSync(path.join(rootDir, name), 'utf8');
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in ' + name);
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in ' + name);
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in ' + name);
  }
  assert.ok(marine && ui, 'both modules loaded');
});
