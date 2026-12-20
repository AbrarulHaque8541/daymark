(function (root) {
  'use strict';

  // Magic: The Gathering card spotlight glance UI wiring for the web
  // prototype, powered by the keyless public Scryfall API
  // (api.scryfall.com). A deliberately stateless card: nothing is saved on
  // this device, so there is no storage key, no boot-time storage reads,
  // and Clear only empties the view. The card markup is injected here
  // instead of being hand-placed in index.html. Mirrors the nhl-ui.js
  // lifecycle: attachMagicUi(env) is fully injectable for unit tests, with
  // an internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is a pinned constant inside magic-logic.js.

  const CARD_ID = 'magic-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Magic card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'magic-heading');
    aside.setAttribute('aria-describedby', 'magic-description');

    const heading = doc.createElement('h2');
    heading.id = 'magic-heading';
    heading.textContent = 'Magic card spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'magic-description';
    description.textContent = 'Draw a random Magic: The Gathering card, from the free public Scryfall API (no account, no API key). The draw runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'magic-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Draw a random Magic card');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'magic-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Draw a random Magic: The Gathering card from Scryfall');
    refreshButton.textContent = 'Draw a card';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'magic-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current card from the view');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'magic-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Draw a card to see a random Magic card. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'magic-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('nhl-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachMagicUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.magicApi || (typeof root.DaymarkMagic !== 'undefined' ? root.DaymarkMagic : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('magic-refresh');
    const clearEl = element('magic-clear');
    const formEl = element('magic-form');
    const statusEl = element('magic-status');
    const resultEl = element('magic-result');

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
      if (!api || typeof api.fetchesCard !== 'function') {
        status('The Magic card spotlight is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not draw a card: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesCard(fetchImpl);
        render(result);
        status('Drawn · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not draw a card: ' + message, false);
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

    function addImage(uri, alt) {
      if (typeof doc.createElement !== 'function') return;
      const image = doc.createElement('img');
      image.setAttribute('src', uri);
      image.setAttribute('alt', alt);
      image.setAttribute('title', alt);
      image.setAttribute('loading', 'lazy');
      image.setAttribute('referrerpolicy', 'no-referrer');
      if (resultEl.appendChild) resultEl.appendChild(image);
    }

    function addCopyNameButton(name) {
      if (!name || typeof doc.createElement !== 'function') return;
      const btn = doc.createElement('button');
      btn.id = 'magic-copy-name';
      btn.className = 'button button-quiet';
      btn.setAttribute('type', 'button');
      btn.setAttribute('title', 'Copy the card name to the clipboard');
      btn.textContent = 'Copy name';
      btn.addEventListener('click', function (event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (busy) return;
        const nav = win && win.navigator;
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
          nav.clipboard.writeText(name).then(function () {
            status('Copied name: ' + name, true);
          }).catch(function () {
            status('Could not copy the name in this browser.');
          });
        } else {
          status('Clipboard is unavailable in this browser.');
        }
      });
      if (resultEl.appendChild) resultEl.appendChild(btn);
    }

    function render(card) {
      if (!resultEl || !card) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine(card.name, 'feed-list-title');
      addCopyNameButton(card.name);
      if (card.manaCost !== null || card.typeLine !== null) {
        addLine((card.manaCost === null ? '' : card.manaCost + ' · ')
          + (card.typeLine === null ? 'type not reported' : card.typeLine), 'feed-list-item');
      }
      if (card.imageUri !== null) {
        addImage(card.imageUri, card.name + ' card image');
      } else {
        addLine('No card image was reported for this printing.', 'feed-list-meta');
      }
      if (card.oracleDisplay !== null) {
        addLine(card.oracleDisplay + (card.oracleTruncated ? '' : ''), 'feed-list-item');
        if (card.oracleTruncated) {
          addLine('Rules text truncated; open the card page for the full text.', 'feed-list-meta');
        }
      } else {
        addLine('No rules text reported for this card.', 'feed-list-meta');
      }
      const metaParts = [];
      if (card.setName !== null) metaParts.push(card.setName);
      if (card.releasedAt !== null) metaParts.push('released ' + card.releasedAt);
      if (card.artist !== null) metaParts.push('art by ' + card.artist);
      if (metaParts.length > 0) addLine(metaParts.join(' · '), 'feed-list-meta');
      if (card.pageUri) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', card.pageUri);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open this card on scryfall.com (opens in new context)');
        link.textContent = 'View this card on scryfall.com (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Draw a card to draw again.', false);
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

  const api = { attachMagicUi: attachMagicUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMagicUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachMagicUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
