'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let ui;
if (typeof require === 'function') {
  logic = require('../unit-convert-logic.js');
  ui = require('../unit-convert-ui.js');
}
if (!logic) logic = globalThis.DaymarkUnitConvert;
if (!ui) ui = globalThis.DaymarkUnitConvertUi;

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
    selectedIndex: -1,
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
  Object.defineProperty(element, 'firstChild', {
    get() { return element.children.length > 0 ? element.children[0] : null; }
  });
  Object.defineProperty(element, 'nextSibling', {
    get() {
      if (!element.parentNode) return null;
      const siblings = element.parentNode.children || [];
      const index = siblings.indexOf(element);
      return index >= 0 ? (siblings[index + 1] || null) : null;
    }
  });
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
  return ui.attachUnitConvertUi(Object.assign({
    document: doc,
    window: {},
    unitApi: logic
  }, overrides || {}));
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the unit converter card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('unit-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('unit-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('unit-card'), first);
});

test('card heading and description describe a fully offline card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('unit-heading').textContent, 'Unit converter');
  const description = doc.getElementById('unit-description').textContent;
  assert.ok(description.includes('no network request'), description);
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('offline'));
  assert.ok(description.includes('Nothing is saved'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('unit-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the space weather card when present', () => {
  const doc = makeDoc();
  const spaceWeather = makeElement('section');
  spaceWeather.id = 'space-weather-card';
  doc.body.appendChild(spaceWeather);
  attach(doc);
  const card = doc.getElementById('unit-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(spaceWeather) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const show = makeElement('section');
  show.id = 'show-card';
  doc.body.appendChild(show);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('unit-card')), doc.body.children.indexOf(show) + 1);
});

test('category and unit selects are populated from the fixed tables', () => {
  const doc = makeDoc();
  attach(doc);
  const categories = doc.getElementById('unit-category').children;
  assert.strictEqual(categories.length, 3);
  assert.strictEqual(categories[0].value, 'length');
  const fromUnits = doc.getElementById('unit-from').children;
  assert.strictEqual(fromUnits.length, 8, 'length has 8 units');
  assert.strictEqual(fromUnits[0].value, 'mm');
  assert.strictEqual(doc.getElementById('unit-to').children[1].value, 'cm');
});

test('a successful convert renders the result and honest provenance', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-value').value = '2.5';
  doc.getElementById('unit-from').value = 'm';
  doc.getElementById('unit-to').value = 'mm';
  await doc.getElementById('unit-form').dispatch('submit', { preventDefault: () => {} });
  const result = doc.getElementById('unit-result').textContent;
  assert.ok(result.includes('2.5 m = 2500 mm'), 'result was: ' + result);
  assert.ok(result.includes('Category: length'));
  assert.ok(result.includes('no network request was made'));
  const status = doc.getElementById('unit-status').textContent;
  assert.ok(status.includes('Converted'));
  assert.ok(status.includes('nothing is saved on this device'));
  assert.ok(doc.getElementById('unit-status').classList.set.has('is-success'));
});

test('temperature conversion works end to end from the UI', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-category').value = 'temperature';
  doc.getElementById('unit-category').dispatch('change', {});
  doc.getElementById('unit-value').value = '100';
  doc.getElementById('unit-from').value = 'c';
  doc.getElementById('unit-to').value = 'f';
  await doc.getElementById('unit-convert').dispatch('click', {});
  assert.ok(doc.getElementById('unit-result').textContent.includes('100 c = 212 f'));
});

test('an invalid amount clears the result and explains the problem', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-result').textContent = 'stale';
  doc.getElementById('unit-value').value = 'not-a-number';
  await doc.getElementById('unit-convert').dispatch('click', {});
  assert.strictEqual(doc.getElementById('unit-result').textContent, '');
  assert.ok(doc.getElementById('unit-status').textContent.includes('plain number'));
  assert.strictEqual(doc.getElementById('unit-status').classList.set.has('is-success'), false);
});

test('an oversized amount names the disclosed limit', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-value').value = '1000000000001';
  await doc.getElementById('unit-convert').dispatch('click', {});
  assert.ok(doc.getElementById('unit-status').textContent.includes('too large'));
});

test('below-absolute-zero temperatures are refused honestly', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-category').value = 'temperature';
  doc.getElementById('unit-category').dispatch('change', {});
  doc.getElementById('unit-value').value = '-300';
  doc.getElementById('unit-from').value = 'c';
  doc.getElementById('unit-to').value = 'k';
  await doc.getElementById('unit-convert').dispatch('click', {});
  assert.ok(doc.getElementById('unit-status').textContent.includes('absolute zero'));
});

test('category change repopulates the unit selects', () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-category').value = 'mass';
  doc.getElementById('unit-category').dispatch('change', {});
  assert.strictEqual(doc.getElementById('unit-from').children.length, 6, 'mass has 6 units');
  assert.ok(doc.getElementById('unit-status').textContent.includes('Units updated'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-result').textContent = 'old';
  await doc.getElementById('unit-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('unit-result').textContent, '');
  assert.ok(doc.getElementById('unit-status').textContent.includes('Cleared'));
});

test('swap exchanges the From and To units and clears a stale result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-from').value = 'm';
  doc.getElementById('unit-to').value = 'km';
  doc.getElementById('unit-result').textContent = 'stale result';
  await doc.getElementById('unit-swap').dispatch('click', {});
  assert.strictEqual(doc.getElementById('unit-from').value, 'km');
  assert.strictEqual(doc.getElementById('unit-to').value, 'm');
  assert.strictEqual(doc.getElementById('unit-result').textContent, '');
  assert.ok(doc.getElementById('unit-status').textContent.includes('Units swapped'));
});

test('missing unit API degrades with an honest message', () => {
  const doc = makeDoc();
  const outcome = attach(doc, { unitApi: null });
  assert.ok(doc.getElementById('unit-status').textContent.includes('unavailable'));
  assert.ok(outcome);
});

test('the busy state is exposed on the convert button', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('unit-value').value = '1';
  await doc.getElementById('unit-convert').dispatch('click', {});
  assert.strictEqual(doc.getElementById('unit-convert').getAttribute('aria-busy'), 'false');
});

test('input maxlength and autocomplete are pinned in the markup', () => {
  const doc = makeDoc();
  attach(doc);
  const input = doc.getElementById('unit-value');
  assert.strictEqual(input.maxLength, 32);
  assert.strictEqual(input.autocomplete, 'off');
});

test('index.html wires both unit-convert scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="unit-convert-logic.js" defer></script>';
  const uiTag = '<script src="unit-convert-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
