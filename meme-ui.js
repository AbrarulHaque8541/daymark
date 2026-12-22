(function (root) {
  'use strict';

  // Meme spotlight glance UI wiring for the web prototype, powered by the
  // keyless public imgflip get_memes API (api.imgflip.com). A deliberately
  // stateless card: nothing is saved on this device, so there is no
  // storage key, no boot-time storage reads, and Clear only empties the
  // view. The card markup is injected here instead of being hand-placed
  // in index.html. Mirrors the epic-ui.js lifecycle: attachMemeUi(env) is
  // fully injectable for unit tests, with an internal busy-guard for
  // concurrency. There is NO user text input at all: the request URL is a
  // pinned constant and the pick is made locally.

  const CARD_ID = 'meme-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Meme card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'meme-heading');
    aside.setAttribute('aria-describedby', 'meme-description');

    const heading = doc.createElement('h2');
    heading.id = 'meme-heading';
    heading.textContent = 'Meme spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'meme-description';
    description.textContent = 'See one of the most popular meme templates from the free public imgflip catalogue (no account, no API key). The pick runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'meme-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Show a popular meme template');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'meme-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Show a popular meme template from the imgflip API');
    refreshButton.textContent = 'Show a meme';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'meme-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current meme from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'meme-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Show a meme to draw from the top templates. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'meme-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('epic-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachMemeUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.memeApi || (typeof root.DaymarkMeme !== 'undefined' ? root.DaymarkMeme : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const rng = typeof env.rng === 'function' ? env.rng : () => Math.random();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('meme-refresh');
    const clearEl = element('meme-clear');
    const formEl = element('meme-form');
    const statusEl = element('meme-status');
    const resultEl = element('meme-result');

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
      if (!api || typeof api.fetchesMeme !== 'function') {
        status('The meme spotlight is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not reach the meme spotlight: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesMeme(fetchImpl, rng);
        render(result);
        status('Drawn \u00b7 ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC \u00b7 nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not reach the meme spotlight: ' + message, false);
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

    function formatCount(value) {
      if (typeof value !== 'number' || !isFinite(value) || value < 1) return null;
      let out = String(Math.floor(value));
      let formatted = '';
      while (out.length > 3) {
        formatted = ',' + out.slice(out.length - 3) + formatted;
        out = out.slice(0, out.length - 3);
      }
      return out + formatted;
    }

    function render(meme) {
      if (!resultEl || !meme) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine(meme.name, 'feed-list-title');

      // Copy name button (user gesture, Clipboard API, nothing saved)
      const copyButton = doc.createElement('button');
      copyButton.id = 'meme-copy';
      copyButton.className = 'button button-quiet';
      copyButton.setAttribute('type', 'button');
      copyButton.setAttribute('title', 'Copy the meme template name to the clipboard');
      copyButton.setAttribute('aria-label', 'Copy meme name ' + meme.name);
      copyButton.textContent = 'Copy name';
      copyButton.addEventListener('click', function () {
        if (win && win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function') {
          win.navigator.clipboard.writeText(meme.name).then(function () {
            status('Name copied to clipboard. Nothing saved on this device.', true);
          }).catch(function () {
            status('Could not copy the name in this browser.', false);
          });
        } else {
          status('Clipboard is not available in this browser.', false);
        }
      });
      if (resultEl.appendChild) resultEl.appendChild(copyButton);

      addLine('Template size \u00b7 ' + meme.width + ' \u00d7 ' + meme.height + ' px', 'feed-list-item');

      const captions = formatCount(meme.captions);
      if (captions !== null) {
        addLine('Used in about ' + captions + ' captions on imgflip', 'feed-list-item');
      } else {
        addLine('Caption count not reported by the API.', 'feed-list-item');
      }

      if (meme.boxCount !== null) {
        addLine('Text boxes \u00b7 ' + meme.boxCount, 'feed-list-item');
      } else {
        addLine('Text-box count not reported by the API.', 'feed-list-item');
      }

      if (meme.imageUrl) {
        const image = doc.createElement('img');
        image.id = 'meme-image';
        image.className = 'feed-list-item';
        image.setAttribute('src', meme.imageUrl);
        image.setAttribute('alt', meme.name);
        image.setAttribute('loading', 'lazy');
        image.setAttribute('referrerpolicy', 'no-referrer');
        image.setAttribute('title', 'The meme template (loads from the pinned imgflip image host)');
        image.addEventListener('error', function () {
          if (!resultEl) return;
          if (image.parentNode === resultEl && typeof resultEl.removeChild === 'function') {
            resultEl.removeChild(image);
          }
          addLine('The meme image could not be loaded. The template link below still works.', 'feed-list-item');
        });
        if (resultEl.appendChild) resultEl.appendChild(image);
      }

      if (meme.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', meme.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open the imgflip site (opens in new context)');
        link.textContent = 'Browse meme templates on imgflip.com (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Show a meme to draw again.', false);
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

  const api = { attachMemeUi: attachMemeUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMemeUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachMemeUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
