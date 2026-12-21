(function (root) {
  'use strict';

  // NASA EPIC Earth-spotlight glance UI wiring for the web prototype,
  // powered by the keyless public NASA EPIC API (epic.gsfc.nasa.gov). A
  // deliberately stateless card: nothing is saved on this device, so
  // there is no storage key, no boot-time storage reads, and Clear only
  // empties the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the fruit-ui.js lifecycle:
  // attachEpicUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the metadata URL is a pinned constant and the image URL is
  // rebuilt locally from the validated identifier inside epic-logic.js.

  const CARD_ID = 'epic-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Epic card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'epic-heading');
    aside.setAttribute('aria-describedby', 'epic-description');

    const heading = doc.createElement('h2');
    heading.id = 'epic-heading';
    heading.textContent = 'Earth spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'epic-description';
    description.textContent = 'See the full sunlit face of Earth from the free public NASA EPIC camera on the DSCOVR spacecraft (no account, no API key). The view runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'epic-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Show the latest NASA EPIC Earth view');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'epic-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Show the latest Earth view from the NASA EPIC API');
    refreshButton.textContent = 'Show Earth';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'epic-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current Earth view from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'epic-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Show Earth to see the home planet. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'epic-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('fruit-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachEpicUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.epicApi || (typeof root.DaymarkEpic !== 'undefined' ? root.DaymarkEpic : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('epic-refresh');
    const clearEl = element('epic-clear');
    const formEl = element('epic-form');
    const statusEl = element('epic-status');
    const resultEl = element('epic-result');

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
      if (!api || typeof api.fetchesEpic !== 'function') {
        status('The Earth spotlight is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not reach the Earth spotlight: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesEpic(fetchImpl);
        render(result);
        status('Drawn · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not reach the Earth spotlight: ' + message, false);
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

    function formatCoord(value, positiveMark, negativeMark) {
      if (typeof value !== 'number' || !isFinite(value)) return null;
      const rounded = Math.round(value * 10) / 10;
      return String(Math.abs(rounded)) + '\u00b0' + (rounded >= 0 ? positiveMark : negativeMark);
    }

    function render(epic) {
      if (!resultEl || !epic) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine('Earth \u00b7 ' + epic.dateDisplay, 'feed-list-title');

      if (epic.caption !== null) {
        addLine(epic.caption, 'feed-list-item');
      } else {
        addLine('Caption not reported by the API.', 'feed-list-item');
      }

      const lat = formatCoord(epic.centroidLat, 'N', 'S');
      const lon = formatCoord(epic.centroidLon, 'E', 'W');
      if (lat !== null && lon !== null) {
        addLine('Camera centred over ' + lat + ', ' + lon, 'feed-list-item');
      } else {
        addLine('Camera position not reported by the API.', 'feed-list-item');
      }

      if (epic.imageUrl) {
        const image = doc.createElement('img');
        image.id = 'epic-image';
        image.className = 'feed-list-item';
        image.setAttribute('src', epic.imageUrl);
        image.setAttribute('alt', epic.caption !== null
          ? epic.caption
          : 'The full sunlit face of Earth seen by the NASA EPIC camera');
        image.setAttribute('loading', 'lazy');
        image.setAttribute('referrerpolicy', 'no-referrer');
        image.setAttribute('title', 'The latest natural-colour Earth view from NASA EPIC (loads from the pinned NASA EPIC archive)');
        image.addEventListener('error', function () {
          if (!resultEl) return;
          if (image.parentNode === resultEl && typeof resultEl.removeChild === 'function') {
            resultEl.removeChild(image);
          }
          addLine('The Earth image could not be loaded. The archive link below still works.', 'feed-list-item');
        });
        if (resultEl.appendChild) resultEl.appendChild(image);
      }

      if (epic.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', epic.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open the NASA EPIC site (opens in new context)');
        link.textContent = 'View NASA EPIC imagery on epic.gsfc.nasa.gov (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Show Earth to draw again.', false);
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

  const api = { attachEpicUi: attachEpicUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkEpicUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachEpicUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
