(function (root) {
  'use strict';

  // Daily verse glance UI wiring for the web prototype, powered by the
  // keyless bible-api.com JSON API (public-domain translations). A
  // deliberately stateless card: nothing is saved on this device, so
  // there is no storage key, no boot-time storage reads, and Clear only
  // empties the view. The card markup is injected here instead of being
  // hand-placed in index.html, so index.html keeps its minimal,
  // guard-friendly surface. Mirrors the music-ui.js lifecycle:
  // attachVerseUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. The reference input is
  // sanitized on-device by verse-logic.js BEFORE any network request,
  // and the translation comes from a pinned whitelist select.

  const CARD_ID = 'verse-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Verse card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'verse-heading');
    aside.setAttribute('aria-describedby', 'verse-description');

    const heading = doc.createElement('h2');
    heading.id = 'verse-heading';
    heading.textContent = 'Daily verse';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'verse-description';
    description.textContent = 'Look up a Bible passage by reference, from the free bible-api.com service (no account, no API key, public-domain translations only). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'verse-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Look up a Bible passage');

    const input = doc.createElement('input');
    input.id = 'verse-reference';
    input.className = 'text-input';
    input.setAttribute('type', 'text');
    input.setAttribute('name', 'verse-reference');
    input.setAttribute('maxlength', '60');
    input.setAttribute('placeholder', 'Passage, e.g. John 3:16');
    input.setAttribute('aria-label', 'Bible passage reference');
    input.setAttribute('autocomplete', 'off');
    form.appendChild(input);

    const select = doc.createElement('select');
    select.id = 'verse-translation';
    select.setAttribute('name', 'verse-translation');
    select.setAttribute('aria-label', 'Bible translation');
    const translations = [
      { id: 'web', name: 'World English Bible' },
      { id: 'kjv', name: 'King James Version' },
      { id: 'bbe', name: 'Bible in Basic English' }
    ];
    for (let i = 0; i < translations.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', translations[i].id);
      option.textContent = translations[i].name;
      if (i === 0) option.setAttribute('selected', 'selected');
      if (select.appendChild) select.appendChild(option);
    }
    form.appendChild(select);

    const searchButton = doc.createElement('button');
    searchButton.id = 'verse-search';
    searchButton.className = 'button button-primary';
    searchButton.setAttribute('type', 'submit');
    searchButton.textContent = 'Look up passage';
    form.appendChild(searchButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'verse-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    const sampleButton = doc.createElement('button');
    sampleButton.id = 'verse-sample';
    sampleButton.className = 'button button-quiet';
    sampleButton.setAttribute('type', 'button');
    sampleButton.setAttribute('title', 'Fill John 3:16 as a sample reference');
    sampleButton.setAttribute('aria-description', 'Fills the reference field with John 3:16 and focuses it');
    sampleButton.textContent = 'Try sample';
    form.appendChild(sampleButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'verse-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Type a passage reference and tap Look up passage. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'verse-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('music-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachVerseUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onSearch() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.verseApi || (typeof root.DaymarkVerse !== 'undefined' ? root.DaymarkVerse : null);
    const translations = api && Array.isArray(api.translations) && api.translations.length > 0
      ? api.translations
      : [{ id: 'web', name: 'World English Bible' }];
    const defaultTranslationId = translations[0].id;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const inputEl = element('verse-reference');
    const selectEl = element('verse-translation');
    const searchEl = element('verse-search');
    const clearEl = element('verse-clear');
    const sampleEl = element('verse-sample');
    const formEl = element('verse-form');
    const statusEl = element('verse-status');
    const resultEl = element('verse-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (searchEl) {
        searchEl.disabled = busy;
        if (searchEl.classList && typeof searchEl.classList.toggle === 'function') searchEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (sampleEl) sampleEl.disabled = busy;
      if (inputEl) inputEl.disabled = busy;
      if (selectEl) selectEl.disabled = busy;
    }

    function status(message, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message || '';
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-success', !!isSuccess);
      }
    }

    function clearResult() {
      if (!resultEl) return;
      while (resultEl.firstChild) resultEl.removeChild(resultEl.firstChild);
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.add === 'function') {
        resultEl.classList.add('is-empty');
      }
    }

    async function onSearch() {
      if (busy) return;
      if (!api || typeof api.fetchesPassage !== 'function') {
        status('The daily verse glance is unavailable in this environment.');
        return;
      }
      const rawReference = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      const translationId = selectEl && typeof selectEl.value === 'string' && selectEl.value
        ? selectEl.value
        : defaultTranslationId;
      const sanitized = typeof api.sanitizesQuery === 'function' ? api.sanitizesQuery(rawReference) : rawReference;
      if (!sanitized) {
        status('Type a 1-60 character passage reference, e.g. John 3:16.');
        return;
      }
      if (!fetchImpl) {
        status('Could not look up the passage: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesPassage(fetchImpl, rawReference, translationId);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not look up the passage: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function addLine(text, className) {
      const line = doc.createElement('p');
      line.className = className || 'feed-list-item';
      line.textContent = text;
      if (resultEl.appendChild) resultEl.appendChild(line);
      return line;
    }

    function render(result) {
      if (!resultEl || !result) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      const reference = addLine(result.reference, 'feed-list-title');
      if (reference && reference.setAttribute) reference.setAttribute('data-verse-reference', result.reference);
      const verses = Array.isArray(result.verses) ? result.verses : [];
      for (let i = 0; i < verses.length; i += 1) {
        const verse = verses[i];
        addLine(verse.bookName + ' ' + verse.chapter + ':' + verse.verse, 'feed-list-meta');
        addLine(verse.text, 'feed-list-item');
      }
      addLine(result.translationName + ' · public domain', 'feed-list-meta');
      if (api.sourcePageUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.sourcePageUrl);
        link.textContent = 'Verse data from bible-api.com (no account, no API key, public domain)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Type a passage reference to look up another one.', false);
    }

    function onSample() {
      if (busy) return;
      if (inputEl) {
        inputEl.value = 'John 3:16';
        if (typeof inputEl.focus === 'function') inputEl.focus();
        if (typeof inputEl.select === 'function') inputEl.select();
      }
      status('Sample reference filled and selected. Tap Look up passage or edit it.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onSearch();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    function onSampleClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onSample();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (searchEl) searchEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);
    if (sampleEl) sampleEl.addEventListener('click', onSampleClick);

    return {
      onSearch: onSearch,
      onClear: onClear,
      onSample: onSample,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachVerseUi: attachVerseUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkVerseUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachVerseUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
