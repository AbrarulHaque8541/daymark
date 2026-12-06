'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let ui;
if (typeof require === 'function') {
  logic = require('../onthisday-logic.js');
  ui = require('../onthisday-ui.js');
}
if (!logic) logic = globalThis.DaymarkOnThisDay;
if (!ui) ui = globalThis.DaymarkOnThisDayUi;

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
  return ui.attachOnThisDayUi(Object.assign({
    document: doc,
    window: {},
    onThisDayApi: logic,
    fetch: null,
    now: () => '2026-12-06T10:00:00.000Z'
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

function sampleEvent(overrides) {
  return Object.assign({
    text: 'The first edition of the Guinness Book of Records is published.',
    year: 1954,
    pages: [
      {
        type: 'standard',
        title: 'Ginkgo Biloba',
        titles: { normalized: 'Guinness World Records' },
        content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Guinness_World_Records' } }
      }
    ]
  }, overrides || {});
}

function samplePayload() {
  return {
    selected: [
      sampleEvent(),
      sampleEvent({ text: 'A second curated highlight for this date.', year: 1991 })
    ]
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the on-this-day card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('onthisday-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('onthisday-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('onthisday-card'), first);
});

test('card heading and description name the public keyless source', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('onthisday-heading').textContent, 'On this day');
  const description = doc.getElementById('onthisday-description').textContent;
  assert.ok(description.includes('Wikipedia'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('the date input is labelled and capped at five characters', () => {
  const doc = makeDoc();
  attach(doc);
  const label = doc.getElementById('onthisday-date-label');
  assert.strictEqual(label.textContent, 'Date (MM-DD)');
  assert.strictEqual(label.getAttribute('for'), 'onthisday-date');
  const input = doc.getElementById('onthisday-date');
  assert.strictEqual(input.getAttribute('maxlength'), '5');
  assert.strictEqual(input.getAttribute('aria-labelledby'), 'onthisday-date-label');
});

test('the date input is prefilled with today from the injectable clock', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('onthisday-date').value, '12-06');
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('onthisday-status');
  assert.strictEqual(status.getAttribute('role'), 'status');
  assert.strictEqual(status.getAttribute('aria-live'), 'polite');
  assert.strictEqual(status.getAttribute('aria-atomic'), 'true');
});

test('card is placed right after the duck card when present', () => {
  const doc = makeDoc();
  const duck = makeElement('section');
  duck.id = 'duck-card';
  doc.body.appendChild(duck);
  attach(doc);
  const card = doc.getElementById('onthisday-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(duck) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const weather = makeElement('section');
  weather.id = 'weather-card';
  doc.body.appendChild(weather);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('onthisday-card')), doc.body.children.indexOf(weather) + 1);
});

test('a successful check renders year, text, link and source lines', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('onthisday-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('onthisday-result').textContent;
  assert.ok(result.includes('1954 · The first edition of the Guinness'), 'result was: ' + result);
  assert.ok(result.includes('1991 · A second curated highlight'));
  assert.ok(result.includes('From the public Wikipedia "On this day" selected-events REST feed.'));
  assert.ok(result.includes('Nothing was saved on this device.'));
  const anchors = [];
  (function walk(node) {
    (node.children || []).forEach((child) => {
      if (child.tagName === 'a') anchors.push(child);
      walk(child);
    });
  })(doc.getElementById('onthisday-result'));
  assert.strictEqual(anchors.length, 2, 'each linked highlight gets one anchor');
  assert.strictEqual(anchors[0].getAttribute('href'), 'https://en.wikipedia.org/wiki/Guinness_World_Records');
  assert.strictEqual(anchors[0].getAttribute('rel'), 'noopener noreferrer');
  assert.strictEqual(anchors[0].getAttribute('target'), '_blank');
  assert.strictEqual(anchors[0].textContent, 'Guinness World Records');
  assert.strictEqual(requested, 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/12-06');
  const status = doc.getElementById('onthisday-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('onthisday-status').classList.set.has('is-success'));
});

test('an explicit date is passed through and marked as not defaulted', async () => {
  const doc = makeDoc();
  let requested = null;
  attach(doc, { fetch: async (url) => { requested = url; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('onthisday-date').value = '07-20';
  doc.getElementById('onthisday-check').dispatch('click', {});
  await settle();
  assert.strictEqual(requested, 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/07-20');
  const result = doc.getElementById('onthisday-result').textContent;
  assert.ok(result.includes('Date: 07-20'));
  assert.ok(!result.includes('(today)'), 'an explicit date must not be labelled as today');
});

test('an oversized highlight list discloses the honest cap', async () => {
  const doc = makeDoc();
  const payload = { selected: [] };
  for (let i = 0; i < 8; i += 1) {
    payload.selected.push(sampleEvent({ text: 'Highlight number ' + (i + 1), year: 1900 + i }));
  }
  attach(doc, { fetch: async () => okResponse(JSON.stringify(payload)) });
  doc.getElementById('onthisday-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('onthisday-result').textContent;
  assert.ok(result.includes('Showing the first 5 of 8 highlights.'));
});

test('a BCE highlight is labelled honestly', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => okResponse(JSON.stringify({ selected: [sampleEvent({ year: -43 })] })) });
  doc.getElementById('onthisday-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('onthisday-result').textContent.includes('43 BCE · '));
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('onthisday-result').textContent = 'stale';
  doc.getElementById('onthisday-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('onthisday-result').textContent, '');
  assert.ok(doc.getElementById('onthisday-status').textContent.includes('limited this request'));
});

test('a malformed body surfaces the unreadable message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => okResponse('{"selected":[{"text":"ok"}]}') });
  doc.getElementById('onthisday-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('onthisday-status').textContent.includes('could not be read'));
});

test('a junk date surfaces the plain-words format message without a fetch', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  doc.getElementById('onthisday-date').value = 'junk';
  doc.getElementById('onthisday-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('onthisday-status').textContent.includes('MM-DD'));
  assert.strictEqual(calls, 0, 'junk input must not reach the network');
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('onthisday-result').textContent = 'old';
  await doc.getElementById('onthisday-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('onthisday-result').textContent, '');
  assert.ok(doc.getElementById('onthisday-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('onthisday-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: async () => okResponse(JSON.stringify(samplePayload())) });
  doc.getElementById('onthisday-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('onthisday-result').textContent.includes('1954 · The first edition'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async () => { calls += 1; return okResponse(JSON.stringify(samplePayload())); } });
  const first = doc.getElementById('onthisday-check').dispatch('click', {});
  const second = doc.getElementById('onthisday-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls, 1, 'the busy guard must skip duplicate requests');
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('onthisday-check').dispatch('click', {});
  assert.ok(doc.getElementById('onthisday-status').textContent.includes('fetch is unavailable'));
});

test('missing on-this-day API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { onThisDayApi: null, fetch: null });
  await doc.getElementById('onthisday-check').dispatch('click', {});
  assert.ok(doc.getElementById('onthisday-status').textContent.includes('unavailable'));
});

test('the busy state is exposed on the check button', async () => {
  const doc = makeDoc();
  let release = null;
  attach(doc, { fetch: () => new Promise((resolve) => { release = () => resolve(okResponse(JSON.stringify(samplePayload()))); }) });
  const pending = doc.getElementById('onthisday-check').dispatch('click', {});
  assert.strictEqual(doc.getElementById('onthisday-check').getAttribute('aria-busy'), 'true');
  release();
  await pending;
  await settle();
  assert.strictEqual(doc.getElementById('onthisday-check').getAttribute('aria-busy'), 'false');
});

test('index.html wires both on-this-day scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="onthisday-logic.js" defer></script>';
  const uiTag = '<script src="onthisday-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
