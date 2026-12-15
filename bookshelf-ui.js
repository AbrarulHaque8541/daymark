(function (root) {
  'use strict';

  // Bookshelf glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html.
  // Mirrors the space-weather-ui.js lifecycle: attachBookshelfUi(env) is
  // fully injectable for unit tests, with an internal busy-guard.

  const CARD_ID = 'book-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Bookshelf card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'book-heading');
    aside.setAttribute('aria-describedby', 'book-description');

    const heading = doc.createElement('h2');
    heading.id = 'book-heading';
    heading.textContent = 'Bookshelf';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'book-description';
    description.textContent = 'Check spotlights one random book from a curated Open Library shelf using the public Open Library open API (no account, no API key). This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'book-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Spotlight a random book from an Open Library shelf');

    const label = doc.createElement('label');
    label.setAttribute('for', 'book-subject');
    label.textContent = 'Shelf';
    form.appendChild(label);

    const select = doc.createElement('select');
    select.id = 'book-subject';
    select.setAttribute('aria-label', 'Choose a bookshelf subject');
    const subjects = [
      { id: 'classics', label: 'Classics' },
      { id: 'adventure', label: 'Adventure' },
      { id: 'mystery', label: 'Mystery' },
      { id: 'poetry', label: 'Poetry' },
      { id: 'science-fiction', label: 'Science fiction' },
      { id: 'fairy-tales', label: 'Fairy tales' }
    ];
    for (let i = 0; i < subjects.length; i += 1) {
      const option = doc.createElement('option');
      option.value = subjects[i].id;
      option.textContent = subjects[i].label;
      select.appendChild(option);
    }
    form.appendChild(select);

    const checkButton = doc.createElement('button');
    checkButton.id = 'book-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Spotlight a random book');
    checkButton.setAttribute('aria-label', 'Spotlight a random book');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'book-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the bookshelf view');
    clearButton.setAttribute('aria-label', 'Clear the bookshelf view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'book-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'book-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('unit-convert-card') || doc.getElementById('space-weather-card')
      || doc.getElementById('show-card') || doc.getElementById('pokedex-card')
      || doc.getElementById('meal-card') || doc.getElementById('dadjoke-card')
      || doc.getElementById('catfact-card') || doc.getElementById('poem-card')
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

  function attachBookshelfUi(env) {
    if (!env || !env.document) throw new Error('attachBookshelfUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.bookshelfApi || win.DaymarkBookshelf || root.DaymarkBookshelf || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('book-form');
    const selectEl = element('book-subject');
    const buttonEl = element('book-check');
    const clearEl = element('book-clear');
    const statusEl = element('book-status');
    const resultEl = element('book-result');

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
      if (!api || typeof api.fetchesBooks !== 'function') {
        status('The bookshelf glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      const subjectValue = selectEl && typeof selectEl.value === 'string' ? selectEl.value : 'classics';
      setBusy(true);
      try {
        const record = await api.fetchesBooks(fetchImpl, subjectValue);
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
      if (record.author) lines.push('Author: ' + record.author);
      if (record.firstPublishYear !== null && record.firstPublishYear !== undefined) {
        lines.push('First published: ' + String(record.firstPublishYear));
      }
      if (record.link) lines.push('Open Library page: ' + record.link);
      if (record.workCount !== null && record.workCount !== undefined) {
        lines.push('Works on this shelf: ' + String(record.workCount));
      }
      lines.push('From the public Open Library open API.');
      if (record.titleTruncated) lines.push('The title was shortened to fit this card.');
      if (record.authorTruncated) lines.push('The author name was shortened to fit this card.');
      if (record.linkTruncated) lines.push('The Open Library link was shortened to fit this card.');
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
      status('Cleared. Tap Check to spotlight a random book.', false);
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

  const api = { attachBookshelfUi: attachBookshelfUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkBookshelfUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachBookshelfUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
