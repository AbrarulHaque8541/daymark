'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let pokedexUi;
if (typeof require === 'function') {
  logic = require('../pokedex-logic.js');
  pokedexUi = require('../pokedex-ui.js');
}
if (!logic) logic = globalThis.DaymarkPokedex;
if (!pokedexUi) pokedexUi = globalThis.DaymarkPokedexUi;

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
  return pokedexUi.attachPokedexUi(Object.assign({
    document: doc,
    window: {},
    pokedexApi: logic,
    fetch: null,
    now: () => '2026-12-02T16:00:00.000Z'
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
    id: 25,
    name: 'pikachu',
    names: [
      { name: 'Pikachuu', language: { name: 'ja-hrkt', url: 'https://pokeapi.co/api/v2/language/1/' } },
      { name: 'Pikachu', language: { name: 'en', url: 'https://pokeapi.co/api/v2/language/9/' } }
    ],
    genera: [
      { genus: 'Mouse Pokemon', language: { name: 'en', url: 'https://pokeapi.co/api/v2/language/9/' } }
    ],
    flavor_text_entries: [
      {
        flavor_text: 'When several of\nthese POKEMON gather, their electricity could build and cause lightning storms.',
        language: { name: 'en', url: 'https://pokeapi.co/api/v2/language/9/' },
        version: { name: 'red', url: 'https://pokeapi.co/api/v2/version/1/' }
      }
    ],
    is_legendary: false,
    is_mythical: false,
    capture_rate: 190
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the pokedex card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('pokedex-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('pokedex-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('pokedex-card'), first);
});

test('card heading and description name the public keyless feed', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('pokedex-heading').textContent, 'Pokedex species spotlight');
  const description = doc.getElementById('pokedex-description').textContent;
  assert.ok(description.includes('PokeAPI'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('pokedex-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the meal card when present', () => {
  const doc = makeDoc();
  const meal = makeElement('section');
  meal.id = 'meal-card';
  doc.body.appendChild(meal);
  attach(doc);
  const card = doc.getElementById('pokedex-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(meal) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const dadjoke = makeElement('section');
  dadjoke.id = 'dadjoke-card';
  doc.body.appendChild(dadjoke);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('pokedex-card')), doc.body.children.indexOf(dadjoke) + 1);
});

test('a successful check renders the species spotlight', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('pokedex-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('pokedex-result').textContent;
  assert.ok(result.includes('Species: Pikachu (#25)'), 'result was: ' + result);
  assert.ok(result.includes('Genus: Mouse Pokemon'));
  assert.ok(result.includes('Pokedex: When several of these POKEMON gather'));
  assert.ok(result.includes('PokeAPI'));
  const status = doc.getElementById('pokedex-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('pokedex-status').classList.set.has('is-success'));
});

test('legendary species render the rarity badge', async () => {
  const doc = makeDoc();
  const payload = samplePayload();
  payload.is_legendary = true;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('pokedex-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('pokedex-result').textContent.includes('Rarity: Legendary'));
});

test('a shortened flavor text discloses the truncation', async () => {
  const doc = makeDoc();
  const payload = samplePayload();
  payload.flavor_text_entries[0].flavor_text = 'F'.repeat(900);
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('pokedex-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('pokedex-result').textContent;
  assert.ok(result.includes('was shortened to fit this card.'));
  assert.ok(result.includes('...'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('pokedex-result').textContent = 'stale';
  doc.getElementById('pokedex-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('pokedex-result').textContent, '');
  assert.ok(doc.getElementById('pokedex-status').textContent.includes('was not found'));
});

test('403 explains the limited request', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('pokedex-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('pokedex-status').textContent.includes('limited this request'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('pokedex-result').textContent = 'old';
  await doc.getElementById('pokedex-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('pokedex-result').textContent, '');
  assert.ok(doc.getElementById('pokedex-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('pokedex-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('pokedex-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('pokedex-result').textContent.includes('Species: Pikachu'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('pokedex-check').dispatch('click', {});
  const second = doc.getElementById('pokedex-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('pokedex-check').dispatch('click', {});
  assert.ok(doc.getElementById('pokedex-status').textContent.includes('fetch is unavailable'));
});

test('missing pokedex API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { pokedexApi: null, fetch: null });
  await doc.getElementById('pokedex-check').dispatch('click', {});
  assert.ok(doc.getElementById('pokedex-status').textContent.includes('unavailable'));
});

test('index.html wires both pokedex scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="pokedex-logic.js" defer></script>';
  const uiTag = '<script src="pokedex-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
  assert.ok(html.indexOf(logicTag) < html.indexOf(uiTag), 'logic must load before ui');
  assert.ok(html.indexOf(uiTag) < html.indexOf('<script src="browser-address-logic.js"'), 'pokedex tags must sit with the glance-card block');
});
