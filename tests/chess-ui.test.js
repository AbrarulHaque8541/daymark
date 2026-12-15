'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const chessUi = require('../chess-ui.js');

const rootDir = path.join(__dirname, '..');
const markup = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const requiredList = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'chess-ui.js'), 'utf8');

const VALID_FEN = '5k2/R2B4/1R1p4/3Pp3/4bp2/3r4/P4Pr1/5K2 b - - 0 1';

function validPayload() {
  return {
    game: { id: 'lVdZ7Ji4', perf: { key: 'blitz', name: 'Blitz' }, clock: '3+0' },
    puzzle: {
      id: 'DNaRN',
      rating: 2044,
      plays: 16310,
      solution: ['g2g1', 'f1g1', 'd3d1', 'g1h2', 'd1h1'],
      themes: ['endgame', 'mateIn3'],
      fen: VALID_FEN,
      lastMove: 'b2b6'
    }
  };
}

function utf8Bytes(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) {
        code = 0x10000 + ((code - 0xD800) * 0x400) + (next - 0xDC00);
        i += 1;
      }
    }
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F));
    else if (code < 0x10000) bytes.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F));
    else bytes.push(0xF0 | (code >> 18), 0x80 | ((code >> 12) & 0x3F), 0x80 | (code & 0x3F));
  }
  return new Uint8Array(bytes);
}

function streamResponse(text, opts) {
  const o = opts || {};
  let given = o.ok === false ? undefined : text;
  return {
    ok: !o || o.ok !== false,
    status: o.status === undefined ? 200 : o.status,
    headers: { get: () => null },
    body: {
      getReader() {
        return {
          releaseLock() {},
          async read() {
            if (given === undefined || given === null) return { done: true };
            const chunk = given;
            given = null;
            return { value: utf8Bytes(chunk), done: false };
          }
        };
      }
    }
  };
}

function makeElement(registry) {
  const el = {
    children: [],
    handlers: {},
    value: '',
    disabled: false,
    textContent: '',
    parentNode: null,
    get firstChild() { return this.children.length ? this.children[0] : null; },
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute(name, v) { this['attr:' + name] = v; },
    getAttribute(name) { return this['attr:' + name]; },
    removeAttribute(name) { delete this['attr:' + name]; },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    insertBefore(child, ref) {
      child.parentNode = this;
      const i = ref ? this.children.indexOf(ref) : -1;
      if (i === -1) this.children.push(child);
      else this.children.splice(i, 0, child);
      return child;
    },
    addEventListener(name, fn) { (this.handlers[name] = this.handlers[name] || []).push(fn); },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i !== -1) this.children.splice(i, 1);
    }
  };
  if (registry) {
    Object.defineProperty(el, 'id', {
      configurable: true,
      get() { return el.__id; },
      set(v) { el.__id = v; if (v) registry.set(v, el); }
    });
  }
  return el;
}

function makeDoc(seedIds) {
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    body: makeElement(),
    getElementById: (id) => byId.get(id) || null,
    createElement: () => makeElement(byId),
    addEventListener() {}
  };
  for (const id of seedIds || []) {
    const host = makeElement(byId);
    host.children = [];
    host.parentNode = makeElement();
    host.id = id;
  }
  doc.__byId = byId;
  return doc;
}

test('the chess card is wired into index.html and the test inventory', () => {
  assert.match(markup, /<script src="chess-logic\.js" defer><\/script>/);
  assert.match(markup, /<script src="chess-ui\.js" defer><\/script>/);
  assert.match(requiredList, /tests\/chess-logic\.test\.js/);
  assert.match(requiredList, /tests\/chess-ui\.test\.js/);
});

test('the chess card never reads or writes device storage', () => {
  assert.doesNotMatch(uiSource, /localStorage/);
  assert.doesNotMatch(uiSource, /sessionStorage/);
  assert.match(uiSource, /CARD_ID = 'chess-card'/);
});

test('booting the module without a real page never throws or touches storage', () => {
  const runner = new Function('module', 'require', 'window', 'document', uiSource);
  assert.doesNotThrow(() => runner({ exports: {} }, () => null, undefined, undefined));
});

test('ensureCard is idempotent and lands after the postal card anchor', () => {
  const doc = makeDoc(['postal-card']);
  const first = chessUi.ensureCard(doc);
  const second = chessUi.ensureCard(doc);
  assert.ok(second === first);
  const anchor = doc.__byId.get('postal-card');
  assert.ok(anchor.parentNode.children.indexOf(first) !== -1);
  assert.ok(doc.getElementById('chess-result'));
});

test('a successful load renders the puzzle with a safe Lichess link and no solution', async () => {
  const doc = makeDoc(['postal-card']);
  const ui = chessUi.attachChessUi({
    document: doc,
    chessApi: require('../chess-logic.js'),
    fetch: async () => streamResponse(JSON.stringify(validPayload())),
    now: () => '2026-12-09T06:00:00Z'
  });
  await ui.onLoad();
  const result = doc.getElementById('chess-result');
  const items = result.children.filter((c) => c.className === 'feed-item');
  assert.equal(items.length, 1);
  const texts = items[0].children.map((c) => c.textContent).join(' | ');
  assert.match(texts, /rating 2044/);
  assert.match(texts, /Blitz/);
  assert.ok(texts.indexOf(VALID_FEN) !== -1, 'the board position must be rendered verbatim');
  assert.match(texts, /endgame, mateIn3/);
  const link = items[0].children[4].children[0];
  assert.equal(link.getAttribute('href'), 'https://lichess.org/training/DNaRN');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(link.getAttribute('target'), '_blank');
  const allText = items[0].children.map((c) => c.textContent).join(' ');
  assert.equal(allText.indexOf('g2g1') !== -1, false, 'solution moves must never be rendered');
  const statusText = doc.getElementById('chess-status').textContent;
  assert.match(statusText, /not saved on this device/);
});

test('without fetch the card says so instead of guessing', () => {
  const doc = makeDoc(['postal-card']);
  chessUi.attachChessUi({ document: doc, chessApi: require('../chess-logic.js') });
  assert.match(doc.getElementById('chess-status').textContent, /fetch is unavailable/);
});

test('without the logic API the card degrades honestly', () => {
  const doc = makeDoc(['postal-card']);
  chessUi.attachChessUi({ document: doc, chessApi: null });
  assert.match(doc.getElementById('chess-status').textContent, /Chess puzzle loading is unavailable\./);
});

test('a failed load surfaces the friendly classifier copy and clears old output', async () => {
  const doc = makeDoc(['postal-card']);
  const chessApi = require('../chess-logic.js');
  const ui = chessUi.attachChessUi({
    document: doc,
    chessApi: chessApi,
    fetch: async () => streamResponse('', { ok: false, status: 500 })
  });
  await ui.onLoad();
  assert.match(doc.getElementById('chess-status').textContent, /server problem/);
  assert.equal(doc.getElementById('chess-result').children.length, 0);
});

test('a malformed payload is rejected, never rendered', async () => {
  const doc = makeDoc(['postal-card']);
  const badPayload = validPayload();
  badPayload.puzzle.rating = 99999;
  const ui = chessUi.attachChessUi({
    document: doc,
    chessApi: require('../chess-logic.js'),
    fetch: async () => streamResponse(JSON.stringify(badPayload))
  });
  await ui.onLoad();
  assert.match(doc.getElementById('chess-status').textContent, /malformed/);
  assert.equal(doc.getElementById('chess-result').children.length, 0);
});

test('a concurrent load is refused while a load is already running', async () => {
  const doc = makeDoc(['postal-card']);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const ui = chessUi.attachChessUi({
    document: doc,
    chessApi: require('../chess-logic.js'),
    fetch: async () => { calls += 1; await gate; return streamResponse(JSON.stringify(validPayload())); }
  });
  const first = ui.onLoad();
  const second = ui.onLoad();
  release();
  await Promise.all([first, second]);
  assert.equal(calls, 1, 'busy guard must collapse the concurrent request');
});

test('Clear empties the result and explains itself', () => {
  const doc = makeDoc(['postal-card']);
  const ui = chessUi.attachChessUi({ document: doc, chessApi: require('../chess-logic.js') });
  doc.getElementById('chess-result').appendChild(makeElement());
  ui.onClear();
  assert.equal(doc.getElementById('chess-result').children.length, 0);
  assert.match(doc.getElementById('chess-status').textContent, /Cleared/);
});

test('the load button exposes the busy state honestly', async () => {
  const doc = makeDoc(['postal-card']);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  const ui = chessUi.attachChessUi({
    document: doc,
    chessApi: require('../chess-logic.js'),
    fetch: async () => { await gate; return streamResponse(JSON.stringify(validPayload())); }
  });
  const pending = ui.onLoad();
  const button = doc.getElementById('chess-load');
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute('aria-busy'), 'true');
  release();
  await pending;
  assert.equal(button.disabled, false);
  assert.ok(button.getAttribute('aria-busy') !== 'true', 'aria-busy must be removed after the load settles');
});
