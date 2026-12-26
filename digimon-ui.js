(function (root) {
  'use strict';

  // Digimon codex spotlight glance UI wiring for the web prototype,
  // powered by the keyless public Digimon API
  // (digimon-api.vercel.app). A deliberately stateless card: nothing
  // is saved on this device, so there is no storage key, no boot-time
  // storage reads, and Clear only empties the view. The card markup is
  // injected here instead of being hand-placed in index.html. Mirrors
  // the openlibrary-ui.js lifecycle: attachDigimonUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for
  // concurrency. There is NO user text input at all: the request URL
  // is a pinned endpoint constant. The sprite is rendered only from
  // the pinned same-provider image prefix, lazy and no-referrer, and
  // degrades to a text line when the API serves none.

  const CARD_ID = 'digimon-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Digimon card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'digimon-heading');
    aside.setAttribute('aria-describedby', 'digimon-description');

    const heading = doc.createElement('h2');
    heading.id = 'digimon-heading';
    heading.textContent = 'Digimon codex spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'digimon-description';
    description.textContent = 'Pull one Digimon profile from the free public Digimon API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'digimon-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a random Digimon');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'digimon-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a random Digimon');
    refreshButton.textContent = 'Load Digimon';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'digimon-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current Digimon from the spotlight');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'digimon-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load Digimon to pull from the public Digimon API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'digimon-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Digimon result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('openlibrary-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachDigimonUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.digimonApi || (typeof root.DaymarkDigimon !== 'undefined' ? root.DaymarkDigimon : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('digimon-refresh');
    const clearEl = element('digimon-clear');
    const formEl = element('digimon-form');
    const statusEl = element('digimon-status');
    const resultEl = element('digimon-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (refreshEl) {
        refreshEl.disabled = busy;
        if (refreshEl.classList && typeof refreshEl.classList.toggle === 'function') refreshEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (formEl && formEl.setAttribute) formEl.setAttribute('aria-busy', busy ? 'true' : 'false');
    }

    function setStatus(message, isError, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', !!isError);
        statusEl.classList.toggle('is-success', !!isSuccess && !isError);
      }
    }

    function clearResults() {
      if (resultEl) {
        resultEl.textContent = '';
        if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
          resultEl.classList.add('is-empty');
        }
      }
      setStatus('Cleared. Nothing was saved on this device.', false, false);
    }

    function renderDigimon(digimon) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      const item = doc.createElement('article');
      item.className = 'feed-item digimon-item';

      const title = doc.createElement('h3');
      title.className = 'digimon-title';
      title.textContent = digimon.name;
      item.appendChild(title);

      const meta = doc.createElement('p');
      meta.className = 'digimon-level';
      meta.textContent = typeof digimon.level === 'string'
        ? 'Level: ' + digimon.level
        : 'Level not reported by the API';
      item.appendChild(meta);

      if (digimon.imageUrl && digimon.imageUrl.lastIndexOf('https://digimon.shadowsmith.com/img/', 0) === 0) {
        const image = doc.createElement('img');
        image.className = 'digimon-image';
        image.src = digimon.imageUrl;
        image.alt = 'Portrait of the Digimon ' + digimon.name;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        item.appendChild(image);
      } else {
        const noImage = doc.createElement('p');
        noImage.className = 'digimon-no-image';
        noImage.textContent = 'Portrait not reported by the API';
        item.appendChild(noImage);
      }

      if (typeof digimon.dropped === 'number' && digimon.dropped > 0) {
        const dropped = doc.createElement('p');
        dropped.className = 'digimon-dropped';
        dropped.textContent = 'Dropped ' + digimon.dropped + ' unreadable' + (digimon.dropped === 1 ? ' entry' : ' entries') + ' reported by the API.';
        item.appendChild(dropped);
      }

      const source = doc.createElement('p');
      source.className = 'digimon-source';
      const link = doc.createElement('a');
      link.href = 'https://digimon-api.vercel.app';
      link.textContent = 'Source: Digimon API (free public API)';
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
      link.setAttribute('aria-label', 'Open the Digimon API website in a new tab');
      source.appendChild(link);
      item.appendChild(source);

      resultEl.appendChild(item);
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesDigimon !== 'function') {
        setStatus('The Digimon codex is unavailable in this environment.', true, false);
        return;
      }
      setBusy(true);
      setStatus('Loading a Digimon from the public Digimon API...', false, false);
      try {
        const digimon = await api.fetchesDigimon(fetchImpl);
        renderDigimon(digimon);
        setStatus('Loaded ' + digimon.name + ' at ' + now() + '. Nothing is saved on this device.', false, true);
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The Digimon could not load. Check your connection and try again.', true, false);
      } finally {
        setBusy(false);
      }
    }

    const submitHandler = function (event) {
      event.preventDefault();
      onRefresh();
    };

    if (formEl && typeof formEl.addEventListener === 'function') {
      formEl.addEventListener('submit', submitHandler);
    }
    if (clearEl && typeof clearEl.addEventListener === 'function') {
      clearEl.addEventListener('click', function () { clearResults(); });
    }

    return {
      onRefresh: onRefresh,
      onClear: clearResults,
      detach() {
        if (formEl && typeof formEl.removeEventListener === 'function') {
          formEl.removeEventListener('submit', submitHandler);
        }
      }
    };
  }

  const ui = { CARD_ID: CARD_ID, attachDigimonUi: attachDigimonUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkDigimonUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
