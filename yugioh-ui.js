(function (root) {
  'use strict';

  // Yu-Gi-Oh! card spotlight glance UI wiring for the web prototype,
  // powered by the keyless public Yu-Gi-Oh! Pro API (db.ygoprodeck.com).
  // A deliberately stateless card: nothing is saved on this device, so
  // there is no storage key, no boot-time storage reads, and Clear only
  // empties the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the final-space-ui.js lifecycle:
  // attachYugiohUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is a single pinned constant. The card image is
  // rendered only from the pinned same-provider image prefix, lazy and
  // no-referrer, and degrades to a text line when the API serves none.

  const CARD_ID = 'yugioh-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Yu-Gi-Oh! card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'yugioh-heading');
    aside.setAttribute('aria-describedby', 'yugioh-description');

    const heading = doc.createElement('h2');
    heading.id = 'yugioh-heading';
    heading.textContent = 'Yu-Gi-Oh! card spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'yugioh-description';
    description.textContent = 'Pull one random card profile from the free public Yu-Gi-Oh! Pro API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'yugioh-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a random Yu-Gi-Oh! card');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'yugioh-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a random Yu-Gi-Oh! card');
    refreshButton.textContent = 'Load card';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'yugioh-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current card from the spotlight');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'yugioh-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load card to pull from the public Yu-Gi-Oh! Pro API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'yugioh-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Yu-Gi-Oh! card result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('final-space-card') : null;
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

  function attachYugiohUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.yugiohApi || (typeof root.DaymarkYugioh !== 'undefined' ? root.DaymarkYugioh : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('yugioh-refresh');
    const clearEl = element('yugioh-clear');
    const formEl = element('yugioh-form');
    const statusEl = element('yugioh-status');
    const resultEl = element('yugioh-result');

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

    function statsLine(card) {
      const parts = [];
      if (typeof card.level === 'number') parts.push('Level ' + card.level);
      if (typeof card.atk === 'number') parts.push('ATK ' + card.atk);
      if (typeof card.def === 'number') parts.push('DEF ' + card.def);
      if (parts.length < 1) return 'Stats not reported by the API';
      return parts.join(' \u00b7 ');
    }

    function renderListSection(item, label, list, emptyMessage) {
      const data = listLines(list, emptyMessage);
      if (data.lines.length > 0) {
        const headingEl = doc.createElement('h4');
        headingEl.textContent = label;
        item.appendChild(headingEl);
        const listEl = doc.createElement('ul');
        listEl.className = 'yugioh-list';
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

    function renderCard(card) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      const item = doc.createElement('article');
      item.className = 'feed-item yugioh-item';

      const title = doc.createElement('h3');
      title.className = 'yugioh-title';
      title.textContent = card.name;
      item.appendChild(title);

      const metaParts = [];
      if (card.type) metaParts.push(card.type);
      if (card.race) metaParts.push(card.race);
      const meta = doc.createElement('p');
      meta.className = 'yugioh-meta';
      meta.textContent = metaParts.length > 0 ? metaParts.join(' \u00b7 ') : 'Details not reported by the API';
      item.appendChild(meta);

      if (card.imageUrl && card.imageUrl.lastIndexOf('https://images.ygoprodeck.com/img/cards/', 0) === 0) {
        const image = doc.createElement('img');
        image.className = 'yugioh-image';
        image.src = card.imageUrl;
        image.alt = 'Artwork of the card ' + card.name;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        item.appendChild(image);
      } else {
        const noImage = doc.createElement('p');
        noImage.className = 'yugioh-no-image';
        noImage.textContent = 'Artwork not reported by the API';
        item.appendChild(noImage);
      }

      const stats = doc.createElement('p');
      stats.className = 'yugioh-stats';
      stats.textContent = statsLine(card);
      item.appendChild(stats);

      const desc = doc.createElement('p');
      desc.className = 'yugioh-desc';
      desc.textContent = card.desc;
      item.appendChild(desc);

      renderListSection(item, 'Printings', card.sets, 'Printings not reported by the API');

      if (typeof card.dropped === 'number' && card.dropped > 0) {
        const dropped = doc.createElement('p');
        dropped.className = 'yugioh-dropped';
        dropped.textContent = 'Dropped ' + card.dropped + ' unreadable' + (card.dropped === 1 ? ' entry' : ' entries') + ' reported by the API.';
        item.appendChild(dropped);
      }

      const source = doc.createElement('p');
      source.className = 'yugioh-source';
      const link = doc.createElement('a');
      link.href = 'https://ygoprodeck.com';
      link.textContent = 'Source: Yu-Gi-Oh! Pro API (free public API)';
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
      link.setAttribute('aria-label', 'Open the Yu-Gi-Oh! Pro API website in a new tab');
      source.appendChild(link);
      item.appendChild(source);

      resultEl.appendChild(item);
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesCard !== 'function') {
        setStatus('The Yu-Gi-Oh! card is unavailable in this environment.', true);
        return;
      }
      setBusy(true);
      setStatus('Loading a random card from the Yu-Gi-Oh! Pro API...', false);
      try {
        const card = await api.fetchesCard(fetchImpl);
        renderCard(card);
        setStatus('Loaded ' + card.name + ' at ' + now() + '. Nothing is saved on this device.', false);
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The Yu-Gi-Oh! card could not load. Check your connection and try again.', true);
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

  const ui = { CARD_ID: CARD_ID, attachYugiohUi: attachYugiohUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkYugiohUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
