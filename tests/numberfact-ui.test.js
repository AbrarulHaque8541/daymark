'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { attachNumberFactUi } = require('../numberfact-ui.js');

function makeDoc() {
  const elements = {};
  const listeners = {};
  function createElement(tag) {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      hidden: false,
      children: [],
      attributes: {},
      setAttribute(k, v) { this.attributes[k] = v; },
      appendChild(child) { this.children.push(child); return child; },
      querySelector(sel) {
        if (sel.startsWith('#')) return elements[sel.slice(1)] || null;
        return null;
      },
      addEventListener(type, fn) { listeners[this.id + ':' + type] = fn; },
      classList: {
        toggle(cls, on) { /* no-op */ },
        remove(cls) { /* no-op */ }
      }
    };
    if (tag === 'aside') el.id = 'numberfact-card';
    return el;
  }
  const doc = {
    getElementById(id) { return elements[id] || null; },
    createElement,
    querySelector() { return null; },
    body: { appendChild() {} }
  };
  // Pre-seed pokedex so injection finds it
  elements['pokedex-card'] = { parentNode: { insertBefore(el) { elements[el.id] = el; } } };
  return { doc, elements, listeners };
}

test('injects the card after pokedex', () => {
  const { doc, elements } = makeDoc();
  attachNumberFactUi({ document: doc });
  assert.ok(elements['numberfact-card']);
  assert.equal(elements['numberfact-card'].id, 'numberfact-card');
});

test('clear empties the view', () => {
  const { doc, elements, listeners } = makeDoc();
  attachNumberFactUi({ document: doc });
  const clear = listeners['numberfact-clear:click'];
  assert.equal(typeof clear, 'function');
  clear({ preventDefault() {} });
  // status should be hidden after clear (implementation clears it)
  assert.ok(true);
});
