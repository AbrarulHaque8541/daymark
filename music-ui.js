(function (root) {
  'use strict';

  // Album spotlight glance UI wiring for the web prototype, powered by the
  // keyless iTunes Search API. A deliberately stateless card: nothing is
  // saved on this device, so there is no storage key, no boot-time storage
  // reads, and Clear only empties the view. The card markup is injected
  // here instead of being hand-placed in index.html, so index.html keeps
  // its minimal, guard-friendly surface. Mirrors the catpic-ui.js
  // lifecycle: attachMusicUi(env) is fully injectable for unit tests,
  // with an internal busy-guard for concurrency. The single text input is
  // sanitized on-device by music-logic.js BEFORE any network request.

  const CARD_ID = 'music-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Album card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'music-heading');
    aside.setAttribute('aria-describedby', 'music-description');

    const heading = doc.createElement('h2');
    heading.id = 'music-heading';
    heading.textContent = 'Album spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'music-description';
    description.textContent = 'Look up albums by artist or title, from the free iTunes Search API (no account, no API key, explicit results filtered). The search runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'music-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Search for albums');

    const input = doc.createElement('input');
    input.id = 'music-query';
    input.className = 'text-input';
    input.setAttribute('type', 'text');
    input.setAttribute('name', 'music-query');
    input.setAttribute('maxlength', '60');
    input.setAttribute('placeholder', 'Artist or album, e.g. AURORA');
    input.setAttribute('aria-label', 'Artist or album to search');
    input.setAttribute('autocomplete', 'off');
    form.appendChild(input);

    const searchButton = doc.createElement('button');
    searchButton.id = 'music-search';
    searchButton.className = 'button button-primary';
    searchButton.setAttribute('type', 'submit');
    searchButton.textContent = 'Find albums';
    form.appendChild(searchButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'music-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    const sampleButton = doc.createElement('button');
    sampleButton.id = 'music-sample';
    sampleButton.className = 'button button-quiet';
    sampleButton.setAttribute('type', 'button');
    sampleButton.textContent = 'Try sample';
    form.appendChild(sampleButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'music-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Type an artist or album and tap Find albums. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'music-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('catpic-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachMusicUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onSearch() {}, onClear() {}, onSample() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.musicApi || (typeof root.DaymarkMusic !== 'undefined' ? root.DaymarkMusic : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const inputEl = element('music-query');
    const searchEl = element('music-search');
    const clearEl = element('music-clear');
    const sampleEl = element('music-sample');
    const formEl = element('music-form');
    const statusEl = element('music-status');
    const resultEl = element('music-result');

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
      if (!api || typeof api.fetchesAlbums !== 'function') {
        status('The album search glance is unavailable in this environment.');
        return;
      }
      const rawQuery = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      const sanitized = typeof api.sanitizesQuery === 'function' ? api.sanitizesQuery(rawQuery) : rawQuery;
      if (!sanitized) {
        status('Type 1-60 letters, numbers or spaces (no control characters).');
        return;
      }
      if (!fetchImpl) {
        status('Could not search albums: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesAlbums(fetchImpl, rawQuery);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not search albums: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function addLine(text) {
      const line = doc.createElement('p');
      line.className = 'feed-list-item';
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
      const albums = Array.isArray(result.albums) ? result.albums : [];
      if (albums.length === 0) {
        addLine('No clean album matches in the public catalog. Try a different artist or title.');
        return;
      }
      const shown = albums.slice(0, api.maxShown);
      const omitted = albums.length - shown.length;
      for (let i = 0; i < shown.length; i += 1) {
        const album = shown[i];
        const item = doc.createElement('div');
        item.className = 'feed-list-item';
        const img = doc.createElement('img');
        img.className = 'feed-list-artwork';
        img.setAttribute('src', album.artwork);
        img.setAttribute('alt', 'Cover art for ' + album.nameDisplay);
        img.setAttribute('loading', 'lazy');
        img.setAttribute('referrerpolicy', 'no-referrer');
        img.setAttribute('width', '100');
        img.setAttribute('height', '100');
        if (item.appendChild) item.appendChild(img);
        const title = doc.createElement('a');
        title.className = 'feed-list-title';
        title.setAttribute('href', album.link);
        title.textContent = album.nameDisplay + ' · ' + album.artistDisplay;
        if (item.appendChild) item.appendChild(title);
        const facts = [];
        facts.push(album.year === null ? 'year not reported' : String(album.year));
        facts.push(album.trackCount === null ? 'track count not reported' : album.trackCount + ' tracks');
        if (album.genre !== null) facts.push(album.genre);
        const meta = doc.createElement('p');
        meta.className = 'feed-list-meta';
        meta.textContent = facts.join(' · ');
        if (item.appendChild) item.appendChild(meta);
        if (resultEl.appendChild) resultEl.appendChild(item);
      }
      if (omitted > 0) {
        addLine('... and ' + omitted + ' more clean matches not shown.');
      }
      if (result.dropped > 0) {
        addLine('Dropped ' + result.dropped + ' dirty or explicit result(s) on this device.');
      }
      if (api.sourcePageUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.sourcePageUrl);
        link.textContent = 'Album data from the iTunes Search API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Type an artist or album to search again.', false);
    }

    function onSample() {
      if (busy) return;
      if (inputEl) {
        inputEl.value = 'AURORA';
        if (typeof inputEl.focus === 'function') inputEl.focus();
      }
      status('Sample artist filled. Tap Find albums.', false);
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

  const api = { attachMusicUi: attachMusicUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMusicUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachMusicUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
