(function (root) {
  'use strict';

  // Affirmation glance UI wiring for the web prototype.
  // Stateless local card: nothing is saved on this device.
  // Markup is injected so index.html stays minimal.
  const CARD_ID = 'affirmation-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Affirmation card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'affirmation-heading');
    aside.setAttribute('aria-describedby', 'affirmation-description');

    const heading = doc.createElement('h2');
    heading.id = 'affirmation-heading';
    heading.textContent = 'Affirmation';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'affirmation-description';
    description.textContent = 'A short local affirmation for a quick mental reset. Tap Check for one. This card does not save anything on your device and needs no network.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'affirmation-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Get an affirmation');

    const checkButton = doc.createElement('button');
    checkButton.id = 'affirmation-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Get an affirmation');
    checkButton.setAttribute('aria-label', 'Get an affirmation');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'affirmation-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the affirmation view');
    clearButton.setAttribute('aria-label', 'Clear the affirmation view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'affirmation-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'affirmation-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('qibla-card') || doc.getElementById('puppy-card')
      || doc.getElementById('bored-card') || doc.getElementById('quote-card')
      || doc.getElementById('fact-card'));
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachAffirmationUi(env) {
    if (!env || !env.document) throw new Error('attachAffirmationUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.affirmationApi || win.DaymarkAffirmation || root.DaymarkAffirmation || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('affirmation-form');
    const buttonEl = element('affirmation-check');
    const clearEl = element('affirmation-clear');
    const statusEl = element('affirmation-status');
    const resultEl = element('affirmation-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (buttonEl) {
        buttonEl.disabled = isBusy;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') buttonEl.classList.toggle('is-busy', isBusy);
        buttonEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
    }

    function status(message, isSuccess) {
      if (statusEl) {
        statusEl.textContent = message;
        if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
          statusEl.classList.toggle('is-success', isSuccess === true);
        }
      }
    }

    function clearResult() {
      if (!resultEl) return;
      while (resultEl.firstChild) resultEl.removeChild(resultEl.firstChild);
      resultEl.textContent = '';
    }

    function onCheck() {
      if (busy) return;
      if (!api || typeof api.picksAffirmation !== 'function') {
        status('The affirmation glance is unavailable in this environment.');
        return;
      }
      setBusy(true);
      try {
        const record = api.picksAffirmation(Date.now());
        render(record);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        status('Could not get an affirmation: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function render(record) {
      if (!resultEl || !record) return;
      clearResult();
      if (typeof record.text === 'string' && record.text) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = record.text + (record.truncated ? '\u2026' : '');
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for an affirmation.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCheck();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachAffirmationUi: attachAffirmationUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkAffirmationUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachAffirmationUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
