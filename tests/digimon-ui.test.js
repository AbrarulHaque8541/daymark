'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let ui;
if (typeof require === 'function') {
  ui = require('../digimon-ui.js');
}
if (!ui) ui = globalThis.DaymarkDigimonUi;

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
  const digimon = {
    name: 'Agumon',
    level: 'Rookie',
    imageUrl: 'https://digimon.shadowsmith.com/img/agumon.jpg',
    dropped: 0,
    total: 1
  };
  return {
    digimon: digimon,
    calls: 0,
    fetchesDigimon(fetchImpl) {
      this.calls += 1;
      if (this.fail) return Promise.reject(new Error('The request timed out. Check your connection and try again.'));
      return Promise.resolve(this.digimon);
    },
    classifiesError(error) {
      const message = error && error.message ? String(error.message) : '';
      if (message.indexOf('timed out') !== -1) return 'The request timed out. Check your connection and try again.';
      return null;
    }
  };
}

test('the digimon card id is unique and owned by the ui module', () => {
  assert.equal(ui.CARD_ID, 'digimon-card');
  assert.equal(typeof ui.attachDigimonUi, 'function');
});

test('attachDigimonUi returns a safe no-op without a document', () => {
  const handle = ui.attachDigimonUi({});
  assert.equal(typeof handle.onRefresh, 'function');
  assert.equal(typeof handle.onClear, 'function');
  assert.equal(typeof handle.detach, 'function');
  assert.doesNotThrow(() => handle.onRefresh());
  assert.doesNotThrow(() => handle.onClear());
});

test('ensureCard mounts the card after the openlibrary card', () => {
  const doc = makeDoc();
  const openlibraryCard = makeElement('aside', 'openlibrary-card');
  doc.body.appendChild(openlibraryCard);
  ui.attachDigimonUi({ document: doc });
  const card = doc.getElementById('digimon-card');
  assert.ok(card, 'the card is mounted');
  assert.equal(card.parentNode, doc.body);
  assert.equal(doc.body.children.indexOf(card), doc.body.children.indexOf(openlibraryCard) + 1,
    'the digimon card mounts right after the openlibrary card');
});

test('ensureCard reuses an existing card instead of duplicating it', () => {
  const doc = makeDoc();
  ui.attachDigimonUi({ document: doc });
  ui.attachDigimonUi({ document: doc });
  const rendered = doc.body.children.filter((child) => child.id === 'digimon-card');
  assert.equal(rendered.length, 1);
});

test('the card exposes load, clear, status and result controls', () => {
  const doc = makeDoc();
  ui.attachDigimonUi({ document: doc });
  for (const id of ['digimon-refresh', 'digimon-clear', 'digimon-form', 'digimon-status', 'digimon-result']) {
    assert.ok(doc.getElementById(id), id + ' must exist');
  }
  const refresh = doc.getElementById('digimon-refresh');
  assert.equal(refresh.getAttribute('type'), 'submit');
  const clear = doc.getElementById('digimon-clear');
  assert.equal(clear.getAttribute('type'), 'button');
});

test('onRefresh renders a clean digimon with the pinned image prefix', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  ui.attachDigimonUi({ document: doc, digimonApi: api, now: () => '2026-12-26T00:00:00.000Z' });
  await ui.attachDigimonUi({ document: doc, digimonApi: api }).onRefresh();
  assert.equal(api.calls, 1);
  const status = doc.getElementById('digimon-status');
  const result = doc.getElementById('digimon-result');
  const title = findChild(result, (node) => node.className === 'digimon-title');
  assert.ok(title, 'the title renders');
  assert.equal(title.textContent, 'Agumon');
  const level = findChild(result, (node) => node.className === 'digimon-level');
  assert.ok(level, 'the level line renders');
  assert.equal(level.textContent, 'Level: Rookie');
  const image = findChild(result, (node) => node.tagName === 'IMG');
  assert.ok(image, 'the portrait renders');
  assert.equal(image.src, 'https://digimon.shadowsmith.com/img/agumon.jpg');
  assert.equal(image.referrerPolicy, 'no-referrer');
  assert.equal(image.loading, 'lazy');
  assert.ok(status.textContent.indexOf('Loaded Agumon') === 0, 'the status confirms the load');
  const form = doc.getElementById('digimon-form');
  assert.equal(form.getAttribute('aria-busy'), 'false', 'the busy state is released');
  assert.equal(doc.getElementById('digimon-refresh').disabled, false);
});

test('onRefresh degrades a missing portrait to an honest text line', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.digimon = {
    name: 'Koromon', level: 'Fresh', imageUrl: null, dropped: 2, total: 3
  };
  ui.attachDigimonUi({ document: doc, digimonApi: api });
  await ui.attachDigimonUi({ document: doc, digimonApi: api }).onRefresh();
  const result = doc.getElementById('digimon-result');
  const noImage = findChild(result, (node) => node.className === 'digimon-no-image');
  assert.ok(noImage, 'the no-portrait line renders');
  assert.ok(noImage.textContent.indexOf('Portrait not reported') === 0);
  const dropped = findChild(result, (node) => node.className === 'digimon-dropped');
  assert.ok(dropped, 'the dropped line renders');
  assert.ok(dropped.textContent.indexOf('Dropped 2 unreadable entries') !== -1);
  const image = findChild(result, (node) => node.tagName === 'IMG');
  assert.equal(image, null, 'no image element without a clean portrait url');
});

test('onRefresh never renders a foreign portrait url', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.digimon.imageUrl = 'https://evil.example/agumon.jpg';
  ui.attachDigimonUi({ document: doc, digimonApi: api });
  await ui.attachDigimonUi({ document: doc, digimonApi: api }).onRefresh();
  const result = doc.getElementById('digimon-result');
  assert.equal(findChild(result, (node) => node.tagName === 'IMG'), null);
});

test('onRefresh reports errors honestly through the status line', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.fail = true;
  ui.attachDigimonUi({ document: doc, digimonApi: api });
  await ui.attachDigimonUi({ document: doc, digimonApi: api }).onRefresh();
  const status = doc.getElementById('digimon-status');
  assert.ok(status.textContent.indexOf('timed out') !== -1);
  assert.ok(status.classList.contains('is-error'));
});

test('onRefresh reports an unavailable api instead of throwing', async () => {
  const doc = makeDoc();
  ui.attachDigimonUi({ document: doc, digimonApi: null });
  await ui.attachDigimonUi({ document: doc, digimonApi: null }).onRefresh();
  const status = doc.getElementById('digimon-status');
  assert.ok(status.textContent.indexOf('unavailable in this environment') !== -1);
});

test('the busy guard blocks concurrent refreshes', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  let release = null;
  api.fetchesDigimon = () => new Promise((resolve) => { release = resolve; });
  const first = ui.attachDigimonUi({ document: doc, digimonApi: api });
  const pending = first.onRefresh();
  assert.equal(doc.getElementById('digimon-refresh').disabled, true, 'the button is disabled while busy');
  first.onRefresh();
  release({ name: 'Late', level: 'Fresh', imageUrl: null, dropped: 0, total: 1 });
  await pending;
  assert.equal(doc.getElementById('digimon-refresh').disabled, false, 'the button is re-enabled after the load');
});

test('the submit handler refreshes and can be detached', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  const handle = ui.attachDigimonUi({ document: doc, digimonApi: api });
  const form = doc.getElementById('digimon-form');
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
  ui.attachDigimonUi({ document: doc });
  const result = doc.getElementById('digimon-result');
  result.classList.remove('is-empty');
  result.textContent = 'stale';
  ui.attachDigimonUi({ document: doc }).onClear();
  assert.equal(result.textContent, '');
  assert.ok(result.classList.contains('is-empty'));
  const status = doc.getElementById('digimon-status');
  assert.ok(status.textContent.indexOf('Nothing was saved') !== -1);
});
