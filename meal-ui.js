(function (root) {
  'use strict';

  // Meal-idea glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // dad-joke-ui.js lifecycle: attachMealUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'meal-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Meal card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'meal-heading');
    aside.setAttribute('aria-describedby', 'meal-description');

    const heading = doc.createElement('h2');
    heading.id = 'meal-heading';
    heading.textContent = 'Meal idea of the moment';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'meal-description';
    description.textContent = 'One random meal idea from the public TheMealDB open API (no account, no API key) is fetched on Check, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'meal-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Fetch a random meal idea');

    const checkButton = doc.createElement('button');
    checkButton.id = 'meal-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Fetch a random meal idea');
    checkButton.setAttribute('aria-label', 'Fetch a random meal idea');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'meal-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the meal idea view');
    clearButton.setAttribute('aria-label', 'Clear the meal idea view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'meal-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'meal-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('dadjoke-card') || doc.getElementById('catfact-card')
      || doc.getElementById('poem-card') || doc.getElementById('trivia-card')
      || doc.getElementById('qibla-card') || doc.getElementById('hijri-card')
      || doc.getElementById('prayer-times-card') || doc.getElementById('space-news-card')
      || doc.getElementById('iss-card') || doc.getElementById('earthquake-card')
      || doc.getElementById('country-card') || doc.getElementById('weather-card'));
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachMealUi(env) {
    if (!env || !env.document) throw new Error('attachMealUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.mealApi || win.DaymarkMeal || root.DaymarkMeal || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('meal-form');
    const buttonEl = element('meal-check');
    const clearEl = element('meal-clear');
    const statusEl = element('meal-status');
    const resultEl = element('meal-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (buttonEl) {
        buttonEl.disabled = isBusy;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') buttonEl.classList.toggle('is-busy', isBusy);
        buttonEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
    }

    function status(message, isSuccess) {
      if (statusEl) {
        statusEl.textContent = message;
        if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
          statusEl.classList.toggle('is-success', isSuccess === true);
        }
      }
    }

    function clearResult() {
      if (!resultEl) return;
      while (resultEl.firstChild) resultEl.removeChild(resultEl.firstChild);
      resultEl.textContent = '';
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesMeal !== 'function') {
        status('The meal idea glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const record = await api.fetchesMeal(fetchImpl);
        render(record);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not check: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function render(record) {
      if (!resultEl || !record) return;
      clearResult();
      const lines = [];
      if (record.name) lines.push('Meal: ' + record.name);
      if (record.category && record.area) lines.push('Category: ' + record.category + ' · Cuisine: ' + record.area);
      else if (record.category) lines.push('Category: ' + record.category);
      else if (record.area) lines.push('Cuisine: ' + record.area);
      if (record.excerpt) lines.push('Recipe: ' + record.excerpt);
      if (record.name || record.excerpt) lines.push('From the public TheMealDB open API.');
      if (record.excerptTruncated) {
        lines.push('The recipe excerpt was shortened to fit this card.');
      }
      for (let i = 0; i < lines.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (record.imageUrl && typeof doc.createElement === 'function') {
        const image = doc.createElement('img');
        image.className = 'feed-list-item';
        image.setAttribute('src', record.imageUrl);
        image.setAttribute('alt', record.name ? ('Photo of ' + record.name) : 'Meal photo');
        image.setAttribute('loading', 'lazy');
        image.setAttribute('referrerpolicy', 'no-referrer');
        if (image.style && typeof image.style === 'object') {
          image.style.maxWidth = '100%';
          image.style.height = 'auto';
          image.style.borderRadius = '14px';
        }
        if (resultEl.appendChild) resultEl.appendChild(image);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a random meal idea.', false);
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

  const api = { attachMealUi: attachMealUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMealUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachMealUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
