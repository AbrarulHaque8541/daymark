'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let ui;
if (typeof require === 'function') {
  ui = require('../hogwarts-ui.js');
}
if (!ui) ui = globalThis.DaymarkHogwartsUi;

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
  return {
    character: {
      name: 'Harry Potter',
      house: 'Gryffindor',
      species: 'human',
      ancestry: 'half-blood',
      actor: 'Daniel Radcliffe',
      patronus: 'stag',
      wizard: true,
      yearOfBirth: 1980,
      wandWood: 'holly',
      wandCore: 'phoenix tail feather',
      dropped: 0,
      total: 1
    },
    calls: 0,
    fail: false,
    fetchesHogwarts() {
      this.calls += 1;
      if (this.fail) return Promise.reject(new Error('The request timed out. Check your connection and try again.'));
      return Promise.resolve(this.character);
    },
    classifiesError(error) {
      const message = error && error.message ? String(error.message) : '';
      if (message.indexOf('timed out') !== -1) return 'The request timed out. Check your connection and try again.';
      return null;
    }
  };
}

test('the hogwarts card id is unique and owned by the ui module', () => {
  assert.equal(ui.CARD_ID, 'hogwarts-card');
  assert.equal(typeof ui.attachHogwartsUi, 'function');
});

test('attachHogwartsUi returns a safe no-op without a document', () => {
  const handle = ui.attachHogwartsUi({});
  assert.equal(typeof handle.onRefresh, 'function');
  assert.equal(typeof handle.onClear, 'function');
  assert.equal(typeof handle.detach, 'function');
  assert.doesNotThrow(() => handle.onRefresh());
  assert.doesNotThrow(() => handle.onClear());
});

test('ensureCard mounts the card after the digimon card', () => {
  const doc = makeDoc();
  const digimonCard = makeElement('aside', 'digimon-card');
  doc.body.appendChild(digimonCard);
  ui.attachHogwartsUi({ document: doc });
  const card = doc.getElementById('hogwarts-card');
  assert.ok(card, 'the card is mounted');
  assert.equal(card.parentNode, doc.body);
  assert.equal(doc.body.children.indexOf(card), doc.body.children.indexOf(digimonCard) + 1,
    'the hogwarts card mounts right after the digimon card');
});

test('ensureCard reuses an existing card instead of duplicating it', () => {
  const doc = makeDoc();
  ui.attachHogwartsUi({ document: doc });
  ui.attachHogwartsUi({ document: doc });
  const rendered = doc.body.children.filter((child) => child.id === 'hogwarts-card');
  assert.equal(rendered.length, 1);
});

test('the card exposes load, clear, status and result controls', () => {
  const doc = makeDoc();
  ui.attachHogwartsUi({ document: doc });
  for (const id of ['hogwarts-refresh', 'hogwarts-clear', 'hogwarts-form', 'hogwarts-status', 'hogwarts-result']) {
    assert.ok(doc.getElementById(id), id + ' must exist');
  }
  const refresh = doc.getElementById('hogwarts-refresh');
  assert.equal(refresh.getAttribute('type'), 'submit');
  const clear = doc.getElementById('hogwarts-clear');
  assert.equal(clear.getAttribute('type'), 'button');
});

test('onRefresh renders a clean profile with every reported line and house aria-label', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  ui.attachHogwartsUi({ document: doc, hogwartsApi: api, now: () => '2026-12-26T00:00:00.000Z' });
  await ui.attachHogwartsUi({ document: doc, hogwartsApi: api }).onRefresh();
  assert.equal(api.calls, 1);
  const result = doc.getElementById('hogwarts-result');
  const title = findChild(result, (node) => node.className === 'hogwarts-title');
  assert.ok(title, 'the title renders');
  assert.equal(title.textContent, 'Harry Potter');
  const house = findChild(result, (node) => node.className === 'hogwarts-house');
  assert.equal(house.textContent, 'House: Gryffindor');
  const item = findChild(result, (node) => node.className && node.className.indexOf('hogwarts-item') !== -1);
  assert.equal(item.getAttribute('aria-label'), 'Harry Potter, Gryffindor');
  const species = findChild(result, (node) => node.className === 'hogwarts-species');
  assert.ok(species.textContent.indexOf('Species: human') !== -1);
  assert.ok(species.textContent.indexOf('Ancestry: half-blood') !== -1);
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-actor').textContent, 'Played by Daniel Radcliffe');
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-patronus').textContent, 'Patronus: stag');
  assert.ok(findChild(result, (node) => node.className === 'hogwarts-wand').textContent.indexOf('Wand wood: holly') !== -1);
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-born').textContent, 'Born around 1980');
  const link = findChild(result, (node) => node.tagName === 'A');
  assert.equal(link.href, 'https://hp-api.onrender.com');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  const status = doc.getElementById('hogwarts-status');
  assert.ok(status.textContent.indexOf('Loaded Harry Potter') === 0, 'the status confirms the load');
  const form = doc.getElementById('hogwarts-form');
  assert.equal(form.getAttribute('aria-busy'), 'false', 'the busy state is released');
  assert.equal(doc.getElementById('hogwarts-refresh').disabled, false);
});

test('onRefresh never renders an image element (the card is text-only)', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  ui.attachHogwartsUi({ document: doc, hogwartsApi: api });
  await ui.attachHogwartsUi({ document: doc, hogwartsApi: api }).onRefresh();
  const result = doc.getElementById('hogwarts-result');
  assert.equal(findChild(result, (node) => node.tagName === 'IMG'), null);
});

test('onRefresh degrades missing optional fields to honest text and aria-label', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.character = {
    name: 'The Grey Lady', house: null, species: null, ancestry: null,
    actor: null, patronus: null, wizard: null, yearOfBirth: null,
    wandWood: null, wandCore: null, dropped: 2, total: 3
  };
  ui.attachHogwartsUi({ document: doc, hogwartsApi: api });
  await ui.attachHogwartsUi({ document: doc, hogwartsApi: api }).onRefresh();
  const result = doc.getElementById('hogwarts-result');
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-house').textContent, 'House not reported by the API');
  const item = findChild(result, (node) => node.className && node.className.indexOf('hogwarts-item') !== -1);
  assert.equal(item.getAttribute('aria-label'), 'The Grey Lady, house not reported');
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-species'), null);
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-actor'), null);
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-patronus'), null);
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-wand'), null);
  assert.equal(findChild(result, (node) => node.className === 'hogwarts-born'), null);
  const dropped = findChild(result, (node) => node.className === 'hogwarts-dropped');
  assert.ok(dropped, 'the dropped line renders');
  assert.ok(dropped.textContent.indexOf('Dropped 2 unreadable entries') !== -1);
  assert.equal(findChild(result, (node) => node.tagName === 'IMG'), null);
});

test('onRefresh reports errors honestly through the status line', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  api.fail = true;
  ui.attachHogwartsUi({ document: doc, hogwartsApi: api });
  await ui.attachHogwartsUi({ document: doc, hogwartsApi: api }).onRefresh();
  const status = doc.getElementById('hogwarts-status');
  assert.ok(status.textContent.indexOf('timed out') !== -1);
  assert.ok(status.classList.contains('is-error'));
});

test('onRefresh reports an unavailable api instead of throwing', async () => {
  const doc = makeDoc();
  ui.attachHogwartsUi({ document: doc, hogwartsApi: null });
  await ui.attachHogwartsUi({ document: doc, hogwartsApi: null }).onRefresh();
  const status = doc.getElementById('hogwarts-status');
  assert.ok(status.textContent.indexOf('unavailable in this environment') !== -1);
});

test('the busy guard blocks concurrent refreshes', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  let release = null;
  api.fetchesHogwarts = () => new Promise((resolve) => { release = resolve; });
  const first = ui.attachHogwartsUi({ document: doc, hogwartsApi: api });
  const pending = first.onRefresh();
  assert.equal(doc.getElementById('hogwarts-refresh').disabled, true, 'the button is disabled while busy');
  first.onRefresh();
  release({ name: 'Late', house: null, dropped: 0, total: 1 });
  await pending;
  assert.equal(doc.getElementById('hogwarts-refresh').disabled, false, 'the button is re-enabled after the load');
});

test('the submit handler refreshes and can be detached', async () => {
  const doc = makeDoc();
  const api = fakeApi();
  const handle = ui.attachHogwartsUi({ document: doc, hogwartsApi: api });
  const form = doc.getElementById('hogwarts-form');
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
  ui.attachHogwartsUi({ document: doc });
  const result = doc.getElementById('hogwarts-result');
  result.classList.remove('is-empty');
  result.textContent = 'stale';
  ui.attachHogwartsUi({ document: doc }).onClear();
  assert.equal(result.textContent, '');
  assert.ok(result.classList.contains('is-empty'));
  const status = doc.getElementById('hogwarts-status');
  assert.ok(status.textContent.indexOf('Nothing was saved') !== -1);
});
