'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// Load the UI module the way the browser does (as an IIFE on a shared
// root) so the window/document boot guards stay inert in tests.
const root = globalThis;

let hnLogic = null;
try { hnLogic = require('../hacker-news-logic.js'); } catch (error) { hnLogic = null; }
root.DaymarkHackerNews = hnLogic || root.DaymarkHackerNews;

const uiModule = require('../hacker-news-ui.js');
const attachHackerNewsUi = uiModule.attachHackerNewsUi;

function makeElement(id) {
  const element = {
    id: id,
    children: [],
    className: '',
    attributes: {},
    disabled: false,
    value: '',
    listeners: {},
    firstChild: null,
    textContent: '',
    classList: {
      _set: new Set(),
      add(name) { this._set.add(name); },
      remove(name) { this._set.delete(name); },
      toggle(name, force) {
        if (force === undefined) {
          if (this._set.has(name)) { this._set.delete(name); return false; }
          this._set.add(name); return true;
        }
        if (force) { this._set.add(name); return true; }
        this._set.delete(name); return false;
      },
      contains(name) { return this._set.has(name); }
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return this.attributes[name]; },
    appendChild(child) {
      child.parentNode = element;
      element.children.push(child);
      if (!element.firstChild) element.firstChild = child;
      return child;
    },
    removeChild(child) {
      const index = element.children.indexOf(child);
      if (index !== -1) element.children.splice(index, 1);
      if (element.firstChild === child) element.firstChild = element.children[0] || null;
      return child;
    },
    addEventListener(name, handler) { element.listeners[name] = handler; },
    insertBefore(newNode, reference) {
      if (!reference) return element.appendChild(newNode);
      const index = element.children.indexOf(reference);
      if (index === -1) return element.appendChild(newNode);
      element.children.splice(index, 0, newNode);
      if (!element.firstChild) element.firstChild = newNode;
      return newNode;
    }
  };
  return element;
}

function makeDocument() {
  const byId = {};
  const doc = {
    getElementById(id) { return byId[id] || null; },
    createElement(tag) {
      const element = makeElement('');
      element.tagName = String(tag).toUpperCase();
      Object.defineProperty(element, 'id', {
        get() { return element._id; },
        set(value) {
          element._id = value;
          if (value) byId[value] = element;
          else delete byId[element._id];
        },
        configurable: true
      });
      return element;
    },
    body: makeElement('body'),
    _register(element) { byId[element.id] = element; return element; }
  };
  doc._byId = byId;
  return doc;
}

function stubApi(overrides) {
  const base = hnLogic || {
    docUrl: 'https://hn.algolia.com/api',
    classifiesError: () => null,
    fetchesFrontPage: async () => stubListing()
  };
  return Object.assign({}, base, overrides || {});
}

function stubListing() {
  return {
    total: 3,
    shown: 3,
    omitted: 0,
    items: [
      { id: '50857001', title: 'Show HN: I built a tiny tide clock', display: { text: 'Show HN: I built a tiny tide clock', truncated: false }, url: null, discussionUrl: 'https://news.ycombinator.com/item?id=50857001', author: 'tide-fan', points: 733, comments: 42 },
      { id: '50856999', title: 'The hidden cost of build pipelines', display: { text: 'The hidden cost of build pipelines', truncated: false }, url: 'https://example.com/builds', discussionUrl: 'https://news.ycombinator.com/item?id=50856999', author: 'infra-bob', points: 733, comments: 90 },
      { id: '50857431', title: 'GPT-6.3 Astra', display: { text: 'GPT-6.3 Astra', truncated: false }, url: 'https://openai.com/index/introducing-gpt-6-3-astra/', discussionUrl: 'https://news.ycombinator.com/item?id=50857431', author: 'sfkgtbor', points: 512, comments: 187 }
    ]
  };
}

function setup(envOverrides) {
  const doc = makeDocument();
  const env = Object.assign({
    document: doc,
    window: {},
    now: () => '2026-12-12T12:00:00.000Z',
    fetch: async () => { throw new Error('stub fetch must be overridden by the api stub'); }
  }, envOverrides || {});
  const handle = attachHackerNewsUi(env);
  return { doc: doc, handle: handle };
}

function findCard(doc) {
  return doc.getElementById('hackernews-card');
}

function resultLines(doc) {
  const result = doc.getElementById('hackernews-result');
  return result.children.map((child) => child.textContent);
}

test('attachHackerNewsUi requires a document', () => {
  assert.throws(() => attachHackerNewsUi({}), /document/);
  assert.throws(() => attachHackerNewsUi(null), /document/);
});

test('the Hacker News card is created once and reused', () => {
  const doc = makeDocument();
  const env = { document: doc, window: {} };
  const handle = attachHackerNewsUi(env);
  assert.ok(findCard(doc), 'the card must exist after attach');
  const again = attachHackerNewsUi(env);
  assert.equal(findCard(doc).children.length > 0, true);
  assert.ok(again, 'a second attach must reuse the existing card');
  handle.detach();
});

test('the card markup carries the expected structure and labels', () => {
  const { doc } = setup();
  const card = findCard(doc);
  assert.equal(card.tagName, 'ASIDE');
  assert.equal(card.className, 'briefing-card');
  const heading = card.children.find((child) => child.id === 'hackernews-heading');
  assert.ok(heading, 'the card must have a labelled heading');
  assert.equal(heading.textContent, 'Hacker News front page glance');
  const description = card.children.find((child) => child.id === 'hackernews-description');
  assert.ok(description, 'the card must have a description');
  assert.ok(description.textContent.indexOf('no API key') !== -1, 'the description must disclose the keyless source');
  assert.ok(doc.getElementById('hackernews-form'), 'the form must exist');
  assert.ok(doc.getElementById('hackernews-check'), 'the check button must exist');
  assert.ok(doc.getElementById('hackernews-clear'), 'the clear button must exist');
  assert.ok(doc.getElementById('hackernews-status'), 'the status line must exist');
  assert.ok(doc.getElementById('hackernews-result'), 'the result area must exist');
});

test('the check button is wired and the empty state renders after a clear', () => {
  const { doc, handle } = setup();
  const check = doc.getElementById('hackernews-check');
  assert.equal(typeof check.listeners.click, 'function', 'the check button must be clickable');
  handle.onClear();
  const status = doc.getElementById('hackernews-status');
  assert.match(status.textContent, /Cleared/);
  const result = doc.getElementById('hackernews-result');
  assert.equal(result.classList.contains('is-empty'), true, 'the empty state class must be applied');
});

test('a successful check renders stories, links and attribution', async () => {
  const listing = stubListing();
  const { doc, handle } = setup({
    hackerNewsApi: stubApi({ fetchesFrontPage: async () => listing }),
    fetch: async () => { throw new Error('must not be used'); }
  });
  await handle.onCheck();
  const lines = resultLines(doc);
  assert.ok(lines.some((line) => line.indexOf('1. Show HN: I built a tiny tide clock') !== -1), 'the top story line must render');
  assert.ok(lines.some((line) => line.indexOf('733 points') !== -1), 'the points must render');
  assert.ok(lines.some((line) => line.indexOf('187 comments') !== -1), 'the comment count must render');
  const hrefs = doc.getElementById('hackernews-result').children
    .filter((child) => child.tagName === 'A')
    .map((child) => child.attributes.href);
  assert.ok(hrefs.some((href) => href.indexOf('https://news.ycombinator.com/item?id=50857001') === 0), 'a discussion link must render');
  assert.ok(!hrefs.some((href) => href.indexOf('http://') === 0), 'no plain-http link may render');
  assert.ok(lines.some((line) => line.indexOf('hn.algolia.com') !== -1), 'the attribution must name the Algolia host');
});

test('an omitted-count line renders when stories are capped', async () => {
  const listing = stubListing();
  listing.omitted = 45;
  const { doc, handle } = setup({
    hackerNewsApi: stubApi({ fetchesFrontPage: async () => listing })
  });
  await handle.onCheck();
  const lines = resultLines(doc);
  assert.ok(lines.some((line) => line.indexOf('45 more front-page stories') !== -1), 'the omitted count must render honestly');
});

test('an empty listing renders the honest empty state without a crash', async () => {
  const { doc, handle } = setup({
    hackerNewsApi: stubApi({ fetchesFrontPage: async () => ({ total: 0, shown: 0, omitted: 0, items: [] }) })
  });
  await handle.onCheck();
  const lines = resultLines(doc);
  assert.ok(lines.some((line) => line.indexOf('front page is empty') !== -1));
});

test('a rejected check renders the friendly error and clears old results', async () => {
  const listing = stubListing();
  let failNext = false;
  const { doc, handle } = setup({
    hackerNewsApi: stubApi({
      fetchesFrontPage: async () => {
        if (failNext) throw new Error('The Hacker News request timed out.');
        return listing;
      },
      classifiesError: (error) => 'The request timed out. Check your connection and try again.'
    })
  });
  await handle.onCheck();
  assert.ok(resultLines(doc).length > 0, 'the first check must render results');
  failNext = true;
  await handle.onCheck();
  const status = doc.getElementById('hackernews-status');
  assert.match(status.textContent, /timed out/);
  assert.equal(resultLines(doc).length, 0, 'old results must be cleared on failure');
  assert.equal(status.classList.contains('is-success'), false);
});

test('an unclassified error still shows the raw message honestly', async () => {
  const { doc, handle } = setup({
    hackerNewsApi: stubApi({ fetchesFrontPage: async () => { throw new Error('odd failure'); }, classifiesError: () => null })
  });
  await handle.onCheck();
  const status = doc.getElementById('hackernews-status');
  assert.match(status.textContent, /odd failure/);
});

test('the check is guarded against concurrent double clicks', async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  let release = () => {};
  const gate = new Promise((resolve) => { release = resolve; });
  const { doc, handle } = setup({
    hackerNewsApi: stubApi({
      fetchesFrontPage: async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await gate;
        inFlight -= 1;
        return stubListing();
      }
    })
  });
  const first = handle.onCheck();
  await handle.onCheck();
  release();
  await first;
  assert.equal(maxInFlight, 1, 'the second click must be ignored while busy');
});

test('the check button shows the busy state while a request is in flight', async () => {
  let release = () => {};
  const gate = new Promise((resolve) => { release = resolve; });
  const { doc, handle } = setup({
    hackerNewsApi: stubApi({ fetchesFrontPage: async () => { await gate; return stubListing(); } })
  });
  const pending = handle.onCheck();
  const check = doc.getElementById('hackernews-check');
  assert.equal(check.disabled, true, 'the check button must be disabled while busy');
  assert.equal(check.classList.contains('is-busy'), true);
  release();
  await pending;
  assert.equal(check.disabled, false, 'the check button must be re-enabled after the check');
});

test('a missing fetch implementation reports the browser limitation honestly', async () => {
  const { doc, handle } = setup({ hackerNewsApi: stubApi(), fetch: null });
  await handle.onCheck();
  const status = doc.getElementById('hackernews-status');
  assert.match(status.textContent, /fetch is unavailable/);
});

test('a missing api reports the environment limitation honestly', async () => {
  const saved = globalThis.DaymarkHackerNews;
  globalThis.DaymarkHackerNews = undefined;
  try {
    const { doc, handle } = setup({ hackerNewsApi: null });
    await handle.onCheck();
    const status = doc.getElementById('hackernews-status');
    assert.match(status.textContent, /unavailable in this environment/);
  } finally {
    globalThis.DaymarkHackerNews = saved;
  }
});

test('the card is injected after the tide card when the anchor exists', () => {
  const doc = makeDocument();
  const anchor = makeElement('tide-card');
  doc.body.appendChild(anchor);
  attachHackerNewsUi({ document: doc, window: {} });
  const card = doc.getElementById('hackernews-card');
  assert.ok(card, 'the Hacker News card must exist');
  const index = doc.body.children.indexOf(card);
  assert.equal(index, 1, 'the card must sit right after the tide card');
});

test('the card falls back to the body when no anchor exists', () => {
  const doc = makeDocument();
  attachHackerNewsUi({ document: doc, window: {} });
  const card = doc.getElementById('hackernews-card');
  assert.ok(card, 'the card must still be attached');
  assert.ok(doc.body.children.indexOf(card) !== -1, 'the card must be a body child');
});

test('the card wires nothing at import time beyond the guarded boot', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'hacker-news-ui.js'), 'utf8');
  assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in hacker-news-ui.js');
  assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in hacker-news-ui.js');
  assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in hacker-news-ui.js');
});
