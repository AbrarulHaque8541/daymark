(function (root) {
  'use strict';

  // World universities glance UI wiring for the web prototype, powered by
  // the keyless public universities API from Hipo
  // (universities.hipolabs.com). A deliberately stateless card: nothing is
  // saved on this device, so there is no storage key, no boot-time storage
  // reads, and Clear only empties the view. The card markup is injected
  // here instead of being hand-placed in index.html. Mirrors the
  // dnd-ui.js lifecycle: attachUniUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency. There is NO user
  // text input at all: the request URL is a pinned constant prefix plus a
  // locally drawn country from a pinned whitelist.

  const CARD_ID = 'uni-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Universities card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'uni-heading');
    aside.setAttribute('aria-describedby', 'uni-description');

    const heading = doc.createElement('h2');
    heading.id = 'uni-heading';
    heading.textContent = 'World universities';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'uni-description';
    description.textContent = 'Draw a country from a pinned whitelist and read a slice of its universities from the free public Hipo universities API (no account, no API key). The pick runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'uni-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Draw universities for a country');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'uni-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Draw a country and list its universities');
    refreshButton.textContent = 'Draw a country';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'uni-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current list from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'uni-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Draw a country to pull from the public universities API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'uni-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('dnd-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachUniUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.uniApi || (typeof root.DaymarkUni !== 'undefined' ? root.DaymarkUni : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const rng = typeof env.rng === 'function' ? env.rng : () => Math.random();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('uni-refresh');
    const clearEl = element('uni-clear');
    const formEl = element('uni-form');
    const statusEl = element('uni-status');
    const resultEl = element('uni-result');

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
      if (!api || typeof api.fetchesUniversities !== 'function') {
        status('The universities card is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not reach the universities API: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesUniversities(fetchImpl, rng);
        render(result);
        status('Drawn \u00b7 ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC \u00b7 nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not reach the universities API: ' + message, false);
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

    function render(draw) {
      if (!resultEl || !draw) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine('Universities in ' + draw.country, 'feed-list-title');
      addLine(draw.total + ' verified entries received \u00b7 showing ' + draw.shown.length + '.', 'feed-list-item');
      for (let i = 0; i < draw.shown.length; i += 1) {
        const entry = draw.shown[i];
        addLine(entry.name, 'feed-list-item');
        addLine(entry.domains.join(' \u00b7 '), 'feed-list-item feed-list-domain');
        if (!entry.stateProvince) {
          addLine('Region not reported by the API.', 'feed-list-item');
        } else {
          addLine('Region \u00b7 ' + entry.stateProvince, 'feed-list-item');
        }
      }
      if (draw.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', draw.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open the universities API project (opens in new context)');
        link.textContent = 'Browse the Hipo universities API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Draw a country to draw again.', false);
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

  const api = { attachUniUi: attachUniUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkUniUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachUniUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
