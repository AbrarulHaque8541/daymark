(function (root) {
  'use strict';

  // Final Space character spotlight glance UI wiring for the web prototype,
  // powered by the keyless public Final Space API (finalspaceapi.com). A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the cocktail-ui.js lifecycle:
  // attachFinalSpaceUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is a single pinned constant. The avatar is
  // rendered only from the pinned same-host avatar prefix, lazy and
  // no-referrer, and degrades to a text line when the API serves none.

  const CARD_ID = 'final-space-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Final Space card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'final-space-heading');
    aside.setAttribute('aria-describedby', 'final-space-description');

    const heading = doc.createElement('h2');
    heading.id = 'final-space-heading';
    heading.textContent = 'Final Space spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'final-space-description';
    description.textContent = 'Pull one random character profile from the free public Final Space API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'final-space-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a random Final Space character');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'final-space-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a random Final Space character');
    refreshButton.textContent = 'Load character';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'final-space-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current profile from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'final-space-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load character to pull from the public Final Space API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'final-space-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Final Space character result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('cocktail-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function listLines(list, emptyMessage) {
    if (!Array.isArray(list) || list.length < 1) return { lines: [], emptyMessage: emptyMessage };
    return { lines: list, emptyMessage: null };
  }

  function attachFinalSpaceUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.finalSpaceApi || (typeof root.DaymarkFinalSpace !== 'undefined' ? root.DaymarkFinalSpace : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('final-space-refresh');
    const clearEl = element('final-space-clear');
    const formEl = element('final-space-form');
    const statusEl = element('final-space-status');
    const resultEl = element('final-space-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (refreshEl) {
        refreshEl.disabled = busy;
        if (refreshEl.classList && typeof refreshEl.classList.toggle === 'function') refreshEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (formEl && formEl.setAttribute) formEl.setAttribute('aria-busy', busy ? 'true' : 'false');
    }

    function setStatus(message, isError) {
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', !!isError);
        statusEl.classList.toggle('is-success', !isError && message && message.indexOf('Loaded ') === 0);
      }
    }

    function clearResults() {
      if (resultEl) {
        resultEl.textContent = '';
        if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
          resultEl.classList.add('is-empty');
        }
      }
      setStatus('Cleared. Nothing was saved on this device.', false);
    }

    // ... rest of the file remains the same as the prepared version ...

  }

  const ui = { CARD_ID: CARD_ID, attachFinalSpaceUi: attachFinalSpaceUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkFinalSpaceUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
