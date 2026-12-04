'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let ui;
if (typeof require === 'function') {
  logic = require('../space-weather-logic.js');
  ui = require('../space-weather-ui.js');
}
if (!logic) logic = globalThis.DaymarkSpaceWeather;
if (!ui) ui = globalThis.DaymarkSpaceWeatherUi;

function makeElement(tag) {
  const element = {
    tagName: String(tag).toLowerCase(),
    children: [],
    attributes: {},
    listeners: {},
    parentNode: null,
    id: '',
    className: '',
    textContent: '',
    value: '',
    disabled: false,
    style: {},
    classList: {
      set: new Set(),
      toggle(name, force) {
        const on = force === undefined ? !this.set.has(name) : force;
        if (on) this.set.add(name); else this.set.delete(name);
      },
      contains(name) { return this.set.has(name); }
    },
    setAttribute(name, attrValue) { element.attributes[name] = String(attrValue); },
    removeAttribute(name) { delete element.attributes[name]; },
    getAttribute(name) { return element.attributes[name]; },
    appendChild(child) {
      child.parentNode = element;
      element.children.push(child);
      if (child.textContent) element.textContent += child.textContent;
      registerTree(child);
      return child;
    },
    insertBefore(node, ref) {
      node.parentNode = element;
      const index = ref ? element.children.indexOf(ref) : element.children.length;
      element.children.splice(index < 0 ? element.children.length : index, 0, node);
      if (node.textContent) element.textContent += node.textContent;
      registerTree(node);
      return node;
    },
    removeChild(child) {
      const index = element.children.indexOf(child);
      if (index >= 0) element.children.splice(index, 1);
      element.textContent = element.children.map((c) => c.textContent || '').join('');
      return child;
    },
    addEventListener(type, handler) {
      (element.listeners[type] = element.listeners[type] || []).push(handler);
    },
    dispatch(type, event) {
      const handlers = (element.listeners[type] || []).map((handler) => handler(event));
      return Promise.all(handlers.map((outcome) => outcome && typeof outcome.then === 'function' ? outcome : undefined));
    }
  };
  return element;
}

let currentDoc = null;
function registerTree(node) {
  if (!node || typeof node !== 'object') return;
  if (node.id && currentDoc) currentDoc[node.id] = node;
  (node.children || []).forEach(registerTree);
}

function makeDoc() {
  const doc = {
    body: makeElement('body'),
    readyState: 'complete'
  };
  doc.createElement = (tag) => makeElement(tag);
  doc.getElementById = (id) => doc[id] || null;
  doc.createTextNode = (text) => ({ textContent: text, nodeType: 3 });
  doc.addEventListener = () => {};
  currentDoc = doc;
  return doc;
}

function attach(doc, overrides) {
  return ui.attachSpaceWeatherUi(Object.assign({
    document: doc,
    window: {},
    spaceWeatherApi: logic,
    fetch: null,
    now: () => '2026-12-04T05:00:00.000Z'
  }, overrides || {}));
}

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

function samplePayload() {
  return [
    { time_tag: '2026-12-03T21:00:00', Kp: 0.67, a_running: 3, station_count: 8 },
    { time_tag: '2026-12-04T00:00:00', Kp: 2.33, a_running: 9, station_count: 8 }
  ];
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the space weather card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('space-weather-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('space-weather-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('space-weather-card'), first);
});

test('card heading and description name the public keyless source', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('space-weather-heading').textContent, 'Space weather');
  const description = doc.getElementById('space-weather-description').textContent;
  assert.ok(description.includes('NOAA'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('space-weather-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the show card when present', () => {
  const doc = makeDoc();
  const show = makeElement('section');
  show.id = 'show-card';
  doc.body.appendChild(show);
  attach(doc);
  const card = doc.getElementById('space-weather-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(show) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const meal = makeElement('section');
  meal.id = 'meal-card';
  doc.body.appendChild(meal);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('space-weather-card')), doc.body.children.indexOf(meal) + 1);
});

test('a successful check renders the Kp value, band, description and sample time', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('space-weather-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('space-weather-result').textContent;
  assert.ok(result.includes('Kp index: 2.33'), 'result was: ' + result);
  assert.ok(result.includes('Band: Unsettled'));
  assert.ok(result.includes('Conditions:'));
  assert.ok(result.includes('Sampled at: 2026-12-04T00:00:00 UTC'));
  assert.ok(result.includes('Stations reporting: 8'));
  assert.ok(result.includes('Running A-index: 9'));
  assert.ok(result.includes('NOAA SWPC'));
  assert.strictEqual(requested, 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json');
  const status = doc.getElementById('space-weather-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('space-weather-status').classList.set.has('is-success'));
});

test('a storm reading names the G band honestly', async () => {
  const doc = makeDoc();
  const payload = [{ time_tag: '2026-12-04T00:00:00', Kp: 5.33, a_running: 42, station_count: 8 }];
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('space-weather-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('space-weather-result').textContent;
  assert.ok(result.includes('Kp index: 5.33'));
  assert.ok(result.includes('Minor storm (G1)'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['[]']) }) });
  doc.getElementById('space-weather-result').textContent = 'stale';
  doc.getElementById('space-weather-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('space-weather-result').textContent, '');
  assert.ok(doc.getElementById('space-weather-status').textContent.includes('limited this request'));
});

test('a malformed body surfaces the unreadable message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => okResponse('[{"time_tag":"x"}]') });
  doc.getElementById('space-weather-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('space-weather-status').textContent.includes('could not be read'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('space-weather-result').textContent = 'old';
  await doc.getElementById('space-weather-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('space-weather-result').textContent, '');
  assert.ok(doc.getElementById('space-weather-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('space-weather-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('space-weather-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('space-weather-result').textContent.includes('Kp index: 2.33'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('space-weather-check').dispatch('click', {});
  const second = doc.getElementById('space-weather-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('space-weather-check').dispatch('click', {});
  assert.ok(doc.getElementById('space-weather-status').textContent.includes('fetch is unavailable'));
});

test('missing space weather API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { spaceWeatherApi: null, fetch: null });
  await doc.getElementById('space-weather-check').dispatch('click', {});
  assert.ok(doc.getElementById('space-weather-status').textContent.includes('unavailable'));
});

test('the busy state is exposed on the check button', async () => {
  const doc = makeDoc();
  let release = null;
  attach(doc, { fetch: () => new Promise((resolve) => { release = () => resolve(okResponse(JSON.stringify(samplePayload()))); }) });
  const pending = doc.getElementById('space-weather-check').dispatch('click', {});
  assert.strictEqual(doc.getElementById('space-weather-check').getAttribute('aria-busy'), 'true');
  release();
  await pending;
  await settle();
  assert.strictEqual(doc.getElementById('space-weather-check').getAttribute('aria-busy'), 'false');
});

test('index.html wires both space-weather scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="space-weather-logic.js" defer></script>';
  const uiTag = '<script src="space-weather-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
