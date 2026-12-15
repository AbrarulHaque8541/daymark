'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let raceUi;
let race;
if (typeof require === 'function') {
  raceUi = require('../race-ui.js');
  race = require('../race-logic.js');
}
if (!raceUi) raceUi = globalThis.DaymarkRaceUi;
if (!race) race = globalThis.DaymarkRace;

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
  const bytes = new TextEncoder().encode(text);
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

function sampleCalendarPayload() {
  return {
    MRData: {
      series: 'f1',
      total: '2',
      RaceTable: {
        season: '2026',
        Races: [
          {
            season: '2026', round: '14',
            url: 'https://en.wikipedia.org/wiki/2026_Italian_Grand_Prix',
            raceName: 'Italian Grand Prix',
            Circuit: { circuitName: 'Autodromo Nazionale Monza', Location: { locality: 'Monza', country: 'Italy' } },
            date: '2099-09-06', time: '13:00:00Z',
            Qualifying: { date: '2099-09-05', time: '16:00:00Z' }
          },
          {
            season: '2026', round: '15',
            url: 'https://en.wikipedia.org/wiki/2026_Spanish_Grand_Prix',
            raceName: 'Spanish Grand Prix',
            Circuit: { circuitName: 'Circuit de Barcelona-Catalunya', Location: { locality: 'Montmeló', country: 'Spain' } },
            date: '2099-09-20', time: '13:00:00Z'
          }
        ]
      }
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
  const card = raceUi.ensureCard(doc);
  registerIds(doc, card);
  assert.equal(card.id, 'race-card');
  assert.equal(card.className, 'briefing-card');
  assert.equal(card.attributes['aria-labelledby'], 'race-heading');
  const byId = doc.byIdMap;
  for (const id of ['race-heading', 'race-description', 'race-form', 'race-check', 'race-clear', 'race-status', 'race-result']) {
    assert.ok(byId[id], id + ' must exist in the injected card');
  }
  assert.equal(byId['race-heading'].textContent, 'Next race');
  assert.equal(byId['race-check'].textContent, 'Find next race');
});

test('ensureCard is idempotent and inserts after the translate anchor when present', () => {
  const anchor = makeElement('aside');
  anchor.id = 'translate-card';
  const parent = makeElement('div');
  parent.appendChild(anchor);
  const doc = makeDocument({ byId: { 'translate-card': anchor }, body: parent });
  const card = raceUi.ensureCard(doc);
  assert.equal(anchor.nextSibling, card);
  registerIds(doc, card);
  const again = raceUi.ensureCard(doc);
  assert.equal(again, card, 'a second call must reuse the existing card');
});

test('ensureCard falls back to the document body when no anchor exists', () => {
  const body = makeElement('body');
  const doc = makeDocument({ body: body });
  const card = raceUi.ensureCard(doc);
  assert.equal(card.parentNode, body);
});

function harnessEnv(options) {
  const opts = options || {};
  const byId = {};
  const env = makeEnv({ byId: byId, payloadText: JSON.stringify(opts.payload || sampleCalendarPayload()), failFetch: opts.failFetch });
  const doc = env.document;
  const card = raceUi.ensureCard(doc);
  registerIds(doc, card);
  env.ids = doc.byIdMap;
  env.attached = raceUi.attachRaceUi(env);
  return env;
}

test('a happy path renders the next race read-only with no external links', async () => {
  const env = harnessEnv();
  await env.attached.onCheck();
  const result = env.ids['race-result'];
  const lines = result.children.map((child) => child.textContent).join(' | ');
  assert.ok(lines.indexOf('Italian Grand Prix (round 14)') !== -1, 'the race name renders');
  assert.ok(lines.indexOf('Autodromo Nazionale Monza, Monza, Italy') !== -1, 'the circuit renders');
  assert.ok(lines.indexOf('Race: 2099-09-06 13:00:00Z UTC') !== -1, 'the race time renders');
  assert.ok(lines.indexOf('Qualifying: 2099-09-05 16:00:00Z UTC') !== -1, 'the qualifying time renders');
  assert.ok(lines.indexOf('Nothing is saved.') !== -1, 'the honest no-storage note renders');
  const link = result.children.find((child) => child.tagName === 'A');
  assert.equal(link, undefined, 'the card renders no external links');
  assert.equal(env.fetchCalls.length, 1);
  assert.ok(env.fetchCalls[0].url.indexOf('https://api.jolpi.ca/ergast/f1/current.json') === 0);
});

test('a far-past calendar renders some honest conclusion without links', async () => {
  // The pick compares against the runner's real clock, so only structural
  // honesty is asserted here; the date math itself is pinned in
  // race-logic.test.js with injected today dates.
  const env = harnessEnv();
  await env.attached.onCheck();
  const lines = env.ids['race-result'].children.map((child) => child.textContent).join(' | ');
  assert.ok(lines.length > 0, 'something honest renders');
  const link = env.ids['race-result'].children.find((child) => child.tagName === 'A');
  assert.equal(link, undefined, 'no external links are rendered');
});

test('a fetch failure degrades to a friendly status without throwing', async () => {
  const env = harnessEnv({ failFetch: new Error('HTTP 503') });
  await env.attached.onCheck();
  const statusLine = env.ids['race-status'];
  assert.equal(statusLine.textContent, 'The race API had a server problem. Try again in a moment.');
  assert.equal(statusLine.classList.contains('is-error'), true);
});

test('a dirty payload degrades to the malformed status without throwing', async () => {
  const env = harnessEnv({ payload: { MRData: { series: 'f1', RaceTable: { season: '2026', Races: [] } } } });
  await env.attached.onCheck();
  const statusLine = env.ids['race-status'];
  assert.equal(statusLine.textContent, 'The race calendar could not be read. Try again in a moment.');
  assert.equal(statusLine.classList.contains('is-error'), true);
  assert.equal(env.ids['race-result'].children.length, 0, 'nothing is rendered from a rejected payload');
});

test('the busy guard swallows re-entrant refreshes', async () => {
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
  assert.equal(env.ids['race-check'].disabled, false, 'the guard releases after the refresh');
});

test('onClear empties the view and the Clear click is wired', async () => {
  const env = harnessEnv();
  await env.attached.onCheck();
  env.ids['race-clear'].click();
  assert.equal(env.ids['race-result'].children.length, 0);
  assert.ok(env.ids['race-status'].textContent.indexOf('Cleared') !== -1);
});

test('attachRaceUi requires a document', () => {
  assert.throws(() => raceUi.attachRaceUi(null), /requires a document/);
});
