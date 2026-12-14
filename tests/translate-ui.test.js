'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let translateUi;
let translate;
if (typeof require === 'function') {
  translateUi = require('../translate-ui.js');
  translate = require('../translate-logic.js');
}
if (!translateUi) translateUi = globalThis.DaymarkTranslateUi;
if (!translate) translate = globalThis.DaymarkTranslate;

function makeElement(tag) {
  const element = {
    tagName: String(tag).toUpperCase(),
    children: [],
    attributes: {},
    disabled: false,
    value: '',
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
  const card = translateUi.ensureCard(doc);
  registerIds(doc, card);
  assert.equal(card.id, 'translate-card');
  assert.equal(card.className, 'briefing-card');
  assert.equal(card.attributes['aria-labelledby'], 'translate-heading');
  const byId = doc.byIdMap;
  for (const id of ['translate-heading', 'translate-description', 'translate-form', 'translate-source', 'translate-pair', 'translate-check', 'translate-clear', 'translate-status', 'translate-result']) {
    assert.ok(byId[id], id + ' must exist in the injected card');
  }
  assert.equal(byId['translate-heading'].textContent, 'Quick translator');
  assert.equal(byId['translate-check'].textContent, 'Translate');
  assert.equal(byId['translate-source'].attributes.maxlength, '300');
});

test('ensureCard fills the language select from the curated logic table', () => {
  const doc = makeDocument({});
  const card = translateUi.ensureCard(doc);
  registerIds(doc, card);
  const select = doc.byIdMap['translate-pair'];
  assert.equal(select.children.length, translate.langPairs.length, 'one option per curated pair');
  assert.equal(select.children[0].textContent, translate.langPairs[0].label);
  assert.equal(select.children[0].attributes.value, '0');
  assert.equal(select.children[0].attributes.selected, 'selected', 'the first pair starts selected');
  assert.equal(select.children[select.children.length - 1].attributes.selected, undefined);
});

test('ensureCard is idempotent and inserts after the crossref anchor when present', () => {
  const anchor = makeElement('aside');
  anchor.id = 'crossref-card';
  const parent = makeElement('div');
  parent.appendChild(anchor);
  const doc = makeDocument({ byId: { 'crossref-card': anchor }, body: parent });
  const card = translateUi.ensureCard(doc);
  assert.equal(anchor.nextSibling, card);
  registerIds(doc, card);
  const again = translateUi.ensureCard(doc);
  assert.equal(again, card, 'a second call must reuse the existing card');
});

test('ensureCard falls back to the document body when no anchor exists', () => {
  const body = makeElement('body');
  const doc = makeDocument({ body: body });
  const card = translateUi.ensureCard(doc);
  assert.equal(card.parentNode, body);
});

function harnessEnv(options) {
  const opts = options || {};
  const byId = {};
  const env = makeEnv({ byId: byId, payloadText: JSON.stringify(opts.payload || {
    responseData: { translatedText: 'buenos días', match: 0.87 },
    quotaFinished: false,
    responseStatus: 200,
    responseDetails: '',
    matches: []
  }), failFetch: opts.failFetch });
  const doc = env.document;
  const card = translateUi.ensureCard(doc);
  registerIds(doc, card);
  env.ids = doc.byIdMap;
  env.attached = translateUi.attachTranslateUi(env);
  env.ids['translate-source'].value = opts.sourceText || 'good morning';
  env.ids['translate-pair'].value = opts.pairValue || '0';
  return env;
}

test('a happy path renders the translation read-only with no external links', async () => {
  const env = harnessEnv();
  await env.attached.onCheck();
  const result = env.ids['translate-result'];
  const lines = result.children.map((child) => child.textContent).join(' | ');
  assert.ok(lines.indexOf('buenos días') !== -1, 'the translation renders');
  assert.ok(lines.indexOf('Original: good morning') !== -1, 'the echoed source renders');
  assert.ok(lines.indexOf('Match quality: 87%') !== -1, 'the match quality renders');
  assert.ok(lines.indexOf('Nothing is saved.') !== -1, 'the honest no-storage note renders');
  const link = result.children.find((child) => child.tagName === 'A');
  assert.equal(link, undefined, 'the card renders no external links');
  assert.equal(env.fetchCalls.length, 1);
  assert.ok(env.fetchCalls[0].url.indexOf('https://api.mymemory.translated.net/get?') === 0);
});

test('a fetch failure degrades to a friendly status without throwing', async () => {
  const env = harnessEnv({ failFetch: new Error('HTTP 503') });
  await env.attached.onCheck();
  const statusLine = env.ids['translate-status'];
  assert.equal(statusLine.textContent, 'The translation API had a server problem. Try again in a moment.');
  assert.equal(statusLine.classList.contains('is-error'), true);
});

test('a spent daily quota degrades to the honest quota line', async () => {
  const env = harnessEnv({ payload: {
    responseData: { translatedText: 'hola', match: 0.5 },
    quotaFinished: true,
    responseStatus: 200,
    responseDetails: '',
    matches: []
  } });
  await env.attached.onCheck();
  assert.equal(env.ids['translate-status'].textContent, 'The free daily translation quota for this network is used up. Try again later.');
  assert.equal(env.ids['translate-result'].children.length, 0, 'no translation is rendered for a spent quota');
});

test('an empty phrase refuses locally with no network call', async () => {
  const env = harnessEnv({ sourceText: '   ' });
  await env.attached.onCheck();
  const statusLine = env.ids['translate-status'];
  assert.equal(statusLine.textContent, 'Please enter a phrase of 1 to 300 readable characters to translate.');
  assert.equal(statusLine.classList.contains('is-error'), true);
  assert.equal(env.fetchCalls.length, 0, 'no request is made for refused input');
  assert.equal(env.ids['translate-result'].children.length, 0);
});

test('the busy guard swallows re-entrant translations', async () => {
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
  assert.equal(env.ids['translate-check'].disabled, false, 'the guard releases after the translation');
});

test('onClear empties the view, resets the input, and the Clear click is wired', async () => {
  const env = harnessEnv();
  await env.attached.onCheck();
  env.ids['translate-clear'].click();
  assert.equal(env.ids['translate-result'].children.length, 0);
  assert.equal(env.ids['translate-source'].value, '');
  assert.ok(env.ids['translate-status'].textContent.indexOf('Cleared') !== -1);
});

test('attachTranslateUi requires a document', () => {
  assert.throws(() => translateUi.attachTranslateUi(null), /requires a document/);
});
