'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let ui;
if (typeof require === 'function') {
  ui = require('../cocktail-ui.js');
}
if (!ui) ui = globalThis.DaymarkCocktailUi;

let cocktail;
if (typeof require === 'function') {
  cocktail = require('../cocktail-logic.js');
}
if (!cocktail) cocktail = globalThis.DaymarkCocktail;

function makeDoc() {
  const elements = new Map();
  const bodyChildren = [];
  const body = {
    appendChild(node) { bodyChildren.push(node); }
  };
  function makeEl(tag) {
    const el = {};
    Object.defineProperty(el, 'textContent', {
      enumerable: true,
      configurable: true,
      get() { return el.textValue || ''; },
      set(value) { el.children.length = 0; el.textValue = value; }
    });
    el.tagName = tag;
    el.children = [];
    el.attributes = {};
    el.textValue = '';
    el.children = [];
    el.children.length = 0;
    el.className = '';
    el.id = '';
    el.disabled = false;
    el.listeners = {};
    el.classList = {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      toggle(c, on) {
        if (on === undefined) { if (this._set.has(c)) { this._set.delete(c); } else { this._set.add(c); } }
        else if (on) { this._set.add(c); } else { this._set.delete(c); }
      },
      contains(c) { return this._set.has(c); }
    };
    el.setAttribute = (name, value) => { el.attributes[name] = value; };
    el.getAttribute = (name) => el.attributes[name];
    el.appendChild = (child) => { el.children.push(child); };
    el.addEventListener = (name, fn) => { (el.listeners[name] = el.listeners[name] || []).push(fn); };
    el.removeEventListener = () => {};
    return el;
  }
  function scan(node, id) {
    if (!node) return null;
    if (node.id === id) return node;
    for (const child of node.children || []) {
      const found = scan(child, id);
      if (found) return found;
    }
    return null;
  }
  const doc = {
    body: body,
    createElement(tag) { return makeEl(tag); },
    getElementById(id) {
      if (elements.has(id)) return elements.get(id);
      for (const node of bodyChildren) {
        const found = scan(node, id);
        if (found) { elements.set(id, found); return found; }
      }
      return null;
    },
    register(el) { elements.set(el.id, el); return el; }
  };
  return { doc, elements };
}

function streamBody(body) {
  const bytes = new TextEncoder().encode(body);
  let sent = false;
  return {
    cancel() {},
    getReader() {
      return {
        read: async () => {
          if (sent) return { done: true };
          sent = true;
          return { done: false, value: bytes };
        },
        cancel: async () => {}
      };
    }
  };
}

function rawEnvelope() {
  return {
    drinks: [{
      idDrink: '13214',
      strDrink: 'Pisco Sour',
      strCategory: 'Cocktail',
      strIBA: 'New Era Drinks',
      strAlcoholic: 'Alcoholic',
      strGlass: 'Cocktail glass',
      strInstructions: 'Shake with ice, strain, garnish.',
      strDrinkThumb: 'https://www.thecocktaildb.com/images/media/drink/pisco.jpg',
      strIngredient1: 'Pisco',
      strMeasure1: '4.5 cl ',
      strIngredient2: 'Lime juice',
      strMeasure2: null,
      strIngredient3: null
    }]
  };
}

function realFetchStub() {
  return async () => ({ ok: true, status: 200, body: streamBody(JSON.stringify(rawEnvelope())) });
}

function cleanCocktail() {
  return {
    id: 13214,
    name: 'Pisco Sour',
    category: 'Cocktail',
    alcoholClass: 'Alcoholic',
    glass: 'Cocktail glass',
    ibaBadge: 'New Era Drinks',
    instructions: 'Shake with ice, strain, garnish.',
    thumbUrl: 'https://www.thecocktaildb.com/images/media/drink/pisco.jpg',
    ingredients: [
      { name: 'Pisco', measure: '4.5 cl' },
      { name: 'Lime juice', measure: null }
    ]
  };
}

test('the ui module exposes the card id and attach function', () => {
  assert.equal(ui.CARD_ID, 'cocktail-card');
  assert.equal(typeof ui.attachCocktailUi, 'function');
});

test('attach builds the full card with buttons, status and result region', () => {
  const { doc } = makeDoc();
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: cocktail });
  assert.ok(attached && typeof attached.onRefresh === 'function');
  const card = doc.getElementById('cocktail-card');
  assert.ok(card, 'the card is injected');
  assert.equal(card.getAttribute('aria-labelledby'), 'cocktail-heading');
  assert.ok(doc.getElementById('cocktail-refresh'));
  assert.ok(doc.getElementById('cocktail-clear'));
  assert.ok(doc.getElementById('cocktail-status'));
  assert.ok(doc.getElementById('cocktail-result'));
});

test('a second attach reuses the existing card', () => {
  const { doc } = makeDoc();
  ui.attachCocktailUi({ document: doc, cocktailApi: cocktail });
  const first = doc.getElementById('cocktail-card');
  ui.attachCocktailUi({ document: doc, cocktailApi: cocktail });
  assert.equal(doc.getElementById('cocktail-card'), first);
});

test('the card mounts after the openalex card when it is present', () => {
  const { doc, elements } = makeDoc();
  const sentinel = { id: 'sentinel-node' };
  const anchor = { id: 'openalex-card', parentNode: doc.body, nextSibling: sentinel };
  elements.set('openalex-card', anchor);
  let insertedRef = null;
  doc.body.insertBefore = (node, ref) => { insertedRef = ref; };
  ui.attachCocktailUi({ document: doc, cocktailApi: cocktail });
  assert.equal(insertedRef, sentinel, 'the cocktail card is inserted right after the openalex anchor');
});

test('refresh renders the cocktail with pinned-host thumbnail, ingredients and instructions', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: cocktail, now: () => '2026-12-24T00:00:00Z', fetch: realFetchStub() });
  await attached.onRefresh();
  const result = doc.getElementById('cocktail-result');
  assert.equal(result.children.length, 1, 'one rendered item');
  const flat = JSON.stringify(result.children[0]);
  assert.ok(flat.indexOf('Pisco Sour') !== -1, 'the drink name is rendered');
  assert.ok(flat.indexOf('https://www.thecocktaildb.com/images/media/drink/pisco.jpg') !== -1, 'the pinned thumbnail is rendered');
  assert.ok(flat.indexOf('Pisco') !== -1 && flat.indexOf('4.5 cl') !== -1, 'ingredients render');
  assert.ok(flat.indexOf('amount not reported') !== -1, 'a missing measure degrades honestly');
  const status = doc.getElementById('cocktail-status');
  assert.ok(status.textContent.indexOf('Loaded Pisco Sour') === 0, 'status confirms the load');
});

test('a null thumbnail degrades to an honest no-photo line', async () => {
  const { doc } = makeDoc();
  const dirty = cleanCocktail();
  dirty.thumbUrl = null;
  const api = { fetchesRandomCocktail: async () => dirty, classifiesError: cocktail.classifiesError };
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: api });
  await attached.onRefresh();
  const flat = JSON.stringify(doc.getElementById('cocktail-result'));
  assert.ok(flat.indexOf('Photo not reported by the API') !== -1);
});

test('a failed refresh reports a friendly error and never throws', async () => {
  const { doc } = makeDoc();
  const api = {
    fetchesRandomCocktail: async () => {
      const err = new Error('The cocktail API had a server problem. Try again in a moment.');
      err.originalMessage = 'HTTP 503';
      throw err;
    },
    classifiesError: cocktail.classifiesError
  };
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: api });
  await attached.onRefresh();
  const status = doc.getElementById('cocktail-status');
  assert.match(status.textContent, /server problem/);
});

test('the refresh button is disabled while a request is in flight', async () => {
  const { doc } = makeDoc();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const api = { fetchesRandomCocktail: async () => { await gate; return cleanCocktail(); }, classifiesError: cocktail.classifiesError };
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: api });
  const pending = attached.onRefresh();
  const refresh = doc.getElementById('cocktail-refresh');
  assert.equal(refresh.disabled, true, 'busy guard disables the refresh button');
  release();
  await pending;
  assert.equal(refresh.disabled, false, 'the button re-enables after the load');
});

test('clear empties the result region and confirms nothing was saved', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: cocktail, fetch: realFetchStub() });
  await attached.onRefresh();
  attached.onClear();
  const result = doc.getElementById('cocktail-result');
  assert.equal(result.children.length, 0);
  const status = doc.getElementById('cocktail-status');
  assert.match(status.textContent, /Nothing was saved/);
});

test('a missing api degrades to an honest unavailable status', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: null });
  await attached.onRefresh();
  const status = doc.getElementById('cocktail-status');
  assert.match(status.textContent, /unavailable/);
});

test('rendered links are external-safe', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachCocktailUi({ document: doc, cocktailApi: cocktail, fetch: realFetchStub() });
  await attached.onRefresh();
  const flat = JSON.stringify(doc.getElementById('cocktail-result'));
  assert.ok(flat.indexOf('noopener') !== -1, 'the source link is rel=noopener');
});
