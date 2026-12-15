(function (root) {
  'use strict';

  // Qibla direction glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view.
  // The card markup is injected here instead of being hand-placed in
  // index.html, so index.html keeps its minimal, guard-friendly surface.
  // Mirrors the hijri-ui.js lifecycle: attachQiblaUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'qibla-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Qibla card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'qibla-heading');
    aside.setAttribute('aria-describedby', 'qibla-description');

    const heading = doc.createElement('h2');
    heading.id = 'qibla-heading';
    heading.textContent = 'Qibla direction';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'qibla-description';
    description.textContent = 'The Qibla bearing for a reference city from the public Aladhan open API (api.aladhan.com, no account, no API key) is fetched on Check, directly over HTTPS. Pick a city, then tap Check. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'qibla-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Check the Qibla direction');

    const citySelect = doc.createElement('select');
    citySelect.id = 'qibla-city';
    citySelect.setAttribute('aria-label', 'Reference city for the Qibla direction');
    const cities = typeof doc.__qiblaCities === 'function'
      ? doc.__qiblaCities()
      : [];
    for (let i = 0; i < cities.length; i += 1) {
      const option = doc.createElement('option');
      option.value = cities[i].name;
      option.textContent = cities[i].name;
      citySelect.appendChild(option);
    }
    form.appendChild(citySelect);

    const checkButton = doc.createElement('button');
    checkButton.id = 'qibla-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Check the Qibla direction');
    checkButton.setAttribute('aria-label', 'Check the Qibla direction');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'qibla-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the Qibla view');
    clearButton.setAttribute('aria-label', 'Clear the Qibla view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'qibla-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'qibla-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('hijri-card') || doc.getElementById('prayer-times-card')
      || doc.getElementById('space-news-card') || doc.getElementById('iss-card')
      || doc.getElementById('earthquake-card') || doc.getElementById('country-card')
      || doc.getElementById('weather-card'));
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachQiblaUi(env) {
    if (!env || !env.document) throw new Error('attachQiblaUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.qiblaApi || win.DaymarkQibla || root.DaymarkQibla || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);
    if (typeof doc.__qiblaCities !== 'function') {
      doc.__qiblaCities = (api && typeof api.cities === 'function') ? api.cities : () => [];
    }
    if (card && typeof card.__qiblaCitiesFilled === 'undefined') {
      const citySelect = doc.getElementById('qibla-city');
      const cities = doc.__qiblaCities();
      if (citySelect && cities.length) {
        for (let i = 0; i < cities.length; i += 1) {
          const option = doc.createElement('option');
          option.value = cities[i].name;
          option.textContent = cities[i].name;
          citySelect.appendChild(option);
        }
        card.__qiblaCitiesFilled = true;
      }
    }

    const element = (id) => doc.getElementById(id);
    const formEl = element('qibla-form');
    const cityEl = element('qibla-city');
    const buttonEl = element('qibla-check');
    const clearEl = element('qibla-clear');
    const statusEl = element('qibla-status');
    const resultEl = element('qibla-result');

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

    function selectedCity() {
      const value = cityEl && typeof cityEl.value === 'string' ? cityEl.value : '';
      const resolved = api && typeof api.resolvesCity === 'function' ? api.resolvesCity(value) : null;
      if (!resolved) {
        status('That city is not in the list. Pick one of the offered cities.');
        return null;
      }
      return resolved;
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesQibla !== 'function') {
        status('The Qibla glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      const city = selectedCity();
      if (!city) return;
      setBusy(true);
      try {
        const record = await api.fetchesQibla(fetchImpl, city.latitude, city.longitude);
        render(record, city);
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

    function render(record, city) {
      if (!resultEl || !record) return;
      clearResult();
      const lines = [];
      if (city && city.name) lines.push('City: ' + city.name);
      if (typeof record.directionText === 'string' && record.directionText) {
        lines.push('Qibla bearing: ' + record.directionText + ' degrees'
          + (record.compass ? ' (' + record.compass + ')' : ''));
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
      status('Cleared. Pick a city and tap Check for the Qibla bearing.', false);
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

  const api = { attachQiblaUi: attachQiblaUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkQiblaUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachQiblaUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
