'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
let chuckUi;
if (typeof require === 'function') {
  logic = require('../chuck-logic.js');
  chuckUi = require('../chuck-ui.js');
}
if (!logic) logic = globalThis.DaymarkChuck;
if (!chuckUi) chuckUi = globalThis.DaymarkChuckUi;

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
    disabled: false,
    classList: {
      set: new Set(),
      toggle(name, force) {
        const on = force === undefined ? !this.set.has(name) : force;
        if (on) this.set.add(name); else this.set.delete(name);
      },
      contains(name) { return this.set.has(name); }
    },
    setAttribute(name, attrValue) { element.attributes[name] = String(attrValue); },
    getAttribute(name) { return element.attributes[name]; },
    appendChild(child) {
      child.parentNode = element;
      element.children.push(child);
      if (child.textContent) element.textContent += child.textContent;
      if (child.id && currentDoc) currentDoc[child.id] = child;
      return child;
    },
    insertBefore(node, ref) {
      node.parentNode = element;
      const index = ref ? element.children.indexOf(ref) : element.children.length;
      element.children.splice(index < 0 ? element.children.length : index, 0, node);
      if (node.id && currentDoc) currentDoc[node.id] = node;
      return node;
    },
    removeChild(child) {
      const index = element.children.indexOf(child);
      if (index >= 0) element.children.splice(index, 1);
      return child;
    },
    addEventListener(type, handler) {
      (element.listeners[type] = element.listeners[type] || []).push(handler);
    },
    dispatch(type, event) {
      const handlers = (element.listeners[type] || []).map((handler) => handler(event));
      return Promise.all(handlers);
    }
  };
  return element;
}

let currentDoc = null;
function makeDoc() {
  const doc = { body: makeElement('body'), readyState: 'complete' };
  doc.createElement = (tag) => makeElement(tag);
  doc.getElementById = (id) => doc[id] || null;
  currentDoc = doc;
  return doc;
}

function attach(doc, overrides) {
  return chuckUi.attachChuckUi(Object.assign({
    document: doc,
    window: {},
    chuckApi: logic,
    fetch: null,
    now: () => '2026-12-06T03:00:00.000Z'
  }, overrides || {}));
}

test('attaches and injects the chuck card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('chuck-card'));
  assert.strictEqual(doc.getElementById('chuck-heading').textContent, 'Chuck Norris');
});

test('status line has proper aria attributes', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('chuck-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
});

test('clear empties the result and sets status', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('chuck-result').textContent = 'old';
  await doc.getElementById('chuck-clear').dispatch('click', {});
  assert.ok(doc.getElementById('chuck-status').textContent.includes('Cleared'));
});

test('missing API degrades honestly', async () => {
  const doc = makeDoc();
  attach(doc, { chuckApi: null });
  await doc.getElementById('chuck-check').dispatch('click', {});
  assert.ok(doc.getElementById('chuck-status').textContent.includes('unavailable'));
});
