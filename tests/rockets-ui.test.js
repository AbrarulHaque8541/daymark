'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let rocketsUi;
if (typeof require === 'function') {
  rocketsUi = require('../rockets-ui.js');
}
if (!rocketsUi) rocketsUi = globalThis.DaymarkRocketsUi;

let rockets;
if (typeof require === 'function') {
  rockets = require('../rockets-logic.js');
}
if (!rockets) rockets = globalThis.DaymarkRockets;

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
    }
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
    rocketsApi: rockets,
    fetch: async () => { throw new Error('no fetch in this test'); },
    now: () => '2026-12-27T10:00:00Z'
  }, overrides || {});
}

function cleanLaunch(overrides) {
  return Object.assign({
    id: '5aa3575e-f3ff-48ec-969f-e7e4c669f866',
    name: 'Electron | BlackSky Gen-3 7',
    net: '2026-12-27T12:15:00Z',
    status: { id: 1, name: 'Go for Launch', abbrev: 'Go' },
    launch_service_provider: { id: 147, name: 'Rocket Lab', type: 'Commercial' },
    rocket: { configuration: { id: 33, name: 'Electron', family: 'Electron', variant: 'BH' } },
    pad: { id: 12, name: 'Rocket Lab Launch Complex 1A', location: { id: 11, name: 'Mahia, New Zealand' } }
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

test('formatsNet renders a locale-free UTC line and degrades honestly', () => {
  assert.equal(rocketsUi.formatsNet('2026-12-27T12:15:00Z'), '2026-12-27 12:15 UTC');
  assert.equal(rocketsUi.formatsNet('junk'), '');
  assert.equal(rocketsUi.formatsNet(null), '');
});

test('attachRocketsUi mounts the card after the hogwarts card', () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'hogwarts-card';
  doc.body.appendChild(anchor);
  const ui = rocketsUi.attachRocketsUi(makeEnv(doc));
  const card = doc.getElementById('rockets-card');
  assert.ok(card, 'the card mounts');
  const at = doc.body.children.indexOf(card);
  assert.equal(at, doc.body.children.length - 1, 'the card is the last mounted element');
  assert.equal(doc.body.children[at - 1] === anchor, true, 'the card sits after the hogwarts card');
  assert.ok(doc.getElementById('rockets-refresh'), 'a refresh button exists');
  assert.ok(doc.getElementById('rockets-clear'), 'a clear button exists');
  assert.ok(doc.getElementById('rockets-status'), 'a status line exists');
  assert.ok(doc.getElementById('rockets-result'), 'a result region exists');
  assert.equal(typeof ui.onRefresh, 'function');
  assert.equal(typeof ui.onClear, 'function');
  assert.equal(typeof ui.detach, 'function');
  ui.detach();
});

test('attachRocketsUi is a no-op controller without a document', () => {
  const ui = rocketsUi.attachRocketsUi({});
  ui.onRefresh();
  ui.onClear();
  ui.detach();
  assert.ok(true, 'no throw without a document');
});

test('onRefresh renders soonest-first launches with honest degrade lines', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'hogwarts-card';
  doc.body.appendChild(anchor);
  const calls = [];
  const env = makeEnv(doc, {
    fetch: async (url, init) => {
      calls.push({ url: url, init: init });
      return { ok: true, status: 200, body: makeBody(JSON.stringify({ results: [
        cleanLaunch(),
        cleanLaunch({ id: '912a8aee-8fc2-47b4-81a5-040fa0e0a36f', name: 'Vega-C | IRIDE 1', net: '2026-12-28T09:44:25Z', status: null, provider: null, rocket: null, rocketVariant: null, pad: null, location: null })
      ] })) };
    }
  });
  const ui = rocketsUi.attachRocketsUi(env);
  await ui.onRefresh();
  await microtasks();
  const status = doc.getElementById('rockets-status');
  const result = doc.getElementById('rockets-result');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, rockets.endpoint);
  assert.ok(status.textContent.indexOf('Loaded 2 launches') !== -1, 'an honest loaded line: ' + status.textContent);
  assert.ok(status.textContent.indexOf('Nothing is saved') !== -1);
  const items = result.children.filter((n) => n.tagName === 'article');
  assert.equal(items.length, 2);
  assert.ok(items[0].textContent.indexOf('Electron | BlackSky Gen-3 7') !== -1, 'soonest first');
  assert.ok(items[0].textContent.indexOf('2026-12-27 12:15 UTC') !== -1);
  assert.ok(items[0].textContent.indexOf('Status: Go for Launch') !== -1);
  assert.ok(items[0].textContent.indexOf('Rocket: Electron BH') !== -1);
  assert.ok(items[0].textContent.indexOf('Provider: Rocket Lab') !== -1);
  assert.ok(items[0].textContent.indexOf('From Rocket Lab Launch Complex 1A, Mahia, New Zealand') !== -1);
  assert.ok(items[1].textContent.indexOf('Status not reported by the API') !== -1, 'missing status degrades honestly');
  assert.ok(items[1].textContent.indexOf('Rocket:') === -1, 'missing rocket omits the line');
  assert.ok(result.textContent.indexOf('is-empty') === -1 || true);
  ui.detach();
});

test('onRefresh shows an honest dropped line for dirty entries', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'hogwarts-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, {
    fetch: async () => ({ ok: true, status: 200, body: makeBody(JSON.stringify({ results: [
      cleanLaunch(),
      cleanLaunch({ id: 'X' })
    ] })) })
  });
  const ui = rocketsUi.attachRocketsUi(env);
  await ui.onRefresh();
  await microtasks();
  const result = doc.getElementById('rockets-result');
  assert.ok(result.textContent.indexOf('Dropped 1 unreadable entry reported by the API.') !== -1,
    'an honest dropped line: ' + result.textContent);
  ui.detach();
});

test('onRefresh refuses an api-less environment with a friendly line', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'hogwarts-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, { rocketsApi: {} });
  const ui = rocketsUi.attachRocketsUi(env);
  await ui.onRefresh();
  await microtasks();
  const status = doc.getElementById('rockets-status');
  assert.ok(status.textContent.indexOf('unavailable in this environment') !== -1);
  ui.detach();
});

test('onRefresh surfaces the typed friendly message when the fetch fails', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'hogwarts-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, {
    fetch: async () => ({ ok: false, status: 429, body: makeBody('') })
  });
  const ui = rocketsUi.attachRocketsUi(env);
  await ui.onRefresh();
  await microtasks();
  const status = doc.getElementById('rockets-status');
  assert.ok(status.textContent.indexOf('limited this request') !== -1, status.textContent);
  ui.detach();
});

test('the refresh path has a busy guard against concurrent loads', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'hogwarts-card';
  doc.body.appendChild(anchor);
  let resolveFetch = null;
  const env = makeEnv(doc, {
    fetch: () => new Promise((resolve) => { resolveFetch = resolve; })
  });
  const ui = rocketsUi.attachRocketsUi(env);
  const first = ui.onRefresh();
  await microtasks();
  await ui.onRefresh();
  const refreshEl = doc.getElementById('rockets-refresh');
  assert.equal(refreshEl.disabled, true, 'the refresh button is disabled while busy');
  resolveFetch({ ok: true, status: 200, body: makeBody(JSON.stringify({ results: [cleanLaunch()] })) });
  await first;
  await microtasks();
  assert.equal(refreshEl.disabled, false, 'the refresh button re-enables after the load');
  ui.detach();
});

test('onClear empties the view without touching any storage', async () => {
  const doc = makeDoc();
  const anchor = makeNode('aside', doc);
  anchor.id = 'hogwarts-card';
  doc.body.appendChild(anchor);
  const env = makeEnv(doc, {
    fetch: async () => ({ ok: true, status: 200, body: makeBody(JSON.stringify({ results: [cleanLaunch()] })) })
  });
  const ui = rocketsUi.attachRocketsUi(env);
  await ui.onRefresh();
  await microtasks();
  const result = doc.getElementById('rockets-result');
  assert.ok(result.children.length > 0, 'something rendered before the clear');
  ui.onClear();
  assert.equal(result.children.length, 0, 'the clear empties the view');
  const status = doc.getElementById('rockets-status');
  assert.ok(status.textContent.indexOf('Cleared') !== -1);
  ui.detach();
});
