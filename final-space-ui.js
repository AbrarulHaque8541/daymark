(function (root) {
  'use strict';

  // Final Space character spotlight glance UI wiring for the web prototype,
  // powered by the keyless public Final Space API (finalspaceapi.com). A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the cocktail-ui.js lifecycle:
  // attachFinalSpaceUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is a single pinned constant. The avatar is
  // rendered only from the pinned same-host avatar prefix, lazy and
  // no-referrer, and degrades to a text line when the API serves none.

  const CARD_ID = 'final-space-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Final Space card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'final-space-heading');
    aside.setAttribute('aria-describedby', 'final-space-description');

    const heading = doc.createElement('h2');
    heading.id = 'final-space-heading';
    heading.textContent = 'Final Space spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'final-space-description';
    description.textContent = 'Pull one random character profile from the free public Final Space API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'final-space-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a random Final Space character');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'final-space-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a random Final Space character');
    refreshButton.textContent = 'Load character';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'final-space-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current profile from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'final-space-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load character to pull from the public Final Space API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'final-space-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Final Space character result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('cocktail-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function listLines(list, emptyMessage) {
    if (!Array.isArray(list) || list.length < 1) return { lines: [], emptyMessage: emptyMessage };
    return { lines: list, emptyMessage: null };
  }

  function attachFinalSpaceUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.finalSpaceApi || (typeof root.DaymarkFinalSpace !== 'undefined' ? root.DaymarkFinalSpace : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('final-space-refresh');
    const clearEl = element('final-space-clear');
    const formEl = element('final-space-form');
    const statusEl = element('final-space-status');
    const resultEl = element('final-space-result');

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

    function setStatus(message, isError) {
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', !!isError);
        const isSuccess = !isError && typeof message === 'string' && message.indexOf('Loaded ') === 0;
        statusEl.classList.toggle('is-success', isSuccess);
      }
    }

    function clearResults() {
      if (resultEl) {
        resultEl.textContent = '';
        if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
          resultEl.classList.add('is-empty');
        }
      }
      setStatus('Cleared. Nothing was saved on this device.', false);
    }

    function metaLine(character) {
      const parts = [];
      if (character.species) parts.push(character.species);
      if (character.gender) parts.push(character.gender);
      if (character.hair) parts.push(character.hair + ' hair');
      if (parts.length < 1) return 'Details not reported by the API';
      return parts.join(' \u00b7 ');
    }

    function renderListSection(item, label, list, emptyMessage) {
      const data = listLines(list, emptyMessage);
      if (data.lines.length > 0) {
        const headingEl = doc.createElement('h4');
        headingEl.textContent = label;
        item.appendChild(headingEl);
        const listEl = doc.createElement('ul');
        listEl.className = 'final-space-list';
        for (let i = 0; i < data.lines.length; i += 1) {
          const entry = doc.createElement('li');
          entry.textContent = data.lines[i];
          listEl.appendChild(entry);
        }
        item.appendChild(listEl);
      } else if (data.emptyMessage) {
        const none = doc.createElement('p');
        none.textContent = data.emptyMessage;
        item.appendChild(none);
      }
    }

    function renderCharacter(character) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      const item = doc.createElement('article');
      item.className = 'feed-item final-space-item';

      const title = doc.createElement('h3');
      title.className = 'final-space-title';
      title.textContent = character.name;
      item.appendChild(title);

      const meta = doc.createElement('p');
      meta.className = 'final-space-meta';
      meta.textContent = metaLine(character);
      item.appendChild(meta);

      if (character.status) {
        const badge = doc.createElement('p');
        badge.className = 'final-space-badge';
        badge.textContent = 'Status: ' + character.status;
        item.appendChild(badge);
      }

      if (character.avatarUrl && character.avatarUrl.lastIndexOf('https://finalspaceapi.com/api/character/avatar/', 0) === 0) {
        const image = doc.createElement('img');
        image.className = 'final-space-avatar';
        image.src = character.avatarUrl;
        image.alt = 'Portrait of ' + character.name;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        item.appendChild(image);
      } else {
        const noImage = doc.createElement('p');
        noImage.className = 'final-space-no-image';
        noImage.textContent = 'Portrait not reported by the API';
        item.appendChild(noImage);
      }

      renderListSection(item, 'Aliases', character.alias, 'Alias list not reported by the API');
      renderListSection(item, 'Abilities', character.abilities, 'Abilities not reported by the API');

      if (character.origin) {
        const origin = doc.createElement('p');
        origin.className = 'final-space-origin';
        origin.textContent = 'Origin: ' + character.origin;
        item.appendChild(origin);
      } else {
        const noOrigin = doc.createElement('p');
        noOrigin.textContent = 'Origin not reported by the API';
        item.appendChild(noOrigin);
      }

      if (typeof character.dropped === 'number' && character.dropped > 0) {
        const dropped = doc.createElement('p');
        dropped.className = 'final-space-dropped';
        dropped.textContent = 'Dropped ' + character.dropped + ' unreadable' + (character.dropped === 1 ? ' entry' : ' entries') + ' reported by the API.';
        item.appendChild(dropped);
      }

      const source = doc.createElement('p');
      source.className = 'final-space-source';
      const link = doc.createElement('a');
      link.href = 'https://finalspaceapi.com';
      link.textContent = 'Source: Final Space API (free public API)';
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
      link.setAttribute('aria-label', 'Open the Final Space API website in a new tab');
      source.appendChild(link);
      item.appendChild(source);

      resultEl.appendChild(item);
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesCharacter !== 'function') {
        setStatus('The Final Space card is unavailable in this environment.', true);
        return;
      }
      setBusy(true);
      setStatus('Loading a random character from the Final Space API...', false);
      try {
        const character = await api.fetchesCharacter(fetchImpl);
        renderCharacter(character);
        setStatus('Loaded ' + character.name + ' at ' + now() + '. Nothing is saved on this device.', false);
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The Final Space card could not load. Check your connection and try again.', true);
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

  const ui = { CARD_ID: CARD_ID, attachFinalSpaceUi: attachFinalSpaceUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkFinalSpaceUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
