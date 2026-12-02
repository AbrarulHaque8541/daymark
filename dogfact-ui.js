(function (root) {
  'use strict';

  // Dog-fact glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // meal-ui.js / catfact-ui.js lifecycle: attachDogFactUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'dogfact-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Dog fact card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'dogfact-heading');
    aside.setAttribute('aria-describedby', 'dogfact-description');

    const heading = doc.createElement('h2');
    heading.id = 'dogfact-heading';
    heading.textContent = 'Dog fact of the moment';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'dogfact-description';
    description.textContent = 'One random dog fact from the public Dog API (dogapi.dog, no account, no API key) is fetched on Check, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'dogfact-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Fetch a random dog fact');

    const checkButton = doc.createElement('button');
    checkButton.id = 'dogfact-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Fetch a random dog fact');
    checkButton.setAttribute('aria-label', 'Fetch a random dog fact');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'dogfact-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the dog fact view');
    clearButton.setAttribute('aria-label', 'Clear the dog fact view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'dogfact-status';
    statusLine.className = 'briefing-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    statusLine.textContent = 'Tap Check for a random dog fact.';
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'dogfact-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    // Inject after pokedex-card (or meal / dadjoke / catfact fallbacks).
    const anchors = ['pokedex-card', 'meal-card', 'dadjoke-card', 'catfact-card', 'poem-card', 'trivia-card'];
    let inserted = false;
    if (typeof doc.getElementById === 'function') {
      for (let i = 0; i < anchors.length; i += 1) {
        const anchor = doc.getElementById(anchors[i]);
        if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
          const next = anchor.nextSibling;
          if (next) anchor.parentNode.insertBefore(aside, next);
          else anchor.parentNode.appendChild(aside);
          inserted = true;
          break;
        }
      }
    }
    if (!inserted) {
      const body = doc.body;
      if (body && typeof body.appendChild === 'function') body.appendChild(aside);
      else throw new Error('Dog fact card host is unavailable.');
    }

    return aside;
  }

  function attachDogFactUi(env) {
    const doc = (env && env.document) || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('Dog fact card host is unavailable.');

    const dogFactApi = (env && env.dogFactApi)
      || root.DaymarkDogFact
      || (typeof require === 'function' ? require('./dogfact-logic.js') : null);
    if (!dogFactApi || typeof dogFactApi.fetchesDogFact !== 'function') {
      throw new Error('Dog fact logic is unavailable.');
    }

    ensureCard(doc);

    const formEl = typeof doc.getElementById === 'function' ? doc.getElementById('dogfact-form') : null;
    const buttonEl = typeof doc.getElementById === 'function' ? doc.getElementById('dogfact-check') : null;
    const clearEl = typeof doc.getElementById === 'function' ? doc.getElementById('dogfact-clear') : null;
    const statusEl = typeof doc.getElementById === 'function' ? doc.getElementById('dogfact-status') : null;
    const resultEl = typeof doc.getElementById === 'function' ? doc.getElementById('dogfact-result') : null;

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (buttonEl) {
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') {
          buttonEl.classList.toggle('is-busy', isBusy);
        }
        buttonEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
        if (typeof buttonEl.disabled !== 'undefined') buttonEl.disabled = isBusy;
      }
      if (clearEl) {
        if (typeof clearEl.disabled !== 'undefined') clearEl.disabled = isBusy;
      }
    }

    function status(message, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message || '';
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-success', !!isSuccess);
        statusEl.classList.toggle('is-error', !isSuccess && !!message && message.indexOf('Cleared') === -1 && message.indexOf('Tap Check') === -1);
      }
    }

    function clearResult() {
      if (!resultEl) return;
      while (resultEl.firstChild) resultEl.removeChild(resultEl.firstChild);
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-populated');
      }
    }

    async function onCheck() {
      if (busy) return;
      setBusy(true);
      clearResult();
      status('Fetching a dog fact\u2026', false);

      const fetchFn = (env && typeof env.fetch === 'function')
        ? env.fetch
        : (typeof fetch === 'function' ? fetch.bind(typeof window !== 'undefined' ? window : globalThis) : null);

      try {
        const record = await dogFactApi.fetchesDogFact(fetchFn);
        renderResult(record);
        status('Dog fact ready.', true);
      } catch (error) {
        const message = error && error.message ? String(error.message) : 'Something went wrong. Try again.';
        status(message, false);
      } finally {
        setBusy(false);
      }
    }

    function renderResult(record) {
      if (!resultEl || !record) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.add === 'function') {
        resultEl.classList.add('is-populated');
      }
      const lines = [];
      if (record.fact) lines.push(record.fact);
      lines.push('From the public Dog API (dogapi.dog).');
      if (record.truncated) {
        lines.push('The fact was shortened to fit this card.');
      }
      for (let i = 0; i < lines.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a random dog fact.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCheck();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachDogFactUi: attachDogFactUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDogFactUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachDogFactUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
