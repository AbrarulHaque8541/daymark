(function (root) {
  'use strict';

  // Name stats glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // catfact-ui.js lifecycle: attachNameStatsUi(env) is fully injectable for
  // unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'name-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Name stats card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'name-heading');
    aside.setAttribute('aria-describedby', 'name-description');

    const heading = doc.createElement('h2');
    heading.id = 'name-heading';
    heading.textContent = 'Name age glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'name-description';
    description.textContent = 'A sample-based median age estimate for a first name from the public agify.io open API (no account, no API key), fetched on Check, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'name-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Look up a name age estimate');

    const label = doc.createElement('label');
    label.className = 'sr-only';
    label.setAttribute('for', 'name-stats-name');
    label.textContent = 'First name to look up';
    form.appendChild(label);

    const input = doc.createElement('input');
    input.id = 'name-stats-name';
    input.setAttribute('type', 'text');
    input.setAttribute('maxlength', '60');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-label', 'First name to look up');
    form.appendChild(input);

    const checkButton = doc.createElement('button');
    checkButton.id = 'name-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Look up a name age estimate');
    checkButton.setAttribute('aria-label', 'Look up a name age estimate');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'name-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the name stats view');
    clearButton.setAttribute('aria-label', 'Clear the name stats view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'name-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'name-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('art-card') || doc.getElementById('duck-card')
      || doc.getElementById('bookshelf-card') || doc.getElementById('poem-card')
      || doc.getElementById('trivia-card') || doc.getElementById('qibla-card')
      || doc.getElementById('hijri-card') || doc.getElementById('prayer-times-card')
      || doc.getElementById('space-news-card') || doc.getElementById('iss-card')
      || doc.getElementById('earthquake-card') || doc.getElementById('country-card')
      || doc.getElementById('weather-card'));
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachNameStatsUi(env) {
    if (!env || !env.document) throw new Error('attachNameStatsUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.nameStatsApi || win.DaymarkNameStats || root.DaymarkNameStats || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('name-form');
    const inputEl = element('name-stats-name');
    const buttonEl = element('name-check');
    const clearEl = element('name-clear');
    const statusEl = element('name-status');
    const resultEl = element('name-result');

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

    async function onCheck() {
      if (busy) return;
      const rawName = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      if (!api || typeof api.fetchesNameStats !== 'function') {
        status('The name stats glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      if (typeof api.normalizesName === 'function' && !api.normalizesName(rawName)) {
        status('Enter a name made of letters (up to 60 characters) to look up.', false);
        return;
      }
      setBusy(true);
      try {
        const record = await api.fetchesNameStats(fetchImpl, rawName);
        render(record);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not check: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function render(record) {
      if (!resultEl || !record) return;
      clearResult();
      const lines = [];
      if (record.name) lines.push('Name: ' + record.name);
      if (record.ageKnown) {
        lines.push('Estimated median age: ' + record.age + ' years');
      } else {
        lines.push('No age estimate yet for this name in the public agify sample.');
      }
      if (typeof record.count === 'number') {
        lines.push('Based on ' + record.count + ' records in the public agify sample.');
      }
      lines.push('From the public agify.io open API (api.agify.io, no account, no API key).');
      if (record.nameTruncated) {
        lines.push('The name was shortened to fit this card.');
      }
      for (let i = 0; i < lines.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Enter a name and tap Check for an age estimate.', false);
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

  const api = { attachNameStatsUi: attachNameStatsUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNameStatsUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachNameStatsUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
