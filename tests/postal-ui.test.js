'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const postalUi = require('../postal-ui.js');

const rootDir = path.join(__dirname, '..');
const markup = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const requiredList = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'postal-ui.js'), 'utf8');

function utf8Bytes(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) {
        code = 0x10000 + ((code - 0xD800) * 0x400) + (next - 0xDC00);
        i += 1;
      }
    }
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F));
    else if (code < 0x10000) bytes.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F));
    else bytes.push(0xF0 | (code >> 18), 0x80 | ((code >> 12) & 0x3F), 0x80 | (code & 0x3F));
  }
  return new Uint8Array(bytes);
}

function streamResponse(text, opts) {
  const o = opts || {};
  let given = o.ok === false ? undefined : text;
  return {
    ok: !o || o.ok !== false,
    status: o.status === undefined ? 200 : o.status,
    headers: { get: () => null },
    body: {
      getReader() {
        return {
          releaseLock() {},
          async read() {
            if (given === undefined || given === null) return { done: true };
            const chunk = given;
            given = null;
            return { value: utf8Bytes(chunk), done: false };
          }
        };
      }
    }
  };
}

const FIXTURE = JSON.stringify({
  country: 'United States',
  'country abbreviation': 'US',
  'post code': '90210',
  places: [
    { 'place name': 'Beverly Hills', longitude: '-118.4065', latitude: '34.0901', state: 'California', 'state abbreviation': 'CA' }
  ]
});

function makeElement(registry) {
  const el = {
    children: [],
    handlers: {},
    value: '',
    disabled: false,
    textContent: '',
    parentNode: null,
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute(name, v) { this['attr:' + name] = v; },
    getAttribute(name) { return this['attr:' + name]; },
    removeAttribute(name) { delete this['attr:' + name]; },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    insertBefore(child, ref) {
      child.parentNode = this;
      const i = ref ? this.children.indexOf(ref) : -1;
      if (i === -1) this.children.push(child);
      else this.children.splice(i, 0, child);
      return child;
    },
    addEventListener(name, fn) { (this.handlers[name] = this.handlers[name] || []).push(fn); },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i !== -1) this.children.splice(i, 1);
    }
  };
  if (registry) {
    Object.defineProperty(el, 'id', {
      configurable: true,
      get() { return el.__id; },
      set(v) { el.__id = v; if (v) registry.set(v, el); }
    });
  }
  return el;
}

function makeDoc(seedIds) {
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    body: makeElement(),
    getElementById: (id) => byId.get(id) || null,
    createElement: () => makeElement(byId),
    addEventListener() {}
  };
  for (const id of seedIds || []) {
    const host = makeElement(byId);
    host.children = [];
    host.parentNode = makeElement();
    host.id = id;
  }
  doc.__byId = byId;
  return doc;
}

test('the postal card is wired into index.html and the test inventory', () => {
  assert.match(markup, /<script src="postal-logic\.js" defer><\/script>/);
  assert.match(markup, /<script src="postal-ui\.js" defer><\/script>/);
  assert.match(requiredList, /tests\/postal-logic\.test\.js/);
  assert.match(requiredList, /tests\/postal-ui\.test\.js/);
});

test('the postal card never reads or writes device storage', () => {
  assert.doesNotMatch(uiSource, /localStorage/);
  assert.doesNotMatch(uiSource, /sessionStorage/);
  assert.match(uiSource, /CARD_ID = 'postal-card'/);
});

test('booting the module without a real page never throws or touches storage', () => {
  const runner = new Function('module', 'require', 'window', 'document', uiSource);
  assert.doesNotThrow(() => runner({ exports: {} }, () => null, undefined, undefined));
});

test('ensureCard is idempotent and lands after the country card anchor', () => {
  const doc = makeDoc(['country-card']);
  const first = postalUi.ensureCard(doc);
  const second = postalUi.ensureCard(doc);
  assert.ok(second === first);
  const anchor = doc.__byId.get('country-card');
  assert.ok(anchor.parentNode.children.indexOf(first) !== -1);
  assert.ok(doc.getElementById('postal-result'));
});

test('the country selector lists the supported countries with the default first', () => {
  const doc = makeDoc(['country-card']);
  postalUi.attachPostalUi({ document: doc, postalApi: require('../postal-logic.js') });
  const select = doc.getElementById('postal-country');
  assert.ok(select);
  assert.ok(select.children.length >= 2);
  assert.equal(select.children[0].value, 'in');
  assert.equal(select.value, 'in');
  assert.equal(select.children[1].value, 'us');
});

test('a successful lookup renders the places and an honest status', async () => {
  const doc = makeDoc(['country-card']);
  const ui = postalUi.attachPostalUi({
    document: doc,
    postalApi: require('../postal-logic.js'),
    fetch: async () => streamResponse(FIXTURE),
    now: () => '2026-12-09T05:20:00Z'
  });
  doc.getElementById('postal-country').value = 'us';
  doc.getElementById('postal-code').value = '90210';
  await ui.onCheck();
  const result = doc.getElementById('postal-result');
  const items = result.children.filter((c) => c.className === 'feed-item');
  assert.equal(items.length, 1);
  assert.match(items[0].children[0].textContent, /Beverly Hills/);
  assert.match(items[0].children[1].textContent, /California/);
  assert.match(items[0].children[1].textContent, /34\.0901, -118\.4065/);
  assert.match(items[0].children[2].textContent, /code 90210/);
  const statusText = doc.getElementById('postal-status').textContent;
  assert.match(statusText, /not saved on this device/);
});

test('without fetch the card says so instead of guessing', () => {
  const doc = makeDoc(['country-card']);
  postalUi.attachPostalUi({ document: doc, postalApi: require('../postal-logic.js') });
  assert.match(doc.getElementById('postal-status').textContent, /fetch is unavailable/);
});

test('without the logic API the card degrades honestly', () => {
  const doc = makeDoc(['country-card']);
  postalUi.attachPostalUi({ document: doc, postalApi: null });
  assert.match(doc.getElementById('postal-status').textContent, /Postal lookup is unavailable\./);
});

test('a concurrent second Check is skipped by the busy guard', async () => {
  const doc = makeDoc(['country-card']);
  let calls = 0;
  const ui = postalUi.attachPostalUi({
    document: doc,
    postalApi: {
      fetchPostal: async () => { calls += 1; await Promise.resolve(); return { version: 1, places: [], placesOmitted: 0, truncatedFields: 0, fetchedAt: '2026-12-09T05:20:00Z' }; },
      classifyPostalError: () => null
    },
    fetch: async () => streamResponse('{}')
  });
  doc.getElementById('postal-country').value = 'us';
  doc.getElementById('postal-code').value = '90210';
  await Promise.all([ui.onCheck(), ui.onCheck()]);
  assert.equal(calls, 1);
});

test('a not-found reply is explained in plain words and the view is cleared', async () => {
  const doc = makeDoc(['country-card']);
  const ui = postalUi.attachPostalUi({
    document: doc,
    postalApi: require('../postal-logic.js'),
    fetch: async () => streamResponse('', { ok: false, status: 404 })
  });
  doc.getElementById('postal-country').value = 'in';
  doc.getElementById('postal-code').value = '629702';
  await ui.onCheck();
  assert.match(doc.getElementById('postal-status').textContent, /No place found/);
  assert.equal(doc.getElementById('postal-result').children.length, 0);
});

test('an invalid code is refused before any network request', async () => {
  const doc = makeDoc(['country-card']);
  let calls = 0;
  const ui = postalUi.attachPostalUi({
    document: doc,
    postalApi: require('../postal-logic.js'),
    fetch: async () => { calls += 1; return streamResponse(FIXTURE); }
  });
  doc.getElementById('postal-country').value = 'in';
  doc.getElementById('postal-code').value = '11-001';
  await ui.onCheck();
  assert.equal(calls, 0);
  assert.match(doc.getElementById('postal-status').textContent, /2 and 10 characters/);
});

test('Clear empties the view and keeps the honest status', () => {
  const doc = makeDoc(['country-card']);
  const ui = postalUi.attachPostalUi({ document: doc, postalApi: null });
  ui.onClear();
  assert.equal(doc.getElementById('postal-result').children.length, 0);
  assert.match(doc.getElementById('postal-status').textContent, /Cleared/);
});

test('omitted places are disclosed in the result, not silently dropped', async () => {
  const payload = JSON.parse(FIXTURE);
  const base = payload.places[0];
  payload.places = [base];
  for (let i = 0; i < 5; i += 1) {
    payload.places.push({ 'place name': 'Filler ' + i, longitude: '-118.0', latitude: '34.0', state: 'California', 'state abbreviation': 'CA' });
  }
  const doc = makeDoc(['country-card']);
  const ui = postalUi.attachPostalUi({
    document: doc,
    postalApi: require('../postal-logic.js'),
    fetch: async () => streamResponse(JSON.stringify(payload)),
    now: () => '2026-12-09T05:20:00Z'
  });
  doc.getElementById('postal-country').value = 'us';
  doc.getElementById('postal-code').value = '90210';
  await ui.onCheck();
  const result = doc.getElementById('postal-result');
  const items = result.children.filter((c) => c.className === 'feed-item');
  assert.equal(items.length, 5);
  const notes = result.children.filter((c) => c.className === 'feed-item-summary');
  assert.ok(notes.some((n) => /further matching place/.test(n.textContent)));
});
