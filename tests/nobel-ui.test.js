'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let nobelUi;
if (typeof require === 'function') {
  nobelUi = require('../nobel-ui.js');
}
if (!nobelUi) nobelUi = globalThis.DaymarkNobelUi;

function makeElement(id, doc) {
  const element = {
    id: id || '',
    className: '',
    textContent: '',
    disabled: false,
    children: [],
    firstChild: null,
    attributes: {},
    classes: new Set(),
    appendChild(child) {
      element.children.push(child);
      element.firstChild = element.children[0];
      child.parentNode = element;
      return child;
    },
    removeChild(child) {
      const index = element.children.indexOf(child);
      if (index !== -1) element.children.splice(index, 1);
      element.firstChild = element.children[0] || null;
      return child;
    },
    setAttribute(name, value) { element.attributes[name] = value; },
    addEventListener() {},
    insertBefore(child, ref) {
      const index = ref ? element.children.indexOf(ref) : -1;
      if (index === -1) element.children.push(child);
      else element.children.splice(index, 0, child);
      element.firstChild = element.children[0];
      child.parentNode = element;
      return child;
    },
    classList: {
      add(name) { element.classes.add(name); },
      remove(name) { element.classes.delete(name); },
      toggle(name, force) {
        const on = force === undefined ? !element.classes.has(name) : Boolean(force);
        if (on) element.classes.add(name); else element.classes.delete(name);
        return on;
      }
    },
    parentNode: null
  };
  Object.defineProperty(element, 'nextSibling', {
    get() {
      if (!element.parentNode) return null;
      const siblings = element.parentNode.children;
      const index = siblings.indexOf(element);
      return index >= 0 ? siblings[index + 1] || null : null;
    }
  });
  return element;
}

function makeDoc() {
  const doc = {
    body: makeElement('body', null),
    createElement(tag) {
      const element = makeElement('', doc);
      element.tagName = String(tag).toUpperCase();
      return element;
    },
    getElementById(id) {
      const find = (node) => {
        if (!node) return null;
        if (node.id === id) return node;
        for (const child of node.children) {
          const found = find(child);
          if (found) return found;
        }
        return null;
      };
      return find(doc.body);
    },
    register(element) {
      element.parentNode = doc.body;
      doc.body.children.push(element);
      return element;
    }
  };
  return doc;
}

function spotlightFixture() {
  return {
    year: 1921,
    category: 'Physics',
    name: 'Albert Einstein',
    display: { text: 'Albert Einstein', truncated: false },
    motivation: 'for his services to Theoretical Physics',
    motivationDisplay: { text: 'for his services to Theoretical Physics', truncated: false },
    profileUrl: 'https://www.nobelprize.org/'
  };
}

function makeEnv(doc, overrides) {
  const env = Object.assign({
    document: doc,
    window: {},
    now: () => '2026-12-13T10:00:00Z'
  }, overrides || {});
  return env;
}

function successfulApi() {
  return {
    fetchesSpotlight: async () => spotlightFixture(),
    classifiesError: (error) => error && error.message
  };
}

test('ensureCard injects the labelled card once and after the newest glance card', () => {
  const doc = makeDoc();
  const anchor = makeElement('hackernews-card', doc);
  const host = makeElement('host', doc);
  host.appendChild(anchor);
  doc.register(host);
  const aside = nobelUi.ensureCard(doc);
  assert.equal(aside.id, 'nobel-card');
  assert.equal(aside.className, 'briefing-card');
  assert.ok(host.children.indexOf(aside) !== -1, 'the card is attached to the host');
  assert.equal(host.children[1], aside, 'the card lands right after the anchor');
  const again = nobelUi.ensureCard(doc);
  assert.equal(again, aside, 'a second call reuses the existing card');
});

test('a successful check renders the spotlight and an honest status line', async () => {
  const doc = makeDoc();
  const api = successfulApi();
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: async () => { throw new Error('unused'); } }));
  await ui.onCheck();
  const result = doc.getElementById('nobel-result');
  const texts = result.children.map((child) => child.textContent).join(' | ');
  assert.ok(texts.indexOf('1921 · Physics') !== -1, 'year and category rendered');
  assert.ok(texts.indexOf('Albert Einstein') !== -1, 'laureate name rendered');
  assert.ok(texts.indexOf('Citation: for his services to Theoretical Physics') !== -1, 'citation rendered');
  const status = doc.getElementById('nobel-status').textContent;
  assert.ok(status.indexOf('nothing saved on this device') !== -1, 'status discloses statelessness');
});

test('a truncated name and citation keep the honest ellipsis flags', async () => {
  const doc = makeDoc();
  const fixture = spotlightFixture();
  fixture.display = { text: 'Albert', truncated: true };
  fixture.motivationDisplay = { text: 'for his', truncated: true };
  const api = { fetchesSpotlight: async () => fixture, classifiesError: (e) => e.message };
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: async () => ({}) }));
  await ui.onCheck();
  const texts = doc.getElementById('nobel-result').children.map((child) => child.textContent).join(' | ');
  assert.ok(texts.indexOf('Albert…') !== -1, 'truncated name flagged');
  assert.ok(texts.indexOf('for his…') !== -1, 'truncated citation flagged');
});

test('a laureate without a readable citation degrades honestly', async () => {
  const doc = makeDoc();
  const fixture = spotlightFixture();
  fixture.motivation = null;
  fixture.motivationDisplay = null;
  const api = { fetchesSpotlight: async () => fixture, classifiesError: (e) => e.message };
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: async () => ({}) }));
  await ui.onCheck();
  const texts = doc.getElementById('nobel-result').children.map((child) => child.textContent).join(' | ');
  assert.ok(texts.indexOf('no readable citation was recorded') !== -1, 'honest citation fallback');
});

test('a thrown spotlight error surfaces the friendly message and clears the view', async () => {
  const doc = makeDoc();
  const api = {
    fetchesSpotlight: async () => { throw new Error('The public Nobel Prize API limited this request. Try again in a moment.'); },
    classifiesError: (error) => error.message
  };
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: async () => ({}) }));
  await ui.onCheck();
  await ui.onCheck();
  const status = doc.getElementById('nobel-status').textContent;
  assert.ok(status.indexOf('limited this request') !== -1, 'friendly error surfaced');
  const result = doc.getElementById('nobel-result');
  assert.equal(result.children.length, 0, 'failed checks leave no stale rows');
});

test('an unclassified error falls back to the raw message', async () => {
  const doc = makeDoc();
  const api = {
    fetchesSpotlight: async () => { throw new Error('mystery failure'); },
    classifiesError: () => null
  };
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: async () => ({}) }));
  await ui.onCheck();
  const status = doc.getElementById('nobel-status').textContent;
  assert.ok(status.indexOf('mystery failure') !== -1, 'raw message disclosed');
});

test('a missing api degrades with an unavailable message and never throws', async () => {
  const doc = makeDoc();
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: null, fetch: async () => ({}) }));
  await ui.onCheck();
  const status = doc.getElementById('nobel-status').textContent;
  assert.ok(status.indexOf('unavailable in this environment') !== -1, 'unavailable message shown');
});

test('a missing fetch degrades before any request is attempted', async () => {
  const doc = makeDoc();
  let attempted = 0;
  const api = {
    fetchesSpotlight: async () => { attempted += 1; return spotlightFixture(); },
    classifiesError: (e) => e.message
  };
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: null }));
  await ui.onCheck();
  assert.equal(attempted, 0, 'no request attempted without fetch');
  const status = doc.getElementById('nobel-status').textContent;
  assert.ok(status.indexOf('fetch is unavailable') !== -1, 'honest fetch message');
});

test('the busy guard collapses concurrent checks into one', async () => {
  const doc = makeDoc();
  let calls = 0;
  const api = {
    fetchesSpotlight: async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 0));
      return spotlightFixture();
    },
    classifiesError: (e) => e.message
  };
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: async () => ({}) }));
  await Promise.all([ui.onCheck(), ui.onCheck(), ui.onCheck()]);
  assert.equal(calls, 1, 'only one spotlight fetch per burst');
  const check = doc.getElementById('nobel-check');
  assert.equal(check.disabled, false, 'busy state released after completion');
});

test('clear empties the result and explains how to draw again', async () => {
  const doc = makeDoc();
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: successfulApi(), fetch: async () => ({}) }));
  await ui.onCheck();
  ui.onClear();
  const result = doc.getElementById('nobel-result');
  assert.equal(result.children.length, 0, 'clear empties the view');
  const status = doc.getElementById('nobel-status').textContent;
  assert.ok(status.indexOf('new draw') !== -1, 'clear status explains the next step');
});

test('clear during a busy check is a no-op', async () => {
  const doc = makeDoc();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const api = {
    fetchesSpotlight: async () => { await gate; return spotlightFixture(); },
    classifiesError: (e) => e.message
  };
  const ui = nobelUi.attachNobelUi(makeEnv(doc, { nobelApi: api, fetch: async () => ({}) }));
  const pending = ui.onCheck();
  ui.onClear();
  release();
  await pending;
  const result = doc.getElementById('nobel-result');
  assert.ok(result.children.length > 0, 'the clear during busy did not wipe the finished render');
  ui.detach();
});
