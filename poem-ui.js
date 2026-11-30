(function (root) {
  'use strict';

  // Poem glance UI wiring for the web prototype. A deliberately stateless
  // card: nothing is saved on this device, so there is no storage key, no
  // boot-time storage reads, and Clear only empties the view. The card
  // markup is injected here instead of being hand-placed in index.html, so
  // index.html keeps its minimal, guard-friendly surface. Mirrors the
  // trivia-ui.js lifecycle: attachPoemUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'poem-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Poem card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'poem-heading');
    aside.setAttribute('aria-describedby', 'poem-description');

    const heading = doc.createElement('h2');
    heading.id = 'poem-heading';
    heading.textContent = 'Poem of the moment';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'poem-description';
    description.textContent = 'One random poem from the public PoetryDB open API (poetrydb.org, no account, no API key) is fetched on Check, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'poem-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Fetch a random poem');

    const checkButton = doc.createElement('button');
    checkButton.id = 'poem-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Fetch a random poem');
    checkButton.setAttribute('aria-label', 'Fetch a random poem');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'poem-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the poem view');
    clearButton.setAttribute('aria-label', 'Clear the poem view');
    form.appendChild(clearButton);

    const copyButton = doc.createElement('button');
    copyButton.id = 'poem-copy';
    copyButton.className = 'button button-quiet';
    copyButton.setAttribute('type', 'button');
    copyButton.textContent = 'Copy';
    copyButton.setAttribute('title', 'Copy the poem excerpt');
    copyButton.setAttribute('aria-label', 'Copy the poem excerpt');
    copyButton.disabled = true;
    form.appendChild(copyButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'poem-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'poem-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('trivia-card') || doc.getElementById('qibla-card')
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

  function attachPoemUi(env) {
    if (!env || !env.document) throw new Error('attachPoemUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.poemApi || win.DaymarkPoem || root.DaymarkPoem || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);
    const clipboard = env.clipboard || (win && win.navigator && win.navigator.clipboard) || null;

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('poem-form');
    const buttonEl = element('poem-check');
    const clearEl = element('poem-clear');
    const copyEl = element('poem-copy');
    const statusEl = element('poem-status');
    const resultEl = element('poem-result');

    let busy = false;
    let currentCopyText = '';

    function setBusy(isBusy) {
      busy = isBusy;
      if (buttonEl) {
        buttonEl.disabled = isBusy;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') buttonEl.classList.toggle('is-busy', isBusy);
        buttonEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
      if (copyEl) copyEl.disabled = isBusy || !currentCopyText;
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
      currentCopyText = '';
      if (copyEl) copyEl.disabled = true;
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesPoem !== 'function') {
        status('The poem glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const record = await api.fetchesPoem(fetchImpl);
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
      if (record.title) lines.push('Title: ' + record.title);
      if (record.author) lines.push('By: ' + record.author);
      if (record.excerpt) {
        lines.push('Excerpt: ' + record.excerpt);
        lines.push('The full poem has ' + record.lineCount + ' lines at poetrydb.org.');
      }
      if (record.titleTruncated || record.authorTruncated || record.excerptTruncated) {
        lines.push('Some text was shortened to fit this card.');
      }
      currentCopyText = lines.join('\n');
      for (let i = 0; i < lines.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
      if (copyEl) copyEl.disabled = !currentCopyText;
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a random poem.', false);
    }

    async function onCopy() {
      if (busy || !currentCopyText) return;
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        status('Copy is unavailable in this browser.', false);
        return;
      }
      try {
        await clipboard.writeText(currentCopyText);
        status('Copied the poem excerpt. Nothing saved on this device.', true);
      } catch (err) {
        status('Could not copy: ' + (err && err.message ? err.message : 'unknown'), false);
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

    function onCopyClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCopy();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);
    if (copyEl) copyEl.addEventListener('click', onCopyClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      onCopy: onCopy,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachPoemUi: attachPoemUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkPoemUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachPoemUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
