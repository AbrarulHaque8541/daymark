'use strict';

const test = require('node:test');
const assert = require('node:assert');

let ui;
if (typeof require === 'function') {
  ui = require('../ghibli-ui.js');
}
if (!ui) ui = globalThis.DaymarkGhibliUi;

let logic;
if (typeof require === 'function') {
  logic = require('../ghibli-logic.js');
}
if (!logic) logic = globalThis.DaymarkGhibli;

const fs = require('node:fs');
const path = require('node:path');

// The default fixture renders 8 result children: title, romanised title,
// director, runtime/score, description, poster image, film link, source line.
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

const FILM = {
  id: '2baf70d1-42bb-4437-b551-e5fed5a87abe',
  title: 'Castle in the Sky',
  titleTruncated: false,
  romanisedTitle: 'Tenku no shiro Rapyuta',
  director: 'Hayao Miyazaki',
  directorTruncated: false,
  releaseYear: 1986,
  rtScore: 95,
  runningMinutes: 124,
  description: 'The orphan Sheeta inherited a mysterious crystal.',
  descriptionTruncated: false,
  image: 'https://image.tmdb.org/t/p/w600_and_h900_bestv2/npOnzAbLh6VOIu3naU5QaEcTepo.jpg',
  url: 'https://ghibliapi.vercel.app/films/2baf70d1-42bb-4437-b551-e5fed5a87abe'
};

function stubApi() {
  return {
    fetchesFilms: () => Promise.resolve([FILM]),
    picksRandomFilm: (films, rng) => logic.picksRandomFilm(films, rng),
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
    ghibliApi: opts.api || stubApi(),
    fetch: opts.fetch,
    rng: opts.rng,
    now: () => '2026-12-09T12:00:00.000Z'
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
              const text = opts.payload || JSON.stringify([FILM]);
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

test('ensureCard: creates the stateless Ghibli card with the two buttons', () => {
  const made = makeDoc([]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(card.id, 'ghibli-card');
  assert.strictEqual(made.byId['ghibli-card'], card);
  assert.ok(made.byId['ghibli-surprise'], 'the surprise button must exist');
  assert.strictEqual(made.byId['ghibli-surprise'].getAttribute('type'), 'submit');
  assert.ok(made.byId['ghibli-clear'], 'the clear button must exist');
  const heading = made.byId['ghibli-heading'];
  assert.ok(heading, 'the heading must exist for aria-labelledby');
});

test('ensureCard: inserts after the origin card anchor when present', () => {
  const origin = makeDoc([]).doc.createElement('aside');
  origin.id = 'origin-card';
  const made = makeDoc([origin]);
  const card = ui.ensureCard(made.doc);
  assert.strictEqual(origin.parentNode.children.indexOf(card), 1, 'the Ghibli card must follow the origin card');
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

test('attachGhibliUi: requires a document', () => {
  assert.throws(() => ui.attachGhibliUi({}), /requires a document/);
});

test('attachGhibliUi: a clean draw renders the spotlight, poster and source lines', async () => {
  const made = makeDoc([]);
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { rng: () => 0 }));
  await handle.onSurprise();
  const result = made.byId['ghibli-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN);
  const texts = result.children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('Title: Castle in the Sky') !== -1);
  assert.ok(texts.indexOf('Romanised title: Tenku no shiro Rapyuta') !== -1);
  assert.ok(texts.indexOf('Directed by Hayao Miyazaki (1986)') !== -1);
  assert.ok(texts.indexOf('Runtime: 124 minutes') !== -1);
  assert.ok(texts.indexOf('Rotten Tomatoes score: 95%') !== -1);
  assert.ok(texts.indexOf('Sheeta') !== -1);
  assert.ok(texts.indexOf('ghibliapi.vercel.app') !== -1);
  const poster = result.children[5];
  assert.strictEqual(poster.tagName, 'IMG');
  assert.strictEqual(poster.getAttribute('loading'), 'lazy');
  assert.strictEqual(poster.getAttribute('referrerpolicy'), 'no-referrer');
  const link = result.children[6];
  assert.strictEqual(link.getAttribute('href'), FILM.url);
  assert.ok(/Updated · 2026-12-09 12:00 UTC · nothing saved on this device/.test(made.byId['ghibli-status'].textContent));
  assert.ok(/is-success/.test(made.byId['ghibli-status'].className));
});

test('attachGhibliUi: the rng is forwarded so the draw stays testable', async () => {
  const seenRngs = [];
  const api = stubApi();
  api.picksRandomFilm = (films, rng) => { seenRngs.push(rng); return films[0]; };
  const made = makeDoc([]);
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { api: api, rng: () => 0.5 }));
  await handle.onSurprise();
  assert.strictEqual(seenRngs.length, 1);
  assert.strictEqual(typeof seenRngs[0], 'function');
  assert.strictEqual(seenRngs[0](), 0.5);
});

test('attachGhibliUi: API failures surface a friendly status and clear stale results', async () => {
  const made = makeDoc([]);
  const handle = ui.attachGhibliUi(makeEnv(made.doc));
  await handle.onSurprise();
  const failing = stubApi();
  failing.fetchesFilms = () => Promise.reject(new Error('HTTP 429'));
  const failingEnv = makeEnv(made.doc, { api: failing, fetch: () => Promise.resolve({ ok: true }) });
  const failingHandle = ui.attachGhibliUi(failingEnv);
  await failingHandle.onSurprise();
  assert.ok(/limited this request/.test(made.byId['ghibli-status'].textContent));
  assert.strictEqual(made.byId['ghibli-result'].children.length, 0, 'a failed draw must clear stale results');
});

test('attachGhibliUi: a missing fetch surfaces the browser message', async () => {
  const made = makeDoc([]);
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { fetch: null }));
  await handle.onSurprise();
  assert.ok(/fetch is unavailable/.test(made.byId['ghibli-status'].textContent));
});

test('attachGhibliUi: busy guard ignores a second concurrent draw', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesFilms = () => gate.then(() => [FILM]);
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }), rng: () => 0 }));
  const first = handle.onSurprise();
  await handle.onSurprise(); // must be ignored while the first is in flight
  release();
  await first;
  const result = made.byId['ghibli-result'];
  assert.strictEqual(result.children.length, HAPPY_CHILDREN, 'only one render may land');
});

test('attachGhibliUi: the surprise button is disabled while busy', async () => {
  const made = makeDoc([]);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = stubApi();
  slow.fetchesFilms = () => gate.then(() => [FILM]);
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { api: slow, fetch: () => Promise.resolve({ ok: true }) }));
  const pending = handle.onSurprise();
  assert.strictEqual(made.byId['ghibli-surprise'].disabled, true, 'the surprise button must be disabled while busy');
  release();
  await pending;
  assert.strictEqual(made.byId['ghibli-surprise'].disabled, false);
});

test('attachGhibliUi: Clear empties the result and explains itself', async () => {
  const made = makeDoc([]);
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { rng: () => 0 }));
  await handle.onSurprise();
  handle.onClear();
  assert.strictEqual(made.byId['ghibli-result'].children.length, 0);
  assert.ok(/Cleared/.test(made.byId['ghibli-status'].textContent));
});

test('attachGhibliUi: truncation is disclosed in the card', async () => {
  const made = makeDoc([]);
  const longFilm = Object.assign({}, FILM, {
    title: 't'.repeat(250),
    titleTruncated: true,
    description: 'd'.repeat(500),
    descriptionTruncated: true
  });
  const api = stubApi();
  api.picksRandomFilm = () => longFilm;
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { api: api, fetch: () => Promise.resolve({ ok: true }) }));
  await handle.onSurprise();
  const texts = made.byId['ghibli-result'].children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('title was shortened') !== -1);
  assert.ok(texts.indexOf('description was shortened') !== -1);
});

test('attachGhibliUi: a film without an image still renders fully', async () => {
  const made = makeDoc([]);
  const bareFilm = Object.assign({}, FILM, { image: null, romanisedTitle: null });
  const api = stubApi();
  api.picksRandomFilm = () => bareFilm;
  const handle = ui.attachGhibliUi(makeEnv(made.doc, { api: api, fetch: () => Promise.resolve({ ok: true }) }));
  await handle.onSurprise();
  const result = made.byId['ghibli-result'];
  const tags = result.children.map((c) => c.tagName);
  assert.ok(tags.indexOf('IMG') === -1, 'no poster element may be rendered without an image');
  const texts = result.children.map((c) => c.textContent).join(' | ');
  assert.ok(texts.indexOf('Romanised title') === -1);
  assert.ok(texts.indexOf('Title: Castle in the Sky') !== -1);
});

test('the card source stays clean: no timers, no storage, no saved state', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'ghibli-ui.js'), 'utf8');
  assert.ok(source.indexOf('setTimeout') === -1, 'no timers are allowed in this card');
  assert.ok(source.indexOf('setInterval') === -1, 'no polling is allowed in this card');
  assert.ok(source.indexOf('localStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('sessionStorage') === -1, 'nothing may be saved for this card');
  assert.ok(source.indexOf('FULL_CONTENT_FROM_') === -1, 'no placeholder content is allowed');
  assert.ok(source.indexOf('TODO:') === -1, 'no TODOs are allowed');
});
