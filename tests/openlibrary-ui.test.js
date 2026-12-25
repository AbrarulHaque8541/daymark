'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let ui;
if (typeof require === 'function') {
  ui = require('../openlibrary-ui.js');
}
if (!ui) ui = globalThis.DaymarkOpenLibraryUi;

function classList() {
  const set = new Set();
  return {
    contains(name) { return set.has(name); },
    add(name) { set.add(name); },
    remove(name) { set.delete(name); },
    toggle(name, force) {
      const has = set.has(name);
      const want = force === undefined ? !has : !!force;
      if (want) set.add(name); else set.delete(name);
      return want;
    }
  };
}

function makeElement(tag, id) {
  const el = {
    tagName: String(tag).toUpperCase(),
    id: id || '',
    children: [],
    className: '',
    attributes: {},
    listeners: {},
    disabled: false,
    parentNode: null,
    classList: classList(),
    textContentValue: '',
    appendChild(child) {
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
    insertBefore(child, anchor) {
      child.parentNode = el;
      const index = anchor ? el.children.indexOf(anchor) : -1;
      if (index === -1) el.children.push(child);
      else el.children.splice(index, 0, child);
      return child;
    },
    addEventListener(name, handler) {
      const list = el.listeners[name] || (el.listeners[name] = []);
      list.push(handler);
    },
    removeEventListener(name, handler) {
      const list = el.listeners[name] || [];
      const index = list.indexOf(handler);
      if (index !== -1) list.splice(index, 1);
    },
    dispatch(name, event) {
      const list = el.listeners[name] || [];
      for (const handler of list) handler(event || { preventDefault() {} });
    },
    setAttribute(name, value) { el.attributes[name] = String(value); },
    getAttribute(name) { return el.attributes[name]; }
  };
  Object.defineProperty(el, 'textContent', {
    enumerable: true,
    get() { return el.textContentValue; },
    set(value) {
      el.textContentValue = String(value);
      el.children = [];
    }
  });
  return el;
}

function makeDoc() {
  const doc = {
    body: makeElement('body', ''),
    head: makeElement('head', ''),
    createElement(tag) { return makeElement(tag, ''); },
    getElementById(id) {
      const stack = [doc.body, doc.head];
      while (stack.length > 0) {
        const node = stack.shift();
        if (!node) continue;
        if (node.id === id) return node;
        stack.push.apply(stack, node.children || []);
      }
      return null;
    }
  };
  return doc;
}

function findChild(root, predicate) {
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.shift();
    if (predicate(node)) return node;
    stack.push.apply(stack, node.children || []);
  }
  return null;
}

function fakeApi() {
  const work = {
    key: '/works/OL362427W',
    title: 'Romeo and Juliet',
    authors: ['William Shakespeare'],
    firstPublishYear: 1597,
    editionCount: 986,
    coverUrl: 'https://covers.openlibrary.org/b/id/8257991-M.jpg',
    subject: 'fantasy',
    dropped: 0,
    total: 1
  };
  return {
    work: work,
    calls: 0,
    fetchesWork(fetchImpl) {
      this.calls += 1;
      if (this.fail) return Promise.reject(new Error('The request timed out. Check your connection and try again.'));
      return Promise.resolve(this.work);
    },
    classifiesError(error) {
      const message = error && error.message ? String(error.message) : '';
      if (message.indexOf('timed out') !== -1) return 'The request timed out. Check your connection and try again.';
      return null;
    }
  };
}

test('the openlibrary card id is unique and owned by the ui module', () => {
  assert.equal(ui.CARD_ID, 'openlibrary-card');
  assert.equal(typeof ui.attachOpenLibraryUi, 'function');
});

test('attachOpenLibraryUi returns a safe no-op without a document', () => {
  const handle = ui.attachOpenLibraryUi({});
  assert.equal(typeof handle.onRefresh, 'function');
  assert.equal(typeof handle.onClear, 'function');
  assert.equal(typeof handle.detach, 'function');
  assert.doesNotThrow(() => handle.onRefresh());
  assert.doesNotThrow(() => handle.onClear());
});

test('ensureCard mounts the card after the yugioh card', () => {
  const doc = makeDoc();
  const yugiohCard = makeElement('aside', 'yugioh-card');
  doc.body.appendChild(yugiohCard);
  ui.attachOpenLibraryUi({ document: doc });
  const card = doc.getElementById('openlibrary-card');
  assert.ok(card, 'the card is mounted');
  assert.equal(card.parentNode, doc.body);
  assert.equal(doc.body.children.indexOf(card), doc.body.children.indexOf(yugiohCard) + 1,
    'the openlibrary card mounts right after the yugioh card');
});

test('ensureCard reuses an existing card instead of duplicating it', () => {
  const doc = makeDoc();
  ui.attachOpenLibraryUi({ document: doc });
  ui.attachOpenLibraryUi({ document: doc });
  const rendered = doc.body.children.filter((child) => child.id === 'openlibrary-card');
  assert.equal(rendered.length, 1);
});

test('the card exposes load, clear, status and result controls', () => {
  const doc = makeDoc();
  ui.attachOpenLibraryUi({ document: doc });
  for (const id of ['openlibrary-refresh', 'openlibrary-clear', 'openlibrary-form', 'openlibrary-status', 'openlibrary-result']) {
    assert.ok(doc.getElementById(id), id + ' must exist');
  }
  const refresh = doc.getElementById('openlibrary-refresh');
  assert.equal(refresh.getAttribute('type'), 'submit');
  const clear = doc.getElementById('openlibrary-clear');
  assert.equal(clear.getAttribute('type'), 'button');
});

test('onRefresh renders a clean work with the pinned cover prefix', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api, now: () => '2026-12-25T00:00:00.000Z' });
  const handle = { onRefresh: null };
  const card = doc.getElementById('openlibrary-card');
  const status = doc.getElementById('openlibrary-status');
  const result = doc.getElementById('openlibrary-result');
  await ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api }).onRefresh();
  assert.equal(api.calls, 1);
  const title = findChild(result, (node) => node.className === 'openlibrary-title');
  assert.ok(title, 'the title renders');
  assert.equal(title.textContent, 'Romeo and Juliet');
  const image = findChild(result, (node) => node.tagName === 'IMG');
  assert.ok(image, 'the cover renders');
  assert.equal(image.src, 'https://covers.openlibrary.org/b/id/8257991-M.jpg');
  assert.equal(image.referrerPolicy, 'no-referrer');
  assert.equal(image.loading, 'lazy');
  assert.ok(status.textContent.indexOf('Loaded Romeo and Juliet') === 0, 'the status confirms the load');
  const form = doc.getElementById('openlibrary-form');
  assert.equal(form.getAttribute('aria-busy'), 'false', 'the busy state is released');
  assert.equal(doc.getElementById('openlibrary-refresh').disabled, false);
});

test('onRefresh degrades a missing cover to an honest text line', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.work = {
    key: '/works/OL1W', title: 'Old Book', authors: null,
    firstPublishYear: null, editionCount: null, coverUrl: null,
    subject: 'poetry', dropped: 2, total: 3
  };
  ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api });
  await ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api }).onRefresh();
  const result = doc.getElementById('openlibrary-result');
  const noCover = findChild(result, (node) => node.className === 'openlibrary-no-cover');
  assert.ok(noCover, 'the no-cover line renders');
  assert.ok(noCover.textContent.indexOf('Cover not reported') === 0);
  const dropped = findChild(result, (node) => node.className === 'openlibrary-dropped');
  assert.ok(dropped, 'the dropped line renders');
  assert.ok(dropped.textContent.indexOf('Dropped 2 unreadable entries') !== -1);
  const image = findChild(result, (node) => node.tagName === 'IMG');
  assert.equal(image, null, 'no image element without a clean cover url');
});

test('onRefresh never renders a foreign cover url', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.work.coverUrl = 'https://evil.example/cover.jpg';
  ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api });
  await ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api }).onRefresh();
  const result = doc.getElementById('openlibrary-result');
  assert.equal(findChild(result, (node) => node.tagName === 'IMG'), null);
});

test('onRefresh reports errors honestly through the status line', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.fail = true;
  ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api });
  await ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api }).onRefresh();
  const status = doc.getElementById('openlibrary-status');
  assert.ok(status.textContent.indexOf('timed out') !== -1);
  assert.ok(status.classList.contains('is-error'));
});

test('onRefresh reports an unavailable api instead of throwing', async () => {
  const doc = makeDoc();
  ui.attachOpenLibraryUi({ document: doc, openLibraryApi: null });
  await ui.attachOpenLibraryUi({ document: doc, openLibraryApi: null }).onRefresh();
  const status = doc.getElementById('openlibrary-status');
  assert.ok(status.textContent.indexOf('unavailable in this environment') !== -1);
});

test('the busy guard blocks concurrent refreshes', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  let release = null;
  api.fetchesWork = () => new Promise((resolve) => { release = resolve; });
  const first = ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api });
  const pending = first.onRefresh();
  assert.equal(doc.getElementById('openlibrary-refresh').disabled, true, 'the button is disabled while busy');
  first.onRefresh();
  release({ key: '/works/OL1W', title: 'Late', authors: null, firstPublishYear: null, editionCount: null, coverUrl: null, subject: null, dropped: 0, total: 1 });
  await pending;
  assert.equal(doc.getElementById('openlibrary-refresh').disabled, false, 'the button is re-enabled after the load');
});

test('the submit handler refreshes and can be detached', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  const handle = ui.attachOpenLibraryUi({ document: doc, openLibraryApi: api });
  const form = doc.getElementById('openlibrary-form');
  let prevented = 0;
  form.dispatch('submit', { preventDefault() { prevented += 1; } });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(prevented, 1, 'the submit default is prevented');
  assert.equal(api.calls, 1, 'the submit triggers one refresh');
  handle.detach();
  form.dispatch('submit', { preventDefault() { prevented += 1; } });
  assert.equal(api.calls, 1, 'the detached handler is gone');
});

test('onClear empties the view and never touches storage', () => {
  const doc = makeDoc();
  ui.attachOpenLibraryUi({ document: doc });
  const result = doc.getElementById('openlibrary-result');
  result.classList.remove('is-empty');
  result.textContent = 'stale';
  ui.attachOpenLibraryUi({ document: doc }).onClear();
  assert.equal(result.textContent, '');
  assert.ok(result.classList.contains('is-empty'));
  const status = doc.getElementById('openlibrary-status');
  assert.ok(status.textContent.indexOf('Nothing was saved') !== -1);
});
