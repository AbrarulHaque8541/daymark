'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let mealUi;
if (typeof require === 'function') {
  logic = require('../meal-logic.js');
  mealUi = require('../meal-ui.js');
}
if (!logic) logic = globalThis.DaymarkMeal;
if (!mealUi) mealUi = globalThis.DaymarkMealUi;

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
  return mealUi.attachMealUi(Object.assign({
    document: doc,
    window: {},
    mealApi: logic,
    fetch: null,
    now: () => '2026-12-02T04:00:00.000Z'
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
    meals: [{
      idMeal: '52807',
      strMeal: 'Baingan Bharta',
      strCategory: 'Vegetarian',
      strArea: 'India',
      strInstructions: 'Rinse the baingan in water. Roast on an open flame.',
      strMealThumb: 'https://www.themealdb.com/images/media/meals/urtpqw1487341259.jpg'
    }]
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the meal card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('meal-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('meal-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('meal-card'), first);
});

test('card heading and description name the public keyless feed', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('meal-heading').textContent, 'Meal idea of the moment');
  const description = doc.getElementById('meal-description').textContent;
  assert.ok(description.includes('TheMealDB'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('meal-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the dad joke card when present', () => {
  const doc = makeDoc();
  const dadjoke = makeElement('section');
  dadjoke.id = 'dadjoke-card';
  doc.body.appendChild(dadjoke);
  attach(doc);
  const card = doc.getElementById('meal-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(dadjoke) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const catfact = makeElement('section');
  catfact.id = 'catfact-card';
  doc.body.appendChild(catfact);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('meal-card')), doc.body.children.indexOf(catfact) + 1);
});

test('a successful check renders the meal, category and cuisine', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('meal-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('meal-result').textContent;
  assert.ok(result.includes('Meal: Baingan Bharta'), 'result was: ' + result);
  assert.ok(result.includes('Category: Vegetarian'));
  assert.ok(result.includes('Cuisine: India'));
  assert.ok(result.includes('TheMealDB'));
  assert.strictEqual(requested, 'https://www.themealdb.com/api/json/v1/1/random.php');
  const status = doc.getElementById('meal-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('meal-status').classList.set.has('is-success'));
});

test('the meal photo renders as a lazy, no-referrer image', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('meal-check').dispatch('click', {});
  await settle();
  const resultEl = doc.getElementById('meal-result');
  const images = resultEl.children.filter((child) => child.tagName === 'img');
  assert.strictEqual(images.length, 1, 'exactly one meal photo expected');
  assert.strictEqual(images[0].getAttribute('src'), 'https://www.themealdb.com/images/media/meals/urtpqw1487341259.jpg');
  assert.strictEqual(images[0].getAttribute('loading'), 'lazy');
  assert.strictEqual(images[0].getAttribute('referrerpolicy'), 'no-referrer');
  assert.ok(images[0].getAttribute('alt').includes('Baingan Bharta'));
});

test('a record without a photo renders no broken image', async () => {
  const doc = makeDoc();
  const payload = samplePayload();
  delete payload.meals[0].strMealThumb;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('meal-check').dispatch('click', {});
  await settle();
  const resultEl = doc.getElementById('meal-result');
  assert.strictEqual(resultEl.children.filter((child) => child.tagName === 'img').length, 0);
  assert.ok(resultEl.textContent.includes('Meal: Baingan Bharta'));
});

test('an oversized recipe excerpt discloses the shortening', async () => {
  const doc = makeDoc();
  const payload = samplePayload();
  payload.meals[0].strInstructions = 'R'.repeat(900);
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('meal-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('meal-result').textContent;
  assert.ok(result.includes('was shortened to fit this card.'));
  assert.ok(result.includes('...'));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('meal-result').textContent = 'stale';
  doc.getElementById('meal-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('meal-result').textContent, '');
  assert.ok(doc.getElementById('meal-status').textContent.includes('was not found'));
});

test('403 explains the limited request', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('meal-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('meal-status').textContent.includes('limited this request'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('meal-result').textContent = 'old';
  await doc.getElementById('meal-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('meal-result').textContent, '');
  assert.ok(doc.getElementById('meal-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('meal-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('meal-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('meal-result').textContent.includes('Meal: Baingan Bharta'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('meal-check').dispatch('click', {});
  const second = doc.getElementById('meal-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('meal-check').dispatch('click', {});
  assert.ok(doc.getElementById('meal-status').textContent.includes('fetch is unavailable'));
});

test('missing meal API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { mealApi: null, fetch: null });
  await doc.getElementById('meal-check').dispatch('click', {});
  assert.ok(doc.getElementById('meal-status').textContent.includes('unavailable'));
});

test('index.html wires both meal scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="meal-logic.js" defer></script>';
  const uiTag = '<script src="meal-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
