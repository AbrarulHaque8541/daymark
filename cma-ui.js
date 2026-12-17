(function (root) {
  'use strict';

  // Cleveland Museum of Art open-access glance UI wiring for the web
  // prototype, powered by the keyless CMA Open Access API. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // gutenberg-ui.js lifecycle: attachCmaUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'cma-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Museum art card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'cma-heading');
    aside.setAttribute('aria-describedby', 'cma-description');

    const heading = doc.createElement('h2');
    heading.id = 'cma-heading';
    heading.textContent = 'Cleveland art';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'cma-description';
    description.textContent = 'Search the CC0 open-access collection of the Cleveland Museum of Art (no account, no API key). Matching artworks are fetched on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'cma-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Search Cleveland Museum of Art open-access artworks');

    const queryInput = doc.createElement('input');
    queryInput.id = 'cma-query';
    queryInput.className = 'briefing-input';
    queryInput.setAttribute('type', 'text');
    queryInput.setAttribute('maxlength', '80');
    queryInput.setAttribute('autocomplete', 'off');
    queryInput.setAttribute('placeholder', 'e.g. Monet');
    queryInput.setAttribute('aria-label', 'Search words');
    form.appendChild(queryInput);

    const showButton = doc.createElement('button');
    showButton.id = 'cma-show';
    showButton.className = 'button button-primary';
    showButton.setAttribute('type', 'submit');
    showButton.textContent = 'Find artworks';
    form.appendChild(showButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'cma-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'cma-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Type search words, then tap Find artworks. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'cma-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('gutenberg-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachCmaUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onShow() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.cmaApi || (typeof root.DaymarkCma !== 'undefined' ? root.DaymarkCma : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const queryEl = element('cma-query');
    const showEl = element('cma-show');
    const clearEl = element('cma-clear');
    const formEl = element('cma-form');
    const statusEl = element('cma-status');
    const resultEl = element('cma-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (showEl) {
        showEl.disabled = busy;
        if (showEl.classList && typeof showEl.classList.toggle === 'function') showEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (queryEl) queryEl.disabled = busy;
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

    async function onShow() {
      if (busy) return;
      if (!api || typeof api.fetchesArtworks !== 'function') {
        status('The museum art glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the artworks: fetch is unavailable in this browser.');
        return;
      }
      const queryValue = queryEl && typeof queryEl.value === 'string' ? queryEl.value : '';
      if (typeof api.normalizesQuery === 'function' && api.normalizesQuery(queryValue) === null) {
        status('Type 1-60 letters, numbers or basic punctuation to search.', false);
        clearResult();
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesArtworks(fetchImpl, queryValue);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the artworks: ' + message, false);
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

    function addArtworkLink(artwork) {
      const link = doc.createElement('a');
      link.className = 'feed-list-item';
      link.setAttribute('href', api.artworkPagePrefix + encodeURIComponent(artwork.accession));
      link.textContent = 'View ' + artwork.accession + ' on the Cleveland Museum of Art site';
      if (resultEl.appendChild) resultEl.appendChild(link);
      return link;
    }

    function render(result) {
      if (!resultEl || !result) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      const counter = typeof api.formatsCount === 'function' ? api.formatsCount : String;
      addLine('"' + result.query + '" · ' + counter(result.totalMatches) + ' matching artworks');
      if (result.noMatches) {
        addLine('No matching artworks were found. Try different search words.');
      }
      for (let i = 0; i < result.shown; i += 1) {
        const artwork = result.artworks[i];
        let line = artwork.title;
        if (artwork.creator) line += ' · ' + artwork.creator;
        if (artwork.creationDate) line += ' · ' + artwork.creationDate;
        if (artwork.type) line += ' · ' + artwork.type;
        else if (artwork.culture) line += ' · ' + artwork.culture;
        if (artwork.technique) line += ' · ' + artwork.technique;
        addLine(line);
        addArtworkLink(artwork);
      }
      if (result.count > result.shown) {
        addLine('Showing the first ' + String(result.shown) + ' of ' + String(result.count) + ' CC0 matches.');
      }
      if (result.droppedNotCc0 > 0) {
        addLine('Dropped ' + String(result.droppedNotCc0) + ' results that are not CC0-licensed.');
      }
      if (result.anyTruncated) addLine('Some text was shortened to fit this card.');
      if (api.endpoint) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.sourcePageUrl);
        link.textContent = 'Artwork data from the Cleveland Museum of Art Open Access API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Type other search words and tap Find artworks.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onShow();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (showEl) showEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onShow: onShow,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachCmaUi: attachCmaUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCmaUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachCmaUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
