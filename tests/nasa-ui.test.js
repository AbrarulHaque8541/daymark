'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let nasaUi;
if (typeof require === 'function') {
  nasaUi = require('../nasa-ui.js');
}
if (!nasaUi) nasaUi = globalThis.DaymarkNasaUi;

let nasa;
if (typeof require === 'function') {
  nasa = require('../nasa-logic.js');
}
if (!nasa) nasa = globalThis.DaymarkNasa;

function makeNode(tag, doc) {
  const node = {
    tagName: tag,
    id: '',
    className: '',
    children: [],
    attributes: {},
    parentNode: null,
    textContentValue: '',
    listeners: {},
    href: '',
    disabled: false,
    focused: false,
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); node.className = Array.from(this._set).join(' '); },
      remove(c) { this._set.delete(c); node.className = Array.from(this._set).join(' '); },
      toggle(c, force) {
        const on = force === undefined ? !this._set.has(c) : !!force;
        if (on) this.add(c); else this.remove(c);
        return on;
      },
      contains(c) { return this._set.has(c); }
    },
    setAttribute(k, v) { node.attributes[k] = String(v); },
    getAttribute(k) { return node.attributes[k]; },
    appendChild(child) {
      node.children.push(child);
      child.parentNode = node;
      return child;
    },
    addEventListener(kind, fn) { (node.listeners[kind] = node.listeners[kind] || []).push(fn); },
    removeEventListener(kind, fn) {
      const list = node.listeners[kind] || [];
      const at = list.indexOf(fn);
      if (at !== -1) list.splice(at, 1);
    },
    focus() { node.focused = true; }
  };
  Object.defineProperty(node, 'textContent', {
    get() {
      if (node.children.length > 0) {
        return node.children.map((child) => child.textContent).join('');
      }
      return node.textContentValue;
    },
    set(value) {
      node.textContentValue = String(value);
      node.children.length = 0;
    }
  });
  if (doc) doc.registry.push(node);
  return node;
}

function makeDoc() {
  const doc = { registry: [] };
  doc.createElement = (tag) => makeNode(tag, doc);
  doc.body = makeNode('body', null);
  doc.getElementById = (id) => {
    const found = doc.registry.filter((n) => n.id === id);
    return found.length > 0 ? found[found.length - 1] : null;
  };
  return doc;
}

function makeEnv(doc, overrides) {
  return Object.assign({
    document: doc,
    nasaApi: nasa,
    fetch: async () => { throw new Error('no fetch in this test'); },
    now: () => '2026-12-27T10:00:00Z'
  }, overrides || {});
}

function makeBody(text) {
  const bytes = new TextEncoder().encode(text);
  let sent = false;
  return {
    getReader() {
      return {
        read() {
          if (sent) return Promise.resolve({ done: true });
          sent = true;
          return Promise.resolve({ done: false, value: bytes });
        },
        cancel() { return Promise.resolve(); }
      };
    },
    cancel() { return Promise.resolve(); }
  };
}

async function microtasks() {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

test('formatsStamp renders a locale-free UTC line and degrades honestly', () => {
  assert.equal(nasaUi.formatsStamp('2022-11-11T00:00:00Z'), '2022-11-11 00:00 UTC');
  assert.equal(nasaUi.formatsStamp('junk'), '');
  assert.equal(nasaUi.formatsStamp(null), '');
});

test('attachNasaUi mounts the card after the rockets card', () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'rockets-card';
  doc.body.appendChild(anchor);
  const ui = nasaUi.attachNasaUi(makeEnv(doc));
  const card = doc.getElementById('nasa-card');
  assert.ok(card, 'the card mounts');
  const at = doc.body.children.indexOf(card);
  assert.equal(at, doc.body.children.length - 1, 'the card is the last mounted element');
  assert.equal(doc.body.children[at - 1] === anchor, true, 'the card sits after the rockets card');
  assert.ok(doc.getElementById('nasa-refresh'), 'a refresh button exists');
  assert.ok(doc.getElementById('nasa-clear'), 'a clear button exists');
  assert.ok(doc.getElementById('nasa-status'), 'a status line exists');
  assert.ok(doc.getElementById('nasa-result'), 'a result region exists');
  assert.equal(typeof ui.onRefresh, 'function');
  assert.equal(typeof ui.onClear, 'function');
  assert.equal(typeof ui.detach, 'function');
  ui.detach();
});

test('attachNasaUi is a no-op controller without a document', () => {
  const ui = nasaUi.attachNasaUi({});
  ui.onRefresh();
  ui.onClear();
  ui.detach();
  assert.ok(true, 'no throw without a document');
});

test('onRefresh renders newest-first entries with a validated image and honest degrade lines', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'rockets-card';
  doc.body.appendChild(anchor);
  const calls = [];
  const env = makeEnv(doc, {
    fetch: async (url, init) => {
      calls.push({ url: url, init: init });
      return { ok: true, status: 200, body: makeBody(JSON.stringify({ collection: { items: [
        { links: [{ href: 'https://images-assets.nasa.gov/image/PIA25433/PIA25433~thumb.jpg', rel: 'preview' }],
          data: [{ nasa_id: 'PIA25433', title: 'Eagle Nebula in Infrared', date_created: '2022-11-11T00:00:00Z', center: 'JPL', description: 'Dusty pillars in infrared.', keywords: ['nebula', 'WISE'] }] },
        { links: [{ href: 'https://evil.example/nope.jpg' }],
          data: [{ nasa_id: 'GSFC_20171208_Archive_e001861', title: 'Aurora from the ISS', date_created: '2017-12-08T00:00:00Z' }] }
      ] } })) };
    }
  });
  const ui = nasaUi.attachNasaUi(env);
  await ui.onRefresh();
  await microtasks();
  const status = doc.getElementById('nasa-status');
  const result = doc.getElementById('nasa-result');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, nasa.endpoint);
  assert.ok(status.textContent.indexOf('Loaded 2 images') !== -1, 'an honest loaded line: ' + status.textContent);
  assert.ok(status.textContent.indexOf('Nothing is saved') !== -1);
  assert.equal(status.focused, true, 'status receives focus after a successful load');
  const items = result.children.filter((n) => n.tagName === 'article');
  assert.equal(items.length, 2);
  assert.ok(items[0].textContent.indexOf('Eagle Nebula in Infrared') !== -1, 'newest first');
  assert.ok(items[0].textContent.indexOf('2022-11-11 00:00 UTC') !== -1);
  assert.ok(items[0].textContent.indexOf('Center: JPL') !== -1);
  assert.ok(items[0].textContent.indexOf('Keywords: nebula, WISE') !== -1);
  const firstImages = items[0].children.filter((n) => n.tagName === 'img');
  assert.equal(firstImages.length, 1, 'the validated image renders');
  assert.equal(firstImages[0].attributes.src, 'https://images-assets.nasa.gov/image/PIA25433/PIA25433~thumb.jpg');
  assert.equal(firstImages[0].attributes.loading, 'lazy');
  assert.equal(firstImages[0].attributes.referrerpolicy, 'no-referrer');
  const secondImages = items[1].children.filter((n) => n.tagName === 'img');
  assert.equal(secondImages.length, 0, 'a refused image never renders');
  ui.detach();
});

test('onRefresh shows an honest dropped line for dirty entries', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'rockets-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, {
    fetch: async () => ({ ok: true, status: 200, body: makeBody(JSON.stringify({ collection: { items: [
      { data: [{ nasa_id: 'PIA25433', title: 'T' }] },
      { data: [{ nasa_id: 'bad id!', title: 'x' }] }
    ] } })) })
  });
  const ui = nasaUi.attachNasaUi(env);
  await ui.onRefresh();
  await microtasks();
  const result = doc.getElementById('nasa-result');
  assert.ok(result.textContent.indexOf('Dropped 1 unreadable entry reported by the API.') !== -1,
    'an honest dropped line: ' + result.textContent);
  ui.detach();
});

test('onRefresh refuses an api-less environment with a friendly line', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'rockets-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, { nasaApi: {} });
  const ui = nasaUi.attachNasaUi(env);
  await ui.onRefresh();
  await microtasks();
  const status = doc.getElementById('nasa-status');
  assert.ok(status.textContent.indexOf('unavailable in this environment') !== -1);
  ui.detach();
});

test('onRefresh surfaces the typed friendly message when the fetch fails', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'rockets-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, {
    fetch: async () => ({ ok: false, status: 429, body: makeBody('') })
  });
  const ui = nasaUi.attachNasaUi(env);
  await ui.onRefresh();
  await microtasks();
  const status = doc.getElementById('nasa-status');
  assert.ok(status.textContent.indexOf('limited this request') !== -1, status.textContent);
  ui.detach();
});

test('the refresh path has a busy guard against concurrent loads', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'rockets-card';
  doc.body.appendChild(anchor);
  let resolveFetch = null;
  const env = makeEnv(doc, {
    fetch: () => new Promise((resolve) => { resolveFetch = resolve; })
  });
  const ui = nasaUi.attachNasaUi(env);
  const first = ui.onRefresh();
  await microtasks();
  await ui.onRefresh();
  const refreshEl = doc.getElementById('nasa-refresh');
  assert.equal(refreshEl.disabled, true, 'the refresh button is disabled while busy');
  resolveFetch({ ok: true, status: 200, body: makeBody(JSON.stringify({ collection: { items: [
    { data: [{ nasa_id: 'PIA25433', title: 'T' }] }
  ] } })) });
  await first;
  await microtasks();
  assert.equal(refreshEl.disabled, false, 'the refresh button re-enables after the load');
  ui.detach();
});

test('onClear empties the view without touching any storage', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'rockets-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, {
    fetch: async () => ({ ok: true, status: 200, body: makeBody(JSON.stringify({ collection: { items: [
      { data: [{ nasa_id: 'PIA25433', title: 'T' }] }
    ] } })) })
  });
  const ui = nasaUi.attachNasaUi(env);
  await ui.onRefresh();
  await microtasks();
  const result = doc.getElementById('nasa-result');
  assert.ok(result.children.length > 0, 'something rendered before the clear');
  ui.onClear();
  assert.equal(result.children.length, 0, 'the clear empties the view');
  const status = doc.getElementById('nasa-status');
  assert.ok(status.textContent.indexOf('Cleared') !== -1);
  ui.detach();
});
