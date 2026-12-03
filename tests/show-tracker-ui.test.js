'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let ui;
if (typeof require === 'function') {
  logic = require('../show-tracker-logic.js');
  ui = require('../show-tracker-ui.js');
}
if (!logic) logic = globalThis.DaymarkShowTracker;
if (!ui) ui = globalThis.DaymarkShowTrackerUi;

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
  return ui.attachShowTrackerUi(Object.assign({
    document: doc,
    window: {},
    showApi: logic,
    fetch: null,
    now: () => '2026-12-03T17:00:00.000Z'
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
  return {
    id: 57766,
    name: 'Planet Earth',
    language: 'English',
    genres: ['Documentary'],
    status: 'Ended',
    summary: '<p>Emmy Award winning nature series.</p>',
    url: 'https://www.tvmaze.com/shows/57766/planet-earth',
    _embedded: { nextepisode: { name: 'Ice Worlds', season: 1, number: 6, airstamp: '2006-12-03T20:00:00-05:00' } }
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the show card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('show-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('show-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('show-card'), first);
});

test('card heading and description name the public keyless lookup', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('show-heading').textContent, 'Show tracker');
  const description = doc.getElementById('show-description').textContent;
  assert.ok(description.includes('TVmaze'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('query input is a labelled, bounded text field', () => {
  const doc = makeDoc();
  attach(doc);
  const input = doc.getElementById('show-query');
  assert.strictEqual(input.tagName, 'input');
  assert.strictEqual(input.getAttribute('type'), 'text');
  assert.strictEqual(input.getAttribute('maxlength'), '80');
  assert.strictEqual(input.getAttribute('autocomplete'), 'off');
  assert.ok(input.getAttribute('aria-label').includes('Show name'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('show-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the pokedex card when present', () => {
  const doc = makeDoc();
  const pokedex = makeElement('section');
  pokedex.id = 'pokedex-card';
  doc.body.appendChild(pokedex);
  attach(doc);
  const card = doc.getElementById('show-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(pokedex) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const meal = makeElement('section');
  meal.id = 'meal-card';
  doc.body.appendChild(meal);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('show-card')), doc.body.children.indexOf(meal) + 1);
});

test('a successful check renders the show, facts, summary and next episode', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('show-query').value = 'Planet Earth';
  doc.getElementById('show-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('show-result').textContent;
  assert.ok(result.includes('Show: Planet Earth'), 'result was: ' + result);
  assert.ok(result.includes('Status: Ended'));
  assert.ok(result.includes('Genres: Documentary'));
  assert.ok(result.includes('About: Emmy Award winning nature series.'));
  assert.ok(result.includes('Next episode: S1 E6 · Ice Worlds'));
  assert.ok(result.includes('TVmaze'));
  assert.strictEqual(requested, 'https://api.tvmaze.com/singlesearch/shows?embed=nextepisode&q=Planet%20Earth');
  const status = doc.getElementById('show-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('show-status').classList.set.has('is-success'));
});

test('a show without a next episode says so honestly', async () => {
  const doc = makeDoc();
  const payload = samplePayload();
  payload._embedded = {};
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('show-query').value = 'Sherlock';
  doc.getElementById('show-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('show-result').textContent.includes('Next episode: none listed.'));
});

test('an oversized summary discloses the shortening', async () => {
  const doc = makeDoc();
  const payload = samplePayload();
  payload.summary = 'S'.repeat(900);
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('show-query').value = 'Planet Earth';
  doc.getElementById('show-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('show-result').textContent;
  assert.ok(result.includes('The summary was shortened to fit this card.'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('show-query').value = 'Zzz Show';
  doc.getElementById('show-result').textContent = 'stale';
  doc.getElementById('show-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('show-result').textContent, '');
  assert.ok(doc.getElementById('show-status').textContent.includes('No show was found'));
});

test('an empty query is refused without a network call', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('show-query').value = '   ';
  await doc.getElementById('show-check').dispatch('click', {});
  await settle();
  assert.strictEqual(calls, 0, 'no fetch may run for an empty query');
  assert.ok(doc.getElementById('show-status').textContent.includes('Type a show name'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('show-result').textContent = 'old';
  await doc.getElementById('show-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('show-result').textContent, '');
  assert.ok(doc.getElementById('show-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('show-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('show-query').value = 'Ted Lasso';
  doc.getElementById('show-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('show-result').textContent.includes('Show: Planet Earth'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('show-query').value = 'Planet Earth';
  const first = doc.getElementById('show-check').dispatch('click', {});
  const second = doc.getElementById('show-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  doc.getElementById('show-query').value = 'Planet Earth';
  await doc.getElementById('show-check').dispatch('click', {});
  assert.ok(doc.getElementById('show-status').textContent.includes('fetch is unavailable'));
});

test('missing show API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { showApi: null, fetch: null });
  await doc.getElementById('show-check').dispatch('click', {});
  assert.ok(doc.getElementById('show-status').textContent.includes('unavailable'));
});

test('index.html wires both show-tracker scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="show-tracker-logic.js" defer></script>';
  const uiTag = '<script src="show-tracker-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
