'use strict';

const test = require('node:test');
const assert = require('node:assert');

function makeDoc() {
  const elements = {};
  const listeners = {};
  function createElement(tag) {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      children: [],
      attributes: {},
      setAttribute(k, v) { this.attributes[k] = v; },
      getAttribute(k) { return this.attributes[k]; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter(c => c !== child); },
      addEventListener(type, fn) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      dispatch(type, event) {
        (listeners[type] || []).forEach(fn => fn(event || {}));
      },
      classList: {
        toggle(cls, force) { /* noop for test */ }
      },
      firstChild: null
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] || null; } });
    return el;
  }
  const doc = {
    getElementById(id) { return elements[id] || null; },
    createElement,
    body: createElement('body'),
    readyState: 'complete'
  };
  doc.body.appendChild = function(child) { this.children.push(child); if (child.id) elements[child.id] = child; };
  // seed some anchors
  const anchor = createElement('aside');
  anchor.id = 'qibla-card';
  elements['qibla-card'] = anchor;
  return { doc, elements, listeners };
}

let ui;
if (typeof require === 'function') {
  ui = require('../affirmation-ui.js');
}
if (!ui) ui = globalThis.DaymarkAffirmationUi;

test('ensureCard injects the affirmation card', () => {
  const { doc } = makeDoc();
  const card = ui.ensureCard(doc);
  assert.strictEqual(card.id, 'affirmation-card');
  assert.ok(doc.getElementById('affirmation-check'));
  assert.ok(doc.getElementById('affirmation-clear'));
});

test('attachAffirmationUi wires Check and Clear', async () => {
  const { doc } = makeDoc();
  const fakeApi = {
    picksAffirmation() { return { text: 'You are capable.', truncated: false, index: 0 }; }
  };
  const attached = ui.attachAffirmationUi({ document: doc, affirmationApi: fakeApi });
  assert.ok(typeof attached.onCheck === 'function');
  attached.onCheck();
  const result = doc.getElementById('affirmation-result');
  assert.ok(result && result.textContent.indexOf('You are capable') !== -1 || result.children.length > 0);
  attached.onClear();
  assert.strictEqual(doc.getElementById('affirmation-result').textContent, '');
});
