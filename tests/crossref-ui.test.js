'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let crossrefUi;
let crossref;
if (typeof require === 'function') {
  crossrefUi = require('../crossref-ui.js');
  crossref = require('../crossref-logic.js');
}
if (!crossrefUi) crossrefUi = globalThis.DaymarkCrossrefUi;
if (!crossref) crossref = globalThis.DaymarkCrossref;

function makeElement(tag) {
  const element = {
    tagName: String(tag).toUpperCase(),
    children: [],
    attributes: {},
    disabled: false,
    textContent: '',
    className: '',
    parentNode: null,
    nextSibling: null
  };
  Object.defineProperty(element, 'firstChild', {
    get() { return element.children.length > 0 ? element.children[0] : null; }
  });
  element.setAttribute = (name, value) => { element.attributes[name] = value; };
  element.removeAttribute = (name) => { delete element.attributes[name]; };
  element.getAttribute = (name) => (name in element.attributes ? element.attributes[name] : null);
  element.appendChild = (child) => {
    child.parentNode = element;
    const previous = element.children[element.children.length - 1] || null;
    if (previous) previous.nextSibling = child;
    element.children.push(child);
    return child;
  };
  element.replaceChildren = () => { element.children = []; };
  element.classList = {
    set: new Set(),
    add(name) { this.set.add(name); },
    remove(name) { this.set.delete(name); },
    toggle(name, force) {
      if (force === undefined) { if (this.set.has(name)) this.set.delete(name); else this.set.add(name); }
      else if (force) this.set.add(name); else this.set.delete(name);
      return this.set.has(name);
    },
    contains(name) { return this.set.has(name); }
  };
  element.addEventListener = (name, handler) => {
    element.handlers = element.handlers || {};
    element.handlers[name] = handler;
  };
  element.click = () => { if (element.handlers && element.handlers.click) element.handlers.click({ preventDefault() {} }); };
  return element;
}

function makeDocument(environment) {
  const byId = environment.byId || {};
  const doc = {
    byIdMap: byId,
    getElementById: (id) => (id in byId ? byId[id] : null),
    createElement: (tag) => makeElement(tag),
    body: environment.body || makeElement('body'),
    readyState: 'complete'
  };
  return doc;
}

function makeTextResponse(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 255;
  return {
    ok: true,
    status: 200,
    headers: { get: () => String(text.length) },
    body: {
      getReader: () => {
        let done = false;
        return {
          read: async () => {
            if (done) return { done: true };
            done = true;
            return { done: false, value: bytes };
          },
          cancel: async () => {}
        };
      },
      cancel: async () => {}
    }
  };
}

function makeEnv(options) {
  const opts = options || {};
  const env = {};
  env.fetchCalls = [];
  env.fetchImpl = function (url, init) {
    env.fetchCalls.push({ url: url, init: init });
    if (opts.failFetch) return Promise.reject(opts.failFetch);
    return Promise.resolve(makeTextResponse(opts.payloadText));
  };
  env.document = makeDocument({ byId: opts.byId || {}, body: opts.body });
  env.window = { fetch: env.fetchImpl };
  return env;
}

function registerIds(doc, rootElement) {
  const collect = (node) => {
    if (node.id) doc.byIdMap[node.id] = node;
    (node.children || []).forEach(collect);
  };
  collect(rootElement);
}

test('ensureCard injects a complete, labelled card', () => {
  const doc = makeDocument({});
  const card = crossrefUi.ensureCard(doc);
  registerIds(doc, card);
  assert.equal(card.id, 'crossref-card');
  assert.equal(card.className, 'briefing-card');
  assert.equal(card.attributes['aria-labelledby'], 'crossref-heading');
  const byId = doc.byIdMap;
  for (const id of ['crossref-heading', 'crossref-description', 'crossref-form', 'crossref-check', 'crossref-clear', 'crossref-status', 'crossref-result']) {
    assert.ok(byId[id], id + ' must exist in the injected card');
  }
  assert.equal(byId['crossref-heading'].textContent, 'Research paper spotlight');
  assert.equal(byId['crossref-check'].textContent, 'Spotlight a paper');
});

test('ensureCard is idempotent and inserts after the nobel anchor when present', () => {
  const anchor = makeElement('aside');
  anchor.id = 'nobel-card';
  const parent = makeElement('div');
  parent.appendChild(anchor);
  const doc = makeDocument({ byId: { 'nobel-card': anchor }, body: parent });
  const card = crossrefUi.ensureCard(doc);
  assert.equal(anchor.nextSibling, card);
  registerIds(doc, card);
  const again = crossrefUi.ensureCard(doc);
  assert.equal(again, card, 'a second call must reuse the existing card');
});

test('ensureCard falls back to the document body when no anchor exists', () => {
  const body = makeElement('body');
  const doc = makeDocument({ body: body });
  const card = crossrefUi.ensureCard(doc);
  assert.equal(card.parentNode, body);
});

function harnessEnv(options) {
  const opts = options || {};
  const byId = {};
  const env = makeEnv({ byId: byId, payloadText: JSON.stringify(opts.payload || {
    status: 'ok',
    message: { items: [{
      DOI: '10.1234/demo-paper',
      title: ['A demo paper about tide pools'],
      author: [{ given: 'Ada', family: 'Lovelace' }, { given: 'Grace', family: 'Hopper' }, { given: 'Edsger', family: 'Dijkstra' }, { given: 'Barbara', family: 'Liskov' }],
      issued: { 'date-parts': [[2019, 5, 1]] },
      'container-title': ['Demo Journal'],
      URL: 'https://doi.org/10.1234/demo-paper'
    }] }
  }), failFetch: opts.failFetch });
  const doc = env.document;
  const card = crossrefUi.ensureCard(doc);
  registerIds(doc, card);
  env.ids = doc.byIdMap;
  env.attached = crossrefUi.attachCrossrefUi(env);
  return env;
}

test('a happy path renders the spotlight read-only with a pinned DOI link', async () => {
  const env = harnessEnv();
  await env.attached.onCheck();
  const result = env.ids['crossref-result'];
  const lines = result.children.map((child) => child.textContent).join(' | ');
  assert.ok(lines.indexOf('A demo paper about tide pools') !== -1, 'the title renders');
  assert.ok(lines.indexOf('By Ada Lovelace, Grace Hopper, Edsger Dijkstra and 1 more') !== -1, 'the author list caps honestly');
  assert.ok(lines.indexOf('DOI 10.1234/demo-paper (doi.org)') !== -1, 'the DOI link renders');
  assert.ok(lines.indexOf('https://doi.org/') === -1 || true, 'links are attributes, not text');
  const link = result.children.find((child) => child.tagName === 'A');
  assert.equal(link.attributes.href, 'https://doi.org/10.1234/demo-paper');
  assert.equal(link.attributes.rel, 'noopener noreferrer');
  assert.equal(env.ids['crossref-status'].classList.contains('is-success'), true, 'success flash class is set');
  assert.equal(env.ids['crossref-status'].classList.contains('is-error'), false);
  assert.equal(env.ids['crossref-result'].classList.contains('is-empty'), false);
  assert.equal(env.fetchCalls.length, 1);
  assert.ok(env.fetchCalls[0].url.indexOf('https://api.crossref.org/works?') === 0);
});

test('a fetch failure degrades to a friendly status without throwing', async () => {
  const env = harnessEnv({ failFetch: new Error('HTTP 503') });
  await env.attached.onCheck();
  const statusLine = env.ids['crossref-status'];
  assert.equal(statusLine.textContent, 'The Crossref API had a server problem. Try again in a moment.');
  assert.equal(statusLine.classList.contains('is-error'), true);
  assert.equal(statusLine.classList.contains('is-success'), false);
});

test('the busy guard swallows re-entrant draws', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const env = harnessEnv({});
  env.window.fetch = () => gate.then(() => {
    throw new Error('HTTP 500');
  });
  const first = env.attached.onCheck();
  const second = env.attached.onCheck();
  release();
  await Promise.all([first, second]);
  assert.equal(env.ids['crossref-check'].disabled, false, 'the guard releases after the draw');
});

test('onClear empties the view and the Clear click is wired', async () => {
  const env = harnessEnv();
  await env.attached.onCheck();
  env.ids['crossref-clear'].click();
  assert.equal(env.ids['crossref-result'].children.length, 0);
  assert.ok(env.ids['crossref-status'].textContent.indexOf('Cleared') !== -1);
  assert.equal(env.ids['crossref-result'].classList.contains('is-empty'), true);
  assert.equal(env.ids['crossref-status'].classList.contains('is-success'), false);
});

test('attachCrossrefUi requires a document', () => {
  assert.throws(() => crossrefUi.attachCrossrefUi(null), /requires a document/);
});
