(function (root) {
  'use strict';

  // Fresh open-access research glance UI wiring for the web prototype,
  // powered by the keyless public OpenAlex API (api.openalex.org). A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the bundesliga-ui.js lifecycle:
  // attachOpenAlexUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is a single pinned constant. The card is
  // text-only: no images from any host are rendered.

  const CARD_ID = 'openalex-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('OpenAlex card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'openalex-heading');
    aside.setAttribute('aria-describedby', 'openalex-description');

    const heading = doc.createElement('h2');
    heading.id = 'openalex-heading';
    heading.textContent = 'Fresh open-access research';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'openalex-description';
    description.textContent = 'Browse the newest open-access scholarly works from the free public OpenAlex index (no account, no API key). The list runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'openalex-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load the newest open-access research');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'openalex-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load the newest open-access works');
    refreshButton.textContent = 'Load research';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'openalex-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current list from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'openalex-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load research to pull from the public OpenAlex index. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'openalex-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Open-access research results');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('bundesliga-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function displayTitle(title) {
    if (typeof title !== 'string' || title.length < 1) return '';
    if (title.length <= 120) return title;
    return title.slice(0, 117) + '...';
  }

  function authorsLabel(authors) {
    if (!Array.isArray(authors) || authors.length < 1) {
      return 'Author list not reported by the API';
    }
    return authors.join('; ');
  }

  function metaLine(work) {
    let line = work.date;
    line += ' \u00b7 ' + (work.venue ? work.venue : 'venue not reported');
    if (work.citations !== null) {
      line += ' \u00b7 cited ' + work.citations + ' time' + (work.citations === 1 ? '' : 's');
    }
    return line;
  }

  function attachOpenAlexUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.openalexApi || (typeof root.DaymarkOpenAlex !== 'undefined' ? root.DaymarkOpenAlex : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('openalex-refresh');
    const clearEl = element('openalex-clear');
    const formEl = element('openalex-form');
    const statusEl = element('openalex-status');
    const resultEl = element('openalex-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (refreshEl) {
        refreshEl.disabled = busy;
        if (refreshEl.classList && typeof refreshEl.classList.toggle === 'function') refreshEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (formEl && formEl.setAttribute) formEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      if (statusEl && statusEl.setAttribute) statusEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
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

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesFreshResearch !== 'function') {
        status('The OpenAlex card is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not reach the OpenAlex API: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesFreshResearch(fetchImpl);
        render(result);
        status('Loaded \u00b7 ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC \u00b7 nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not reach the OpenAlex API: ' + message, false);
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

    function addDoiLink(work) {
      if (!work.doiUrl) return;
      const link = doc.createElement('a');
      link.className = 'feed-list-item';
      link.setAttribute('href', work.doiUrl);
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('title', 'Open the work page at doi.org (opens in new context)');
      link.setAttribute('aria-label', 'Open DOI page for this work: ' + displayTitle(work.title));
      link.textContent = work.doiUrl;
      if (resultEl.appendChild) resultEl.appendChild(link);
    }

    function renderWork(work) {
      addLine(displayTitle(work.title), 'feed-list-item');
      addLine(authorsLabel(work.authors), 'feed-list-item');
      addLine(metaLine(work), 'feed-list-item feed-list-domain');
      addDoiLink(work);
    }

    function render(draw) {
      if (!resultEl || !draw) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine('Fresh open-access research', 'feed-list-title');
      if (draw.total < 1) {
        addLine('No open-access works were returned by the index.', 'feed-list-item');
      } else {
        let countLine = draw.total + ' verified work' + (draw.total === 1 ? '' : 's')
          + ' received \u00b7 showing ' + draw.shown.length + '.';
        if (draw.dropped > 0) countLine += ' Dropped ' + draw.dropped + ' malformed entr'
          + (draw.dropped === 1 ? 'y' : 'ies') + '.';
        if (draw.omitted > 0) countLine += ' Omitted ' + draw.omitted + ' later work'
          + (draw.omitted === 1 ? '' : 's') + '.';
        addLine(countLine, 'feed-list-item');
        for (let i = 0; i < draw.shown.length; i += 1) {
          renderWork(draw.shown[i]);
        }
      }
      if (draw.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', draw.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open the OpenAlex site (opens in new context)');
        link.setAttribute('aria-label', 'Browse the full OpenAlex open-access index');
        link.textContent = 'Browse OpenAlex (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Load research to load again.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onRefresh();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (refreshEl) refreshEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onRefresh: onRefresh,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachOpenAlexUi: attachOpenAlexUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkOpenAlexUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachOpenAlexUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
