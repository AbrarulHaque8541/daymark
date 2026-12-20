(function (root) {
  'use strict';

  // Westeros codex glance UI wiring for the web prototype, powered by the
  // keyless public An API of Ice and Fire (anapioficeandfire.com). A
  // deliberately stateless card: nothing is saved on this device, so
  // there is no storage key, no boot-time storage reads, and Clear only
  // empties the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the magic-ui.js lifecycle:
  // attachWesterosUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is built from a pinned host plus a locally
  // drawn, range-checked integer id inside westeros-logic.js.

  const CARD_ID = 'westeros-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Westeros card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'westeros-heading');
    aside.setAttribute('aria-describedby', 'westeros-description');

    const heading = doc.createElement('h2');
    heading.id = 'westeros-heading';
    heading.textContent = 'Westeros codex';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'westeros-description';
    description.textContent = 'Meet a random character from A Song of Ice and Fire, from the free public An API of Ice and Fire (no account, no API key). The draw runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'westeros-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Draw a random Westeros character');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'westeros-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Draw a random A Song of Ice and Fire character from An API of Ice and Fire');
    refreshButton.textContent = 'Draw a character';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'westeros-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current character from the view');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'westeros-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Draw a character to meet a random Westeros character. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'westeros-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('magic-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachWesterosUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.westerosApi || (typeof root.DaymarkWesteros !== 'undefined' ? root.DaymarkWesteros : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('westeros-refresh');
    const clearEl = element('westeros-clear');
    const formEl = element('westeros-form');
    const statusEl = element('westeros-status');
    const resultEl = element('westeros-result');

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
      if (!api || typeof api.fetchesCharacter !== 'function') {
        status('The Westeros codex is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not draw a character: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesCharacter(fetchImpl);
        render(result);
        status('Drawn · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not draw a character: ' + message, false);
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

    function render(character) {
      if (!resultEl || !character) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine(character.name, 'feed-list-title');

      const identityParts = [];
      if (character.gender !== null) identityParts.push(character.gender);
      if (character.culture !== null) identityParts.push(character.culture);
      if (identityParts.length > 0) {
        addLine(identityParts.join(' · '), 'feed-list-item');
      } else {
        addLine('Gender and culture not reported by the API.', 'feed-list-item');
      }

      if (character.died !== null) {
        addLine('Died: ' + character.died, 'feed-list-item');
      } else if (character.born !== null) {
        addLine('Born: ' + character.born, 'feed-list-item');
      } else {
        addLine('Birth and death dates not reported by the API.', 'feed-list-item');
      }

      if (character.titles !== null) {
        addLine('Titles: ' + character.titles.slice(0, api.maxShownListItems).join(', '), 'feed-list-item');
      }
      if (character.aliases !== null) {
        addLine('Also known as: ' + character.aliases.slice(0, api.maxShownAliases).join(', '), 'feed-list-item');
      }

      const mediaParts = [];
      if (character.tvSeries !== null && character.tvSeries.length > 0) {
        mediaParts.push('TV: ' + character.tvSeries.slice(0, api.maxShownListItems).join(', '));
      }
      if (character.playedBy !== null && character.playedBy.length > 0) {
        mediaParts.push('played by ' + character.playedBy.slice(0, api.maxShownListItems).join(', '));
      }
      if (mediaParts.length > 0) addLine(mediaParts.join(' · '), 'feed-list-meta');

      if (character.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', character.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open this character record on anapioficeandfire.com (opens in new context)');
        link.textContent = 'View this character record on anapioficeandfire.com (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Draw a character to draw again.', false);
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

  const api = { attachWesterosUi: attachWesterosUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkWesterosUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachWesterosUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
