'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../norris-ui.js');
}
if (!ui) ui = globalThis.DaymarkNorrisUi;

function createDocument() {
  const elements = {};
  const listeners = {};
  function createElement(tag) {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      children: [],
      attributes: {},
      classList: {
        toggle(name, force) {
          if (force === undefined) force = !this.contains(name);
          if (force) this.add(name); else this.remove(name);
        },
        add(name) { this._set = this._set || new Set(); this._set.add(name); },
        remove(name) { if (this._set) this._set.delete(name); },
        contains(name) { return this._set && this._set.has(name); }
      },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      getAttribute(name) { return this.attributes[name]; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
        return child;
      },
      addEventListener(type, fn) {
        listeners[el.id + ':' + type] = listeners[el.id + ':' + type] || [];
        listeners[el.id + ':' + type].push(fn);
      },
      get firstChild() { return this.children[0] || null; }
    };
    return el;
  }
  const doc = {
    getElementById(id) { return elements[id] || null; },
    createElement,
    body: createElement('body'),
    readyState: 'complete'
  };
  doc.body.appendChild = function(child) { this.children.push(child); elements[child.id] = child; return child; };
  const originalGet = doc.getElementById.bind(doc);
  doc.getElementById = function(id) {
    if (elements[id]) return elements[id];
    function find(el) {
      if (el.id === id) return el;
      for (const c of el.children || []) {
        const found = find(c);
        if (found) return found;
      }
      return null;
    }
    return find(doc.body) || null;
  };
  return { doc, elements, listeners };
}

test('ensureCard injects the norris card after show-card when present', () => {
  const { doc } = createDocument();
  const show = doc.createElement('aside');
  show.id = 'show-card';
  doc.body.appendChild(show);
  const card = ui.ensureCard(doc);
  assert.strictEqual(card.id, 'norris-card');
  assert.ok(doc.getElementById('norris-heading'));
  assert.ok(doc.getElementById('norris-check'));
  assert.ok(doc.getElementById('norris-status'));
});

test('attachNorrisUi wires Check and Clear without storage', async () => {
  const { doc, listeners } = createDocument();
  let fetched = false;
  const fakeApi = {
    fetchesNorris: async () => { fetched = true; return { fact: 'Test fact.', factTruncated: false }; },
    classifiesError: () => null
  };
  const attached = ui.attachNorrisUi({
    document: doc,
    norrisApi: fakeApi,
    fetch: async () => ({ ok: true }),
    now: () => '2026-12-04T02:00:00Z'
  });
  assert.ok(attached.onCheck);
  const form = doc.getElementById('norris-form');
  assert.ok(form);
  await attached.onCheck();
  assert.strictEqual(fetched, true);
  const status = doc.getElementById('norris-status');
  assert.ok(status.textContent.includes('Updated'));
  assert.ok(status.classList.contains('is-success'));
  attached.onClear();
  assert.ok(status.textContent.includes('Cleared'));
});

test('busy guard prevents concurrent checks', async () => {
  const { doc } = createDocument();
  let calls = 0;
  const fakeApi = {
    fetchesNorris: async () => {
      calls += 1;
      await new Promise(r => setTimeout(r, 10));
      return { fact: 'Slow.', factTruncated: false };
    },
    classifiesError: () => null
  };
  const attached = ui.attachNorrisUi({
    document: doc,
    norrisApi: fakeApi,
    fetch: async () => ({})
  });
  const p1 = attached.onCheck();
  const p2 = attached.onCheck();
  await Promise.all([p1, p2]);
  assert.strictEqual(calls, 1);
});
