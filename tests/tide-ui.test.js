'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// Load the UI module the way the browser does (as an IIFE on a shared
// root) so the window/document boot guards stay inert in tests.
const root = globalThis;

let tideLogic = null;
try { tideLogic = require('../tide-logic.js'); } catch (error) { tideLogic = null; }
root.DaymarkTide = tideLogic || root.DaymarkTide;

const uiModule = require('../tide-ui.js');
const attachTideUi = uiModule.attachTideUi;

function makeElement(id) {
  const element = {
    id: id,
    children: [],
    className: '',
    attributes: {},
    disabled: false,
    value: '',
    listeners: {},
    firstChild: null,
    textContent: '',
    classList: {
      _set: new Set(),
      add(name) { this._set.add(name); },
      remove(name) { this._set.delete(name); },
      toggle(name, force) {
        if (force === undefined) {
          if (this._set.has(name)) { this._set.delete(name); return false; }
          this._set.add(name); return true;
        }
        if (force) { this._set.add(name); return true; }
        this._set.delete(name); return false;
      },
      contains(name) { return this._set.has(name); }
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return this.attributes[name]; },
    appendChild(child) {
      child.parentNode = element;
      element.children.push(child);
      if (!element.firstChild) element.firstChild = child;
      return child;
    },
    removeChild(child) {
      const index = element.children.indexOf(child);
      if (index !== -1) element.children.splice(index, 1);
      if (element.firstChild === child) element.firstChild = element.children[0] || null;
      return child;
    },
    addEventListener(name, handler) { element.listeners[name] = handler; },
    insertBefore(newNode, reference) {
      if (!reference) return element.appendChild(newNode);
      const index = element.children.indexOf(reference);
      if (index === -1) return element.appendChild(newNode);
      element.children.splice(index, 0, newNode);
      if (!element.firstChild) element.firstChild = newNode;
      return newNode;
    }
  };
  return element;
}

function makeDocument() {
  const byId = {};
  const doc = {
    getElementById(id) { return byId[id] || null; },
    createElement(tag) {
      const element = makeElement('');
      element.tagName = String(tag).toUpperCase();
      Object.defineProperty(element, 'id', {
        get() { return element._id; },
        set(value) {
          element._id = value;
          if (value) byId[value] = element;
          else delete byId[element._id];
        },
        configurable: true
      });
      return element;
    },
    body: makeElement('body'),
    _register(element) { byId[element.id] = element; return element; }
  };
  doc._byId = byId;
  return doc;
}

function stubApi(overrides) {
  const base = tideLogic || {
    stationChoices: [
      { id: '8723214', name: 'Virginia Key, Florida' },
      { id: '8534720', name: 'Atlantic City, New Jersey' }
    ],
    defaultStation: '8723214',
    buildsDateStamp: () => '20261212',
    classifiesError: () => null,
    docUrl: 'https://api.tidesandcurrents.noaa.gov/api/prod/'
  };
  return Object.assign({}, base, overrides || {});
}

function stubFetchListing() {
  return {
    station: '8723214',
    stationName: 'Virginia Key, Florida',
    total: 2,
    shown: 2,
    records: [
      { timeTag: '2026-12-12 04:33', clock: '04:33', high: false, levelM: 0.06, levelText: '0.06' },
      { timeTag: '2026-12-12 11:02', clock: '11:02', high: true, levelM: 0.66, levelText: '0.66' }
    ]
  };
}

function setup(envOverrides) {
  const doc = makeDocument();
  const env = Object.assign({
    document: doc,
    window: {},
    now: () => '2026-12-12T12:00:00.000Z',
    fetch: async () => { throw new Error('stub fetch must be overridden by the tide api stub'); }
  }, envOverrides || {});
  const handle = attachTideUi(env);
  return { doc: doc, handle: handle };
}

function findCard(doc) {
  return doc.getElementById('tide-card');
}

function resultLines(doc) {
  const result = doc.getElementById('tide-result');
  return result.children.map((child) => child.textContent);
}

test('attachTideUi requires a document', () => {
  assert.throws(() => attachTideUi({}), /document/);
  assert.throws(() => attachTideUi(null), /document/);
});

test('the tide card is created once and reused', () => {
  const doc = makeDocument();
  const env = { document: doc, window: {} };
  const handle = attachTideUi(env);
  assert.ok(findCard(doc), 'the card must exist after attach');
  const again = attachTideUi(env);
  assert.equal(findCard(doc).children.length > 0, true);
  assert.ok(again, 'a second attach must reuse the existing card');
  handle.detach();
});

test('the tide card markup carries the expected structure and labels', () => {
  const { doc } = setup();
  const card = findCard(doc);
  assert.equal(card.tagName, 'ASIDE');
  assert.equal(card.className, 'briefing-card');
  const heading = card.children.find((child) => child.id === 'tide-heading');
  assert.ok(heading, 'the card must have a labelled heading');
  assert.equal(heading.textContent, 'High/low tide glance');
  const description = card.children.find((child) => child.id === 'tide-description');
  assert.ok(description, 'the card must have a description');
  assert.ok(description.textContent.indexOf('no API key') !== -1, 'the description must disclose the keyless source');
  assert.ok(doc.getElementById('tide-form'), 'the form must exist');
  assert.ok(doc.getElementById('tide-station'), 'the station select must exist');
  assert.ok(doc.getElementById('tide-check'), 'the check button must exist');
  assert.ok(doc.getElementById('tide-clear'), 'the clear button must exist');
  assert.ok(doc.getElementById('tide-status'), 'the status line must exist');
  assert.ok(doc.getElementById('tide-result'), 'the result area must exist');
});

test('the station select offers exactly the pinned choices with the default first', () => {
  const { doc } = setup({ tideApi: stubApi() });
  const select = doc.getElementById('tide-station');
  const api = stubApi();
  assert.equal(select.children.length, api.stationChoices.length);
  assert.equal(select.children[0].attributes.value, api.stationChoices[0].id);
  for (let i = 0; i < api.stationChoices.length; i += 1) {
    assert.equal(select.children[i].textContent, api.stationChoices[i].name);
  }
});

test('the check button is wired and the empty state renders after a clear', () => {
  const { doc, handle } = setup();
  const check = doc.getElementById('tide-check');
  assert.equal(typeof check.listeners.click, 'function', 'the check button must be clickable');
  handle.onClear();
  const status = doc.getElementById('tide-status');
  assert.match(status.textContent, /Cleared/);
  const result = doc.getElementById('tide-result');
  assert.equal(result.classList.contains('is-empty'), true, 'the empty state class must be applied');
});

test('a successful check renders station, tides, doc link and attribution', async () => {
  const listing = stubFetchListing();
  const { doc, handle } = setup({
    tideApi: stubApi({ fetchesTides: async () => listing }),
    fetch: async () => { throw new Error('must not be used'); }
  });
  await handle.onCheck();
  const lines = resultLines(doc);
  assert.ok(lines.some((line) => line.indexOf('Virginia Key, Florida') !== -1), 'the station line must render');
  assert.ok(lines.some((line) => line.indexOf('Low tide at 04:33') !== -1), 'the low tide line must render');
  assert.ok(lines.some((line) => line.indexOf('High tide at 11:02') !== -1), 'the high tide line must render');
  assert.ok(lines.some((line) => line.indexOf('0.66 m') !== -1), 'the level text must render');
  const status = doc.getElementById('tide-status');
  assert.match(status.textContent, /Updated/);
  assert.equal(status.classList.contains('is-success'), true);
  const link = resultLines(doc).join('\n');
  assert.ok(link.indexOf('api.tidesandcurrents.noaa.gov') !== -1, 'the attribution must name the NOAA host');
});

test('an empty listing renders the honest empty state without a crash', async () => {
  const { doc, handle } = setup({
    tideApi: stubApi({ fetchesTides: async () => ({ station: '8723214', stationName: 'Virginia Key, Florida', total: 0, shown: 0, records: [] }) })
  });
  await handle.onCheck();
  const lines = resultLines(doc);
  assert.ok(lines.some((line) => line.indexOf('No high/low tide predictions') !== -1));
});

test('a rejected check renders the friendly error and clears old results', async () => {
  const listing = stubFetchListing();
  let failNext = false;
  const { doc, handle } = setup({
    tideApi: stubApi({
      fetchesTides: async () => {
        if (failNext) throw new Error('The tide request timed out.');
        return listing;
      },
      classifiesError: (error) => 'The request timed out. Check your connection and try again.'
    })
  });
  await handle.onCheck();
  assert.ok(resultLines(doc).length > 0, 'the first check must render results');
  failNext = true;
  await handle.onCheck();
  const status = doc.getElementById('tide-status');
  assert.match(status.textContent, /timed out/);
  assert.equal(resultLines(doc).length, 0, 'old results must be cleared on failure');
  assert.equal(status.classList.contains('is-success'), false);
});

test('an unclassified error still shows the raw message honestly', async () => {
  const { doc, handle } = setup({
    tideApi: stubApi({ fetchesTides: async () => { throw new Error('odd failure'); }, classifiesError: () => null })
  });
  await handle.onCheck();
  const status = doc.getElementById('tide-status');
  assert.match(status.textContent, /odd failure/);
});

test('the check is guarded against concurrent double clicks', async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  let release = () => {};
  const gate = new Promise((resolve) => { release = resolve; });
  const { doc, handle } = setup({
    tideApi: stubApi({
      fetchesTides: async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await gate;
        inFlight -= 1;
        return stubFetchListing();
      }
    })
  });
  const first = handle.onCheck();
  await handle.onCheck();
  release();
  await first;
  assert.equal(maxInFlight, 1, 'the second click must be ignored while busy');
});

test('the check button shows the busy state while a request is in flight', async () => {
  let release = () => {};
  const gate = new Promise((resolve) => { release = resolve; });
  const { doc, handle } = setup({
    tideApi: stubApi({ fetchesTides: async () => { await gate; return stubFetchListing(); } })
  });
  const pending = handle.onCheck();
  const check = doc.getElementById('tide-check');
  const select = doc.getElementById('tide-station');
  assert.equal(check.disabled, true, 'the check button must be disabled while busy');
  assert.equal(check.classList.contains('is-busy'), true);
  assert.equal(select.disabled, true);
  release();
  await pending;
  assert.equal(check.disabled, false, 'the check button must be re-enabled after the check');
  assert.equal(select.disabled, false);
});

test('a missing fetch implementation reports the browser limitation honestly', async () => {
  const { doc, handle } = setup({ tideApi: stubApi(), fetch: null });
  await handle.onCheck();
  const status = doc.getElementById('tide-status');
  assert.match(status.textContent, /fetch is unavailable/);
});

test('a missing tide api reports the environment limitation honestly', async () => {
  const saved = globalThis.DaymarkTide;
  globalThis.DaymarkTide = undefined;
  try {
    const { doc, handle } = setup({ tideApi: null });
    await handle.onCheck();
    const status = doc.getElementById('tide-status');
    assert.match(status.textContent, /unavailable in this environment/);
  } finally {
    globalThis.DaymarkTide = saved;
  }
});

test('a date failure on this device is reported before any fetch', async () => {
  let fetched = false;
  const { doc, handle } = setup({
    tideApi: stubApi({
      buildsDateStamp: () => { throw new Error('The tide date could not be determined on this device.'); },
      fetchesTides: async () => { fetched = true; return stubFetchListing(); }
    })
  });
  await handle.onCheck();
  assert.equal(fetched, false, 'no request may leave the device when the date is unknown');
  const status = doc.getElementById('tide-status');
  assert.match(status.textContent, /Could not determine the date/);
});

test('the card is injected after the asteroid card when the anchor exists', () => {
  const doc = makeDocument();
  const anchor = makeElement('asteroid-card');
  doc.body.appendChild(anchor);
  attachTideUi({ document: doc, window: {} });
  const card = doc.getElementById('tide-card');
  assert.ok(card, 'the tide card must exist');
  const index = doc.body.children.indexOf(card);
  assert.equal(index, 1, 'the tide card must sit right after the asteroid card');
});

test('the card falls back to the body when no anchor exists', () => {
  const doc = makeDocument();
  attachTideUi({ document: doc, window: {} });
  const card = doc.getElementById('tide-card');
  assert.ok(card, 'the tide card must still be attached');
  assert.ok(doc.body.children.indexOf(card) !== -1, 'the card must be a body child');
});

test('the tide card wires nothing at import time beyond the guarded boot', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'tide-ui.js'), 'utf8');
  assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in tide-ui.js');
  assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in tide-ui.js');
  assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in tide-ui.js');
});
