(function (root) {
  'use strict';

  // Fruit nutrition glance UI wiring for the web prototype, powered by
  // the keyless public Fruityvice API (fruityvice.com). A deliberately
  // stateless card: nothing is saved on this device, so there is no
  // storage key, no boot-time storage reads, and Clear only empties the
  // view. The card markup is injected here instead of being hand-placed
  // in index.html. Mirrors the westeros-ui.js lifecycle:
  // attachFruitUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is built from a pinned host plus a locally
  // drawn, whitelist-checked fruit name inside fruit-logic.js.

  const CARD_ID = 'fruit-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Fruit card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'fruit-heading');
    aside.setAttribute('aria-describedby', 'fruit-description');

    const heading = doc.createElement('h2');
    heading.id = 'fruit-heading';
    heading.textContent = 'Fruit spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'fruit-description';
    description.textContent = 'Meet a random fruit with its nutrition numbers, from the free public Fruityvice API (no account, no API key). The draw runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'fruit-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Draw a random fruit');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'fruit-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Draw a random fruit from the Fruityvice API');
    refreshButton.textContent = 'Draw a fruit';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'fruit-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current fruit from the view');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'fruit-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Draw a fruit to meet a random fruit. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'fruit-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('westeros-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachFruitUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.fruitApi || (typeof root.DaymarkFruit !== 'undefined' ? root.DaymarkFruit : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('fruit-refresh');
    const clearEl = element('fruit-clear');
    const formEl = element('fruit-form');
    const statusEl = element('fruit-status');
    const resultEl = element('fruit-result');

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
      if (!api || typeof api.fetchesFruit !== 'function') {
        status('The fruit spotlight is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not draw a fruit: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesFruit(fetchImpl);
        render(result);
        status('Drawn · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not draw a fruit: ' + message, false);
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

    function formatNumber(value, unit) {
      if (value === null || typeof value !== 'number') return null;
      const rounded = Math.round(value * 10) / 10;
      return String(rounded) + unit;
    }

    function render(fruit) {
      if (!resultEl || !fruit) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine(fruit.name, 'feed-list-title');

      const taxonomyParts = [];
      if (fruit.family !== null) taxonomyParts.push(fruit.family);
      if (fruit.order !== null) taxonomyParts.push(fruit.order);
      if (fruit.genus !== null) taxonomyParts.push(fruit.genus);
      if (taxonomyParts.length > 0) {
        addLine(taxonomyParts.join(' · '), 'feed-list-item');
      } else {
        addLine('Family, order and genus not reported by the API.', 'feed-list-item');
      }

      const n = fruit.nutritions;
      if (n) {
        const nutritionParts = [];
        const calories = formatNumber(n.calories, ' kcal');
        const fat = formatNumber(n.fat, ' g fat');
        const sugar = formatNumber(n.sugar, ' g sugar');
        const carbs = formatNumber(n.carbohydrates, ' g carbs');
        const protein = formatNumber(n.protein, ' g protein');
        if (calories !== null) nutritionParts.push(calories);
        if (fat !== null) nutritionParts.push(fat);
        if (sugar !== null) nutritionParts.push(sugar);
        if (carbs !== null) nutritionParts.push(carbs);
        if (protein !== null) nutritionParts.push(protein);
        if (nutritionParts.length > 0) {
          addLine('Per 100 g: ' + nutritionParts.join(' · '), 'feed-list-item');
        } else {
          addLine('Nutrition numbers not reported by the API.', 'feed-list-item');
        }
      } else {
        addLine('Nutrition numbers not reported by the API.', 'feed-list-item');
      }

      if (fruit.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', fruit.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open this fruit record on fruityvice.com (opens in new context)');
        link.textContent = 'View this fruit record on fruityvice.com (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Draw a fruit to draw again.', false);
      if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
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

  const api = { attachFruitUi: attachFruitUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkFruitUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachFruitUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
