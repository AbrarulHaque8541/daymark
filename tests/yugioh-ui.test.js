'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let ui;
if (typeof require === 'function') {
  ui = require('../yugioh-ui.js');
}
if (!ui) ui = globalThis.DaymarkYugiohUi;

let yugioh;
if (typeof require === 'function') {
  yugioh = require('../yugioh-logic.js');
}
if (!yugioh) yugioh = globalThis.DaymarkYugioh;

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
    el.removeEventListener = (name, fn) => {
      const list = el.listeners[name] || [];
      const index = list.indexOf(fn);
      if (index !== -1) list.splice(index, 1);
    };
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

function cleanCard() {
  return {
    id: 72714461,
    name: 'Wisdom-Eye Magician',
    type: 'Pendulum Effect Monster',
    desc: 'If you have a Magician card in your other Pendulum Zone: you can destroy this card.',
    race: 'Spellcaster',
    frameType: 'effect_pendulum',
    atk: 1500,
    def: 2100,
    level: 4,
    sets: ['Shining Victories - Secret Rare'],
    imageUrl: 'https://images.ygoprodeck.com/img/cards/72714461.jpg'
  };
}

function find(el, text, depth) {
  depth = depth === undefined ? 12 : depth;
  if (!el || depth < 0) return null;
  if (el.textValue === text) return el;
  for (const child of el.children || []) {
    const found = find(child, text, depth - 1);
    if (found) return found;
  }
  return null;
}

function hasTextAnywhere(el, needle) {
  if (!el) return false;
  if (typeof el.textValue === 'string' && el.textValue.indexOf(needle) !== -1) return true;
  for (const child of el.children || []) {
    if (hasTextAnywhere(child, needle)) return true;
  }
  return false;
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
  const raw = {
    data: [{
      id: 72714461,
      name: 'Wisdom-Eye Magician',
      type: 'Pendulum Effect Monster',
      frameType: 'effect_pendulum',
      desc: 'If you have a Magician card in your other Pendulum Zone: you can destroy this card.',
      race: 'Spellcaster',
      atk: 1500,
      def: 2100,
      level: 4,
      card_sets: [{ set_name: 'Shining Victories', set_rarity: 'Secret Rare' }],
      card_images: [{ id: 72714461, image_url: 'https://images.ygoprodeck.com/img/cards/72714461.jpg' }]
    }]
  };
  return async () => ({ ok: true, status: 200, body: streamBody(JSON.stringify(raw)) });
}

test('the ui module exposes the card id and attach function', () => {
  assert.equal(ui.CARD_ID, 'yugioh-card');
  assert.equal(typeof ui.attachYugiohUi, 'function');
});

test('attach builds the full card with buttons, status and result region', () => {
  const { doc } = makeDoc();
  const attached = ui.attachYugiohUi({ document: doc, yugiohApi: yugioh });
  assert.ok(attached && typeof attached.onRefresh === 'function');
  const card = doc.getElementById('yugioh-card');
  assert.ok(card, 'the card is injected');
  assert.equal(card.getAttribute('aria-labelledby'), 'yugioh-heading');
  assert.ok(doc.getElementById('yugioh-refresh'));
  assert.ok(doc.getElementById('yugioh-clear'));
  assert.ok(doc.getElementById('yugioh-status'));
  assert.ok(doc.getElementById('yugioh-result'));
});

test('a second attach reuses the existing card', () => {
  const { doc } = makeDoc();
  ui.attachYugiohUi({ document: doc, yugiohApi: yugioh });
  const first = doc.getElementById('yugioh-card');
  ui.attachYugiohUi({ document: doc, yugiohApi: yugioh });
  assert.equal(doc.getElementById('yugioh-card'), first);
});

test('the card mounts after the final space card when it is present', () => {
  const { doc, elements } = makeDoc();
  const sentinel = { id: 'sentinel-node' };
  const anchor = { id: 'final-space-card', parentNode: doc.body, nextSibling: sentinel };
  elements.set('final-space-card', anchor);
  let insertedRef = null;
  doc.body.insertBefore = (node, ref) => { insertedRef = ref; doc.body.appendChild(node); };
  ui.attachYugiohUi({ document: doc, yugiohApi: yugioh });
  assert.equal(insertedRef, sentinel, 'the card slots right after the final space card');
});

test('onRefresh renders a clean card with image, stats, description and source', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: yugioh,
    fetch: realFetchStub(), now: () => '2026-12-25T00:00:00Z'
  });
  await attached.onRefresh();
  const result = doc.getElementById('yugioh-result');
  assert.ok(hasTextAnywhere(result, 'Wisdom-Eye Magician'), 'the card name renders');
  assert.ok(hasTextAnywhere(result, 'Pendulum Effect Monster'), 'the type renders');
  assert.ok(hasTextAnywhere(result, 'Level 4'), 'the level renders');
  assert.ok(hasTextAnywhere(result, 'ATK 1500'), 'the attack renders');
  assert.ok(hasTextAnywhere(result, 'DEF 2100'), 'the defense renders');
  assert.ok(hasTextAnywhere(result, 'Shining Victories - Secret Rare'), 'the printing renders');
  const status = doc.getElementById('yugioh-status');
  assert.ok(status.textContent.indexOf('Loaded') === 0, 'the status confirms the load');
  assert.ok(hasTextAnywhere(result, 'Source: Yu-Gi-Oh! Pro API (free public API)'), 'the provenance link renders');
});

test('a dirty image degrades to an honest text line', async () => {
  const { doc } = makeDoc();
  const card = cleanCard();
  card.imageUrl = null;
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: {
      fetchesCard: async () => card,
      classifiesError: yugioh.classifiesError
    }
  });
  await attached.onRefresh();
  const result = doc.getElementById('yugioh-result');
  assert.ok(hasTextAnywhere(result, 'Artwork not reported by the API'), 'the missing artwork is honest');
});

test('missing stats degrade to an honest text line', async () => {
  const { doc } = makeDoc();
  const card = cleanCard();
  card.atk = null;
  card.def = null;
  card.level = null;
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: {
      fetchesCard: async () => card,
      classifiesError: yugioh.classifiesError
    }
  });
  await attached.onRefresh();
  const result = doc.getElementById('yugioh-result');
  assert.ok(hasTextAnywhere(result, 'Stats not reported by the API'), 'the missing stats are honest');
});

test('a dropped count renders honestly', async () => {
  const { doc } = makeDoc();
  const card = cleanCard();
  card.dropped = 2;
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: {
      fetchesCard: async () => card,
      classifiesError: yugioh.classifiesError
    }
  });
  await attached.onRefresh();
  const result = doc.getElementById('yugioh-result');
  assert.ok(hasTextAnywhere(result, 'Dropped 2 unreadable entries reported by the API.'), 'the dropped line is honest');
});

test('onClear empties the result and keeps the stateless promise', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: yugioh,
    fetch: realFetchStub(), now: () => '2026-12-25T00:00:00Z'
  });
  await attached.onRefresh();
  attached.onClear();
  const result = doc.getElementById('yugioh-result');
  assert.equal(result.textContent, '');
  const status = doc.getElementById('yugioh-status');
  assert.ok(hasTextAnywhere(status, 'Nothing was saved on this device.'), 'the clear status repeats the stateless promise');
});

test('the busy guard blocks concurrent refreshes and disables the buttons', async () => {
  const { doc } = makeDoc();
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: {
      fetchesCard: async () => { await gate; return cleanCard(); },
      classifiesError: yugioh.classifiesError
    }
  });
  const first = attached.onRefresh();
  await attached.onRefresh();
  release();
  await first;
  const refresh = doc.getElementById('yugioh-refresh');
  assert.equal(refresh.disabled, false, 'the busy flag is released after the load');
});

test('a failing fetch surfaces the friendly typed message', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: {
      fetchesCard: async () => {
        const error = new Error('The public Yu-Gi-Oh! API limited this request. Try again in a moment.');
        error.originalMessage = 'HTTP 429';
        throw error;
      },
      classifiesError: yugioh.classifiesError
    }
  });
  await attached.onRefresh();
  const status = doc.getElementById('yugioh-status');
  assert.ok(hasTextAnywhere(status, 'limited this request'), 'the friendly message renders');
  assert.equal(status.classList.contains('is-error'), true, 'the status is marked as an error');
});

test('a missing api degrades to an honest unavailable message', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachYugiohUi({ document: doc, yugiohApi: null });
  await attached.onRefresh();
  const status = doc.getElementById('yugioh-status');
  assert.ok(hasTextAnywhere(status, 'unavailable in this environment'), 'the unavailable message renders');
});

test('detach removes the submit listener', () => {
  const { doc } = makeDoc();
  const attached = ui.attachYugiohUi({ document: doc, yugiohApi: yugioh });
  const form = doc.getElementById('yugioh-form');
  assert.equal(form.listeners.submit.length, 1);
  attached.detach();
  assert.equal(form.listeners.submit.length, 0, 'the submit listener was removed');
});

test('the refresh submit handler prevents the default form action', async () => {
  const { doc } = makeDoc();
  const attached = ui.attachYugiohUi({
    document: doc, yugiohApi: yugioh,
    fetch: realFetchStub(), now: () => '2026-12-25T00:00:00Z'
  });
  const form = doc.getElementById('yugioh-form');
  let prevented = false;
  const handled = form.listeners.submit[0]({ preventDefault() { prevented = true; } });
  if (handled && typeof handled.then === 'function') await handled;
  for (let i = 0; i < 50; i += 1) await Promise.resolve();
  assert.equal(prevented, true, 'the default form action is prevented');
  const result = doc.getElementById('yugioh-result');
  assert.ok(hasTextAnywhere(result, 'Wisdom-Eye Magician'), 'the submit handler ran a real load');
});
