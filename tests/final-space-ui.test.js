'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let ui;
if (typeof require === 'function') {
  ui = require('../final-space-ui.js');
}
if (!ui) ui = globalThis.DaymarkFinalSpaceUi;

let finalSpace;
if (typeof require === 'function') {
  finalSpace = require('../final-space-logic.js');
}
if (!finalSpace) finalSpace = globalThis.DaymarkFinalSpace;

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

function cleanCharacter() {
  return {
    id: 12,
    name: 'Biskit',
    status: 'Alive',
    species: 'Tiger Tiger',
    gender: 'Male',
    hair: 'White and black',
    origin: 'Unknown',
    alias: ['Biskit the Tiger Tiger', 'Tiny Crumble Bear (by Gary)'],
    abilities: ['Technical expertise', 'Powerful roar'],
    avatarUrl: 'https://finalspaceapi.com/api/character/avatar/biskit.png'
  };
}

function rawEnvelope() {
  return [{
    id: '12',
    name: 'Biskit',
    status: 'Alive',
    species: 'Tiger Tiger',
    gender: 'Male',
    hair: 'White and black',
    origin: 'Unknown',
    alias: ['Biskit the Tiger Tiger'],
    abilities: ['Powerful roar'],
    img_url: 'https://finalspaceapi.com/api/character/avatar/biskit.png'
  }];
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

function realFetchStub() {
  return async () => ({ ok: true, status: 200, body: streamBody(JSON.stringify(rawEnvelope())) });
}

test('the ui module exposes the card id and attach function', () => {
  assert.equal(ui.CARD_ID, 'final-space-card');
  assert.equal(typeof ui.attachFinalSpaceUi, 'function');
});

test('attach builds the full card with buttons, status and result region', () => {
  const { doc } = makeDoc();
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: finalSpace });
  assert.ok(attached && typeof attached.onRefresh === 'function');
  const card = doc.getElementById('final-space-card');
  assert.ok(card, 'the card is injected');
  assert.equal(card.getAttribute('aria-labelledby'), 'final-space-heading');
  assert.ok(doc.getElementById('final-space-refresh'));
  assert.ok(doc.getElementById('final-space-clear'));
  assert.ok(doc.getElementById('final-space-status'));
  assert.ok(doc.getElementById('final-space-result'));
});

test('a second attach reuses the existing card', () => {
  const { doc } = makeDoc();
  ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: finalSpace });
  const first = doc.getElementById('final-space-card');
  ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: finalSpace });
  assert.equal(doc.getElementById('final-space-card'), first);
});

test('the card mounts after the cocktail card when it is present', () => {
  const { doc, elements } = makeDoc();
  const sentinel = { id: 'sentinel-node' };
  const anchor = { id: 'cocktail-card', parentNode: doc.body, nextSibling: sentinel };
  elements.set('cocktail-card', anchor);
  let insertedRef = null;
  doc.body.insertBefore = (node, ref) => { insertedRef = ref; };
  ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: finalSpace });
  assert.equal(insertedRef, sentinel, 'the final-space card is inserted right after the cocktail anchor');
});

test('refresh renders the character with pinned-host avatar, lists and origin', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: finalSpace, now: () => '2026-12-24T00:00:00Z', fetch: realFetchStub() });
  await attached.onRefresh();
  const result = doc.getElementById('final-space-result');
  assert.equal(result.children.length, 1, 'one rendered item');
  const flat = JSON.stringify(result.children[0]);
  assert.ok(flat.indexOf('Biskit') !== -1, 'the character name is rendered');
  assert.ok(flat.indexOf('https://finalspaceapi.com/api/character/avatar/biskit.png') !== -1, 'the pinned avatar is rendered');
  assert.ok(flat.indexOf('Biskit the Tiger Tiger') !== -1, 'aliases render');
  assert.ok(flat.indexOf('Powerful roar') !== -1, 'abilities render');
  const status = doc.getElementById('final-space-status');
  assert.ok(status.textContent.indexOf('Loaded Biskit') === 0, 'status confirms the load');
});

test('a null avatar degrades to an honest no-portrait line', async () => {
  const { doc } = makeDoc();
  const dirty = cleanCharacter();
  dirty.avatarUrl = null;
  const api = { fetchesCharacter: async () => dirty, classifiesError: finalSpace.classifiesError };
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: api });
  await attached.onRefresh();
  const flat = JSON.stringify(doc.getElementById('final-space-result'));
  assert.ok(flat.indexOf('Portrait not reported by the API') !== -1);
});

test('a dropped count renders an honest line', async () => {
  const { doc } = makeDoc();
  const withDrops = cleanCharacter();
  withDrops.dropped = 2;
  withDrops.total = 1;
  const api = { fetchesCharacter: async () => withDrops, classifiesError: finalSpace.classifiesError };
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: api });
  await attached.onRefresh();
  const flat = JSON.stringify(doc.getElementById('final-space-result'));
  assert.ok(flat.indexOf('Dropped 2 unreadable entries') !== -1);
});

test('a failed refresh reports a friendly error and never throws', async () => {
  const { doc } = makeDoc();
  const api = {
    fetchesCharacter: async () => {
      const err = new Error('The Final Space API had a server problem. Try again in a moment.');
      err.originalMessage = 'HTTP 503';
      throw err;
    },
    classifiesError: finalSpace.classifiesError
  };
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: api });
  await attached.onRefresh();
  const status = doc.getElementById('final-space-status');
  assert.match(status.textContent, /server problem/);
});

test('the refresh button is disabled while a request is in flight', async () => {
  const { doc } = makeDoc();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const api = { fetchesCharacter: async () => { await gate; return cleanCharacter(); }, classifiesError: finalSpace.classifiesError };
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: api });
  const pending = attached.onRefresh();
  const refresh = doc.getElementById('final-space-refresh');
  assert.equal(refresh.disabled, true, 'busy guard disables the refresh button');
  release();
  await pending;
  assert.equal(refresh.disabled, false, 'the button re-enables after the load');
});

test('clear empties the result region and confirms nothing was saved', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: finalSpace, fetch: realFetchStub() });
  await attached.onRefresh();
  attached.onClear();
  const result = doc.getElementById('final-space-result');
  assert.equal(result.children.length, 0);
  const status = doc.getElementById('final-space-status');
  assert.match(status.textContent, /Nothing was saved/);
});

test('a missing api degrades to an honest unavailable status', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: null });
  await attached.onRefresh();
  const status = doc.getElementById('final-space-status');
  assert.match(status.textContent, /unavailable/);
});

test('rendered links are external-safe', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: finalSpace, fetch: realFetchStub() });
  await attached.onRefresh();
  const flat = JSON.stringify(doc.getElementById('final-space-result'));
  assert.ok(flat.indexOf('noopener') !== -1, 'the source link is rel=noopener');
});

test('missing optional sections render honest degradation lines', async () => {
  const { doc } = makeDoc();
  const sparse = cleanCharacter();
  sparse.alias = null;
  sparse.abilities = null;
  sparse.origin = null;
  const api = { fetchesCharacter: async () => sparse, classifiesError: finalSpace.classifiesError };
  const attached = ui.attachFinalSpaceUi({ document: doc, finalSpaceApi: api });
  await attached.onRefresh();
  const flat = JSON.stringify(doc.getElementById('final-space-result'));
  assert.ok(flat.indexOf('Alias list not reported by the API') !== -1);
  assert.ok(flat.indexOf('Abilities not reported by the API') !== -1);
  assert.ok(flat.indexOf('Origin not reported by the API') !== -1);
});
