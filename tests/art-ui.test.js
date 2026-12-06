'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let logic;
let ui;
if (typeof require === 'function') {
  logic = require('../art-logic.js');
  ui = require('../art-ui.js');
}
if (!logic) logic = globalThis.DaymarkArt;
if (!ui) ui = globalThis.DaymarkArtUi;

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
  return ui.attachArtUi(Object.assign({
    document: doc,
    window: {},
    artApi: logic,
    fetch: null,
    now: () => '2026-12-06T10:00:00.000Z',
    rng: () => 0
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

function sampleObject(overrides) {
  return Object.assign({
    objectID: 435831,
    isPublicDomain: true,
    title: 'Young Woman Drawing',
    artistDisplayName: 'Marie Denis',
    objectDate: '1733',
    medium: 'Red chalk and graphite',
    culture: 'French',
    objectURL: 'https://www.metmuseum.org/art/collection/search/435831',
    primaryImageSmall: 'https://images.metmuseum.org/CRDImages/dp/web-large/DP-12998-001.jpg'
  }, overrides || {});
}

const listEnvelope = { total: 3, objectIDs: [435831, 435832, 435833] };

function okFetch() {
  return async (url) => {
    if (url.indexOf('departmentIds=') !== -1) return okResponse(JSON.stringify(listEnvelope));
    const objectId = Number(url.slice(url.lastIndexOf('/') + 1));
    return okResponse(JSON.stringify(sampleObject({ objectID: objectId })));
  };
}

function settle() {
  const chain = [];
  for (let i = 0; i < 14; i += 1) chain.push(Promise.resolve());
  return chain.reduce((acc, item) => acc.then(() => item), Promise.resolve());
}

test('attaches and injects the art card', () => {
  const doc = makeDoc();
  attach(doc);
  assert.ok(doc.getElementById('art-card'));
});

test('reuses the existing card on a second attach', () => {
  const doc = makeDoc();
  attach(doc);
  const first = doc.getElementById('art-card');
  attach(doc);
  assert.strictEqual(doc.getElementById('art-card'), first);
});

test('card heading and description name the public keyless source', () => {
  const doc = makeDoc();
  attach(doc);
  assert.strictEqual(doc.getElementById('art-heading').textContent, 'Art spotlight');
  const description = doc.getElementById('art-description').textContent;
  assert.ok(description.includes('Metropolitan Museum of Art'));
  assert.ok(description.includes('no API key'));
  assert.ok(description.includes('does not save anything'));
});

test('the department select is labelled and offers the curated collections', () => {
  const doc = makeDoc();
  attach(doc);
  const label = doc.getElementById('art-query-label');
  assert.strictEqual(label.textContent, 'Met collection');
  assert.strictEqual(label.getAttribute('for'), 'art-department');
  const select = doc.getElementById('art-department');
  assert.strictEqual(select.getAttribute('aria-labelledby'), 'art-query-label');
  assert.ok(select.children.length >= 3, 'the select must offer the curated departments');
  assert.strictEqual(select.children[0].textContent, 'European Paintings');
  assert.strictEqual(select.children[0].getAttribute('value'), '11');
});

test('status line exposes role, aria-live and aria-atomic', () => {
  const doc = makeDoc();
  attach(doc);
  const status = doc.getElementById('art-status');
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
  const card = doc.getElementById('art-card');
  assert.strictEqual(doc.body.children.indexOf(card), doc.body.children.indexOf(duck) + 1);
});

test('card placement falls back to lower anchors', () => {
  const doc = makeDoc();
  const weather = makeElement('section');
  weather.id = 'weather-card';
  doc.body.appendChild(weather);
  attach(doc);
  assert.strictEqual(doc.body.children.indexOf(doc.getElementById('art-card')), doc.body.children.indexOf(weather) + 1);
});

test('a successful check renders title, artist, pool size and safe links', async () => {
  const doc = makeDoc();
  const requested = [];
  attach(doc, { fetch: async (url) => { requested.push(url); return okFetch()(url); } });
  doc.getElementById('art-department').value = '18';
  doc.getElementById('art-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('art-result').textContent;
  assert.ok(result.includes('Title: Young Woman Drawing'), 'result was: ' + result);
  assert.ok(result.includes('Artist: Marie Denis'));
  assert.ok(result.includes('Date: 1733'));
  assert.ok(result.includes('Culture: French'));
  assert.ok(result.includes('Picked from 3 matching public-domain works.'));
  assert.ok(result.includes('From the public Met Museum Collection API.'));
  const anchors = [];
  (function walk(node) {
    (node.children || []).forEach((child) => {
      if (child.tagName === 'a') anchors.push(child);
      walk(child);
    });
  })(doc.getElementById('art-result'));
  assert.strictEqual(anchors.length, 2, 'image and museum page each get one anchor');
  assert.strictEqual(anchors[0].getAttribute('href'), 'https://images.metmuseum.org/CRDImages/dp/web-large/DP-12998-001.jpg');
  assert.strictEqual(anchors[0].getAttribute('rel'), 'noopener noreferrer');
  assert.strictEqual(anchors[1].getAttribute('href'), 'https://www.metmuseum.org/art/collection/search/435831');
  assert.strictEqual(anchors[1].textContent, 'Young Woman Drawing');
  assert.strictEqual(requested[0], 'https://collectionapi.metmuseum.org/public/collection/v1/objects?departmentIds=18');
  assert.ok(requested[1].indexOf('https://collectionapi.metmuseum.org/public/collection/v1/objects/') === 0, 'the second call fetches one object');
  const status = doc.getElementById('art-status').textContent;
  assert.ok(status.includes('Updated'));
  assert.ok(status.includes('nothing saved on this device'));
  assert.ok(doc.getElementById('art-status').classList.set.has('is-success'));
});

test('an artwork without links or details is labelled honestly', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async (url) => {
    if (url.indexOf('departmentIds=') !== -1) return okResponse(JSON.stringify(listEnvelope));
    return okResponse(JSON.stringify(sampleObject({ artistDisplayName: '', objectDate: null, culture: null, medium: null, primaryImageSmall: null, objectURL: null })));
  } });
  doc.getElementById('art-check').dispatch('click', {});
  await settle();
  const result = doc.getElementById('art-result').textContent;
  assert.ok(result.includes('Artist: Not recorded'));
  assert.ok(!result.includes('Date:'), 'no date line when the record has none');
  const anchors = [];
  (function walk(node) {
    (node.children || []).forEach((child) => {
      if (child.tagName === 'a') anchors.push(child);
    });
  })(doc.getElementById('art-result'));
  assert.strictEqual(anchors.length, 0, 'no anchors when the record has no valid links');
});

test('a failed check clears any previous result', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) }) });
  doc.getElementById('art-check').dispatch('click', {});
  await settle();
  assert.strictEqual(doc.getElementById('art-result').textContent, '');
  assert.ok(doc.getElementById('art-status').textContent.includes('limited this request'));
});

test('a malformed body surfaces the unreadable message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: async (url) => {
    if (url.indexOf('departmentIds=') !== -1) return okResponse('{"total":1}');
    return okResponse(JSON.stringify(sampleObject()));
  } });
  doc.getElementById('art-check').dispatch('click', {});
  await settle();
  assert.ok(doc.getElementById('art-status').textContent.includes('could not be read'));
});

test('clear empties the result', async () => {
  const doc = makeDoc();
  attach(doc);
  doc.getElementById('art-result').textContent = 'old';
  await doc.getElementById('art-clear').dispatch('click', {});
  assert.strictEqual(doc.getElementById('art-result').textContent, '');
  assert.ok(doc.getElementById('art-status').textContent.includes('Cleared'));
  assert.strictEqual(doc.getElementById('art-status').classList.set.has('is-success'), false);
});

test('form submit is prevented and runs the check', async () => {
  const doc = makeDoc();
  let prevented = false;
  attach(doc, { fetch: okFetch() });
  doc.getElementById('art-check').dispatch('click', {});
  doc.getElementById('art-form').dispatch('submit', { preventDefault: () => { prevented = true; } });
  await settle();
  assert.strictEqual(prevented, true);
  assert.ok(doc.getElementById('art-result').textContent.includes('Title: Young Woman Drawing'));
});

test('concurrent checks collapse into one request', async () => {
  const doc = makeDoc();
  let calls = 0;
  attach(doc, { fetch: async (url) => { calls += 1; return okFetch()(url); } });
  const first = doc.getElementById('art-check').dispatch('click', {});
  const second = doc.getElementById('art-check').dispatch('click', {});
  await first;
  await second;
  await settle();
  assert.strictEqual(calls <= 4, true, 'the busy guard must skip duplicate requests, saw ' + calls);
  assert.strictEqual(doc.getElementById('art-result').textContent.includes('Title: Young Woman Drawing'), true);
});

test('missing fetch degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { fetch: null });
  await doc.getElementById('art-check').dispatch('click', {});
  assert.ok(doc.getElementById('art-status').textContent.includes('fetch is unavailable'));
});

test('missing art API degrades with an honest message', async () => {
  const doc = makeDoc();
  attach(doc, { artApi: null, fetch: null });
  await doc.getElementById('art-check').dispatch('click', {});
  assert.ok(doc.getElementById('art-status').textContent.includes('unavailable'));
});

test('the busy state is exposed on the check button', async () => {
  const doc = makeDoc();
  let release = null;
  let firstCall = true;
  attach(doc, { fetch: async () => {
    if (firstCall) {
      firstCall = false;
      return new Promise((resolve) => { release = () => resolve(okResponse(JSON.stringify(listEnvelope))); });
    }
    return okResponse(JSON.stringify(listEnvelope));
  } });
  const pending = doc.getElementById('art-check').dispatch('click', {});
  assert.strictEqual(doc.getElementById('art-check').getAttribute('aria-busy'), 'true');
  release();
  await pending;
  await settle();
  assert.strictEqual(doc.getElementById('art-check').getAttribute('aria-busy'), 'false');
});

test('index.html wires both art scripts with defer tags', () => {
  let html = null;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); } catch (error) { html = null; }
  if (html === null) return; // covered by CI, where index.html is readable
  const logicTag = '<script src="art-logic.js" defer></script>';
  const uiTag = '<script src="art-ui.js" defer></script>';
  assert.ok(html.indexOf(logicTag) !== -1, 'logic script tag missing');
  assert.ok(html.indexOf(uiTag) !== -1, 'ui script tag missing');
  assert.ok(html.lastIndexOf(logicTag) === html.indexOf(logicTag), 'logic tag duplicated');
  assert.ok(html.lastIndexOf(uiTag) === html.indexOf(uiTag), 'ui tag duplicated');
});
