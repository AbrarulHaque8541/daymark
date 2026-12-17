(function (root) {
  'use strict';

  // Cat picture glance UI wiring for the web prototype, powered by the
  // keyless TheCatAPI service. A deliberately stateless card: nothing is
  // saved on this device, so there is no storage key, no boot-time storage
  // reads, and Clear only empties the view. The card markup is injected
  // here instead of being hand-placed in index.html, so index.html keeps
  // its minimal, guard-friendly surface. Mirrors the cma-ui.js lifecycle:
  // attachCatPicUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is no text input at all:
  // the request URL is a pinned constant in catpic-logic.js.

  const CARD_ID = 'catpic-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Cat picture card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'catpic-heading');
    aside.setAttribute('aria-describedby', 'catpic-description');

    const heading = doc.createElement('h2');
    heading.id = 'catpic-heading';
    heading.textContent = 'Cat break';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'catpic-description';
    description.textContent = 'One random cat photo for a quick de-stress break, from TheCatAPI (no account, no API key). The photo is fetched on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'catpic-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Show a random cat photo');

    const showButton = doc.createElement('button');
    showButton.id = 'catpic-show';
    showButton.className = 'button button-primary';
    showButton.setAttribute('type', 'submit');
    showButton.textContent = 'Show me a cat';
    form.appendChild(showButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'catpic-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'catpic-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Tap Show me a cat. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'catpic-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('cma-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachCatPicUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onShow() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.catpicApi || (typeof root.DaymarkCatPic !== 'undefined' ? root.DaymarkCatPic : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const showEl = element('catpic-show');
    const clearEl = element('catpic-clear');
    const formEl = element('catpic-form');
    const statusEl = element('catpic-status');
    const resultEl = element('catpic-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (showEl) {
        showEl.disabled = busy;
        if (showEl.classList && typeof showEl.classList.toggle === 'function') showEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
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
      if (!api || typeof api.fetchesCatPicture !== 'function') {
        status('The cat picture glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the cat photo: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesCatPicture(fetchImpl);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the cat photo: ' + message, false);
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

    function render(result) {
      if (!resultEl || !result) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      const img = doc.createElement('img');
      img.className = 'feed-list-item';
      img.setAttribute('src', result.imageUrl);
      img.setAttribute('alt', 'A random cat photo from TheCatAPI');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('referrerpolicy', 'no-referrer');
      if (result.hasDimensions) {
        img.setAttribute('width', String(result.width));
        img.setAttribute('height', String(result.height));
      }
      if (resultEl.appendChild) resultEl.appendChild(img);
      if (result.hasDimensions) {
        addLine('Photo ' + result.id + ' · ' + String(result.width) + 'x' + String(result.height) + ' px');
      } else {
        addLine('Photo ' + result.id + ' · dimensions not reported by the API');
      }
      if (api.sourcePageUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.sourcePageUrl);
        link.textContent = 'Cat photo from TheCatAPI (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Show me a cat for another photo.', false);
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

  const api = { attachCatPicUi: attachCatPicUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCatPicUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachCatPicUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
