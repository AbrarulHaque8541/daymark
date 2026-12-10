'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../swapi-ui.js');
}
if (!ui) ui = globalThis.DaymarkSwapiUi;

let logic;
if (typeof require === 'function') {
  logic = require('../swapi-logic.js');
}
if (!logic) logic = globalThis.DaymarkSwapi;

const fs = require('node:fs');
const path = require('node:path');

// The default fixture renders 8 result children: name, height/mass, born/
// gender, colors, film count, homeworld link, record link, source line.
const HAPPY_CHILDREN = 8;

function makeDoc(bodyChildren) {
  const byId = Object.create(null);
  function makeNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      parentNode: null,
      _text: '',
      className: '',
      attributes: Object.create(null),
      listeners: Object.create(null),
      disabled: false,
      value: '',
      classList: {
        toggle(name, force) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          const index = classes.indexOf(name);
          const shouldHave = force === undefined ? index === -1 : !!force;
          if (shouldHave && index === -1) classes.push(name);
          if (!shouldHave && index !== -1) classes.splice(index, 1);
          node.className = classes.join(' ');
        },
        remove(name) {
          const classes = String(node.className || '').split(' ').filter(Boolean);
          const index = classes.indexOf(name);
          if (index !== -1) classes.splice(index, 1);
          node.className = classes.join(' ');
        }
      },
      appendChild(child) {
        child.parentNode = node;
        node.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        child.parentNode = node;
        if (!ref) {
          node.children.push(child);
          return child;
        }
        const index = node.children.indexOf(ref);
        if (index === -1) {
          node.children.push(child);
        } else {
          node.children.splice(index, 0, child);
        }
        return child;
      },
      setAttribute(name, value) { node.attributes[name] = String(value); },
      getAttribute(name) { return node.attributes[name] === undefined ? null : node.attributes[name]; },
      addEventListener(type, handler) { node.listeners[type] = handler; },
      removeChild(child) {
        const index = node.children.indexOf(child);
        if (index !== -1) node.children.splice(index, 1);
      },
      get firstChild() { return node.children[0] || null; }
    };
    return node;
  }
  const doc = {
    getElementById(id) { return byId[id] || null; },
    createElement(tag) {
      const node = makeNode(tag);
      let currentId = '';
      Object.defineProperty(node, 'id', {
        get() { return currentId; },
        set(value) {
          currentId = value;
          if (value) byId[value] = node;
        },
        configurable: true
      });
      Object.defineProperty(node, 'textContent', {
        get() { return node._text || ''; },
        set(value) {
          node._text = String(value);
          node.children.length = 0;
        },
        configurable: true
      });
      return node;
    },
    addEventListener() {},
    body: makeNode('body')
  };
  (bodyChildren || []).forEach((child) => doc.body.appendChild(child));
  return { doc: doc, byId: byId };
}

const PERSON = {
  id: 1,
  name: 'Luke Skywalker',
  nameTruncated: false,
  height: '172',
  mass: '77',
  birthYear: '19BBY',
  gender: 'male',
  hairColor: 'blond',
  skinColor: 'fair',
  eyeColor: 'blue',
  filmsCount: 3,
  homeworld: 'https://swapi.dev/api/planets/1/',
  url: 'https://swapi.dev/api/people/1/'
};

function stubApi() {
  return {
    fetchesPerson: (fetch, id) => Promise.resolve(Object.assign({}, PERSON, { id: id })),
    picksRandomId: (rng) => logic.picksRandomId(rng),
    classifiesError: logic.classifiesError
  };
}

function makeEnv(doc, options) {
  const opts = options || {};
  const env = {
    document: doc,
    // Hermetic window: the real Node runtime exposes a global fetch, so the
    // card must never fall through to it in tests. An explicit empty window
    // makes "fetch is unavailable" deterministic in CI and in browsers.
    window: {},
    swapiApi: opts.api || stubApi(),
    fetch: opts.fetch,
    rng: opts.rng,
    now: () => '2026-12-10T12:00:00.000Z'
  };
  if (opts.fetch === undefined) {
    env.fetch = () => Promise.resolve({
      ok: true,
      status: 200,
      body: {
        getReader() {
          let served = false;
          return {
            read() {
              if (served) return Promise.resolve({ done: true, value: undefined });
              served = true;
              const text = opts.payload || JSON.stringify(PERSON);
              const bytes = [];
              for (let i = 0; i < text.length; i += 1) bytes.push(text.charCodeAt(i) & 0xff);
              return Promise.resolve({ done: false, value: new Uint8Array(bytes) });
            }
          };
        },
        cancel() { return Promise.resolve(); }
      }
    });
  }
  return env;
}

test('ensureCard: creates the stateless Star Wars codex card with the two buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'swapi-card');
  assert.strictEqual(made.byId['swapi-card'], card);
  assert.ok(made.byId['swapi-spotlight'], 'the spotlight button must exist');
  assert.strictEqual(made.byId['swapi-spotlight'].getAttribute('type'), 'submit');
  assert.ok(made.byId['swapi-clear'], 'the clear button must exist');
  const heading = made.byId['swapi-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
});

test('ensureCard: inserts after the Ghibli card anchor when present', () => {
  const ghibli = makeDoc([]).doc.createElement('aside');
  ghibli.id = 'ghibli-card';
  const made = makeDoc([ghibli]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(ghibli.parentNode.children.indexOf(card), 1, 'the Star Wars card must follow the Ghibli card');
});

test('ensureCard: falls back to the weather card anchor', () => {
  const weather = makeDoc([]).doc.createElement('aside');
  weather.id = 'weather-card';
  const made = makeDoc([weather]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(weather.parentNode.children.indexOf(card), 1);
});

test('ensureCard: reuses an existing card instead of duplicating it', () => {
  const made = makeDoc([]);
  const first = ui.ensureCard(made.doc);
  const second = ui.ensureCard(made.doc);
  assert.strictEqual(first, second);
});

test('attachSwapiUi: requires a document', () => {
  assert.throws(() => ui.attachSwapiUi({}), /requires a document/);
});

test('attachSwapiUi: a clean draw renders the spotlight, links and source lines', async () => {
  const made = makeDoc([]);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { rng: () => 0 }));
  await handle.onSpotlight();
  const result = made.byId['swapi-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const texts = result.children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('Name: Luke Skywalker') !== -1);
  assert.ok(texts.indexOf('Height: 172') !== -1);
  assert.ok(texts.indexOf('Mass: 77') !== -1);
  assert.ok(texts.indexOf('Born: 19BBY') !== -1);
  assert.ok(texts.indexOf('Gender: male') !== -1);
  assert.ok(texts.indexOf('Hair: blond') !== -1);
  assert.ok(texts.indexOf('Appears in 3 films') !== -1);
  assert.ok(texts.indexOf('swapi.dev') !== -1);
  const home = result.children[5];
  assert.strictEqual(home.tagName, 'A');
  assert.strictEqual(home.getAttribute('href'), PERSON.homeworld);
  const link = result.children[6];
  assert.strictEqual(link.getAttribute('href'), PERSON.url);
  assert.ok(/Updated · 2026-12-10 12:00 UTC · nothing saved on this device/.test(made.byId['swapi-status'].textContent));
  assert.ok(/is-success/.test(made.byId['swapi-status'].className));
});

test('attachSwapiUi: the rng is forwarded so the draw stays testable', async () => {
  const seenRngs = [];
  const api = stubApi();
  api.picksRandomId = (rng) => { seenRngs.push(rng); return 1; };
  const made = makeDoc([]);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { api: api, rng: () => 0.5 }));
  await handle.onSpotlight();
  assert.strictEqual(seenRngs.length, 1);
  assert.strictEqual(typeof seenRngs[0], 'function');
  assert.strictEqual(seenRngs[0](), 0.5);
});

test('attachSwapiUi: API failures surface a friendly status and clear stale results', async () => {
  const made = makeDoc([]);
  const handle = ui.attachSwapiUi(makeEnv(made.doc));
  await handle.onSpotlight();
  const failing = stubApi();
  failing.fetchesPerson = () => Promise.reject(new Error('HTTP 429'));
  const failingEnv = makeEnv(made.doc, { api: failing, fetch: () => Promise.resolve({ ok: true }) });
  const failingHandle = ui.attachSwapiUi(failingEnv);
  await failingHandle.onSpotlight();
  assert.ok(/limited this request/.test(made.byId['swapi-status'].textContent));
  assert.strictEqual(made.byId['swapi-result'].children.length, 0, 'a failed draw must clear stale results');
});

test('attachSwapiUi: a missing fetch surfaces the browser message', async () => {
  const made = makeDoc([]);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { fetch: null }));
  await handle.onSpotlight();
  assert.ok(/fetch is unavailable/.test(made.byId['swapi-status'].textContent));
});

test('attachSwapiUi: busy guard ignores a second concurrent draw', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesPerson = () => gate.then(() => PERSON);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }), rng: () => 0 }));
  const first = handle.onSpotlight();
  await handle.onSpotlight(); // must be ignored while the first is in flight
  release();
  await first;
  const result = made.byId['swapi-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN, 'only one render may land');
});

test('attachSwapiUi: the spotlight button is disabled while busy', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesPerson = () => gate.then(() => PERSON);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }) }));
  const pending = handle.onSpotlight();
  assert.strictEqual(made.byId['swapi-spotlight'].disabled, true, 'the spotlight button must be disabled while busy');
  release();
  await pending;
  assert.strictEqual(made.byId['swapi-spotlight'].disabled, false);
});

test('attachSwapiUi: Clear empties the result and explains itself', async () => {
  const made = makeDoc([]);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { rng: () => 0 }));
  await handle.onSpotlight();
  handle.onClear();
  assert.strictEqual(made.byId['swapi-result'].children.length, 0);
  assert.ok(/Cleared/.test(made.byId['swapi-status'].textContent));
});

test('attachSwapiUi: a character without a homeworld still renders fully', async () => {
  const made = makeDoc([]);
  const bare = Object.assign({}, PERSON, { homeworld: null });
  const api = stubApi();
  api.picksRandomId = () => 1;
  api.fetchesPerson = () => Promise.resolve(bare);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { api: api, fetch: () => Promise.resolve({ ok: true }) }));
  await handle.onSpotlight();
  const result = made.byId['swapi-result'];
  const tags = result.children.map((c) => c.tagName);
  assert.strictEqual(tags.filter((t) => t === 'A').length, 1, 'only the record link may be rendered without a homeworld');
  const texts = result.children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('Homeworld record') === -1);
  assert.ok(texts.indexOf('Name: Luke Skywalker') !== -1);
});

test('attachSwapiUi: a singular film count is worded honestly', async () => {
  const made = makeDoc([]);
  const solo = Object.assign({}, PERSON, { filmsCount: 1 });
  const api = stubApi();
  api.picksRandomId = () => 1;
  api.fetchesPerson = () => Promise.resolve(solo);
  const handle = ui.attachSwapiUi(makeEnv(made.doc, { api: api, fetch: () => Promise.resolve({ ok: true }) }));
  await handle.onSpotlight();
  const texts = made.byId['swapi-result'].children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('Appears in 1 film on the codex.') !== -1);
});

test('the card source stays clean: no timers, no storage, no saved state', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'swapi-ui.js'), 'utf8');
  assert.ok(source.indexOf('setTimeout') === -1, 'no timers are allowed in this card');
  assert.ok(source.indexOf('setInterval') === -1, 'no polling is allowed in this card');
  assert.ok(source.indexOf('localStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('sessionStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('FULL_CONTENT_FROM_') === -1, 'no placeholder content is allowed');
  assert.ok(source.indexOf('TODO:') === -1, 'no TODOs are allowed');
});
