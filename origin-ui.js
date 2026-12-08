(function (root) {
  'use strict';

  // Name origin glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // name-stats-ui.js lifecycle: attachOriginUi(env) is fully injectable for
  // unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'origin-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Name origin card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'origin-heading');
    aside.setAttribute('aria-describedby', 'origin-description');

    const heading = doc.createElement('h2');
    heading.id = 'origin-heading';
    heading.textContent = 'Name origin glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'origin-description';
    description.textContent = 'The most likely countries of origin for a personal name, from the public nationalize.io open API (no account, no API key), fetched on Check, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'origin-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Look up likely countries of origin for a name');

    const label = doc.createElement('label');
    label.className = 'sr-only';
    label.setAttribute('for', 'origin-name');
    label.textContent = 'Personal name to look up';
    form.appendChild(label);

    const input = doc.createElement('input');
    input.id = 'origin-name';
    input.setAttribute('type', 'text');
    input.setAttribute('maxlength', '40');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-label', 'Personal name to look up');
    input.setAttribute('placeholder', 'e.g. Maria or Kenji');
    form.appendChild(input);

    const checkButton = doc.createElement('button');
    checkButton.id = 'origin-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Look up likely countries of origin for a name');
    checkButton.setAttribute('aria-label', 'Look up likely countries of origin for a name');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'origin-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the name origin view');
    clearButton.setAttribute('aria-label', 'Clear the name origin view');
    form.appendChild(clearButton);

    const sampleButton = doc.createElement('button');
    sampleButton.id = 'origin-sample';
    sampleButton.className = 'button button-quiet';
    sampleButton.setAttribute('type', 'button');
    sampleButton.textContent = 'Try sample';
    sampleButton.setAttribute('title', 'Fill a sample name (Maria)');
    sampleButton.setAttribute('aria-label', 'Try sample name Maria');
    form.appendChild(sampleButton);

    const copyButton = doc.createElement('button');
    copyButton.id = 'origin-copy';
    copyButton.className = 'button button-quiet';
    copyButton.setAttribute('type', 'button');
    copyButton.textContent = 'Copy results';
    copyButton.setAttribute('title', 'Copy the current origin results to the clipboard');
    copyButton.setAttribute('aria-label', 'Copy origin results');
    copyButton.hidden = true;
    form.appendChild(copyButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'origin-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'origin-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('card-draw-card') || doc.getElementById('name-card')
      || doc.getElementById('art-card') || doc.getElementById('duck-card')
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

  function attachOriginUi(env) {
    if (!env || !env.document) throw new Error('attachOriginUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.originApi || win.DaymarkOrigin || root.DaymarkOrigin || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);
    const clipboard = env.clipboard || (win && win.navigator && win.navigator.clipboard) || null;

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('origin-form');
    const inputEl = element('origin-name');
    const buttonEl = element('origin-check');
    const clearEl = element('origin-clear');
    const sampleEl = element('origin-sample');
    const copyEl = element('origin-copy');
    const statusEl = element('origin-status');
    const resultEl = element('origin-result');

    let busy = false;
    let lastLines = [];

    function setBusy(isBusy) {
      busy = isBusy;
      if (buttonEl) {
        buttonEl.disabled = isBusy;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') buttonEl.classList.toggle('is-busy', isBusy);
        buttonEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
      if (copyEl) copyEl.disabled = isBusy;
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
      lastLines = [];
      if (copyEl) copyEl.hidden = true;
    }

    async function onCheck() {
      if (busy) return;
      const rawName = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      if (!api || typeof api.fetchesOrigin !== 'function') {
        status('The name origin glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      if (typeof api.normalizesName === 'function' && !api.normalizesName(rawName)) {
        status('Enter a name made of letters (up to 40 characters) to look up.', false);
        return;
      }
      setBusy(true);
      try {
        const record = await api.fetchesOrigin(fetchImpl, rawName);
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
      if (record.predicted && record.countries && record.countries.length) {
        for (let i = 0; i < record.countries.length; i += 1) {
          const entry = record.countries[i];
          lines.push((i + 1) + '. ' + entry.countryId + ', ' + entry.percent.toFixed(1) + '% likely');
        }
      } else {
        lines.push('No country prediction yet for this name in the public nationalize sample.');
      }
      if (typeof record.count === 'number') {
        lines.push('Based on ' + record.count + ' records in the public nationalize sample.');
      }
      lines.push('From the public nationalize.io open API (api.nationalize.io, no account, no API key).');
      if (record.nameTruncated) {
        lines.push('The name was shortened to fit this card.');
      }
      lastLines = lines.slice();
      for (let i = 0; i < lines.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
      if (copyEl) copyEl.hidden = lines.length === 0;
    }

    function onClear() {
      if (busy) return;
      if (inputEl) inputEl.value = '';
      clearResult();
      status('Cleared. Enter a name and tap Check for likely countries of origin.', false);
    }

    function onSample() {
      if (busy) return;
      if (inputEl) {
        inputEl.value = 'Maria';
        if (typeof inputEl.focus === 'function') inputEl.focus();
      }
      status('Sample name filled. Tap Check to look up.', false);
    }

    async function onCopy() {
      if (busy || !lastLines.length) return;
      const text = lastLines.join('\n');
      try {
        if (clipboard && typeof clipboard.writeText === 'function') {
          await clipboard.writeText(text);
          status('Results copied to clipboard.', true);
        } else {
          status('Clipboard is unavailable in this environment.', false);
        }
      } catch (error) {
        status('Could not copy results.', false);
      }
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCheck();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    function onSampleClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onSample();
    }

    function onCopyClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCopy();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);
    if (sampleEl) sampleEl.addEventListener('click', onSampleClick);
    if (copyEl) copyEl.addEventListener('click', onCopyClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      onSample: onSample,
      onCopy: onCopy,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachOriginUi: attachOriginUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkOriginUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachOriginUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
