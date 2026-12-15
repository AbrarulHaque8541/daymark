(function (root) {
  'use strict';

  // Space-weather glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html.
  // Mirrors the show-tracker-ui.js lifecycle: attachSpaceWeatherUi(env) is
  // fully injectable for unit tests, with an internal busy-guard.

  const CARD_ID = 'space-weather-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Space weather card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'space-weather-heading');
    aside.setAttribute('aria-describedby', 'space-weather-description');

    const heading = doc.createElement('h2');
    heading.id = 'space-weather-heading';
    heading.textContent = 'Space weather';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'space-weather-description';
    description.textContent = 'Check reads the latest planetary Kp index from the public NOAA Space Weather Prediction Center open API (no account, no API key) and summarizes the geomagnetic band in plain words. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'space-weather-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Check the current planetary Kp index');

    const checkButton = doc.createElement('button');
    checkButton.id = 'space-weather-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Check the planetary Kp index');
    checkButton.setAttribute('aria-label', 'Check the planetary Kp index');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'space-weather-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the space weather view');
    clearButton.setAttribute('aria-label', 'Clear the space weather view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'space-weather-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'space-weather-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('show-card') || doc.getElementById('pokedex-card')
      || doc.getElementById('meal-card') || doc.getElementById('dadjoke-card')
      || doc.getElementById('catfact-card') || doc.getElementById('poem-card')
      || doc.getElementById('trivia-card') || doc.getElementById('qibla-card')
      || doc.getElementById('hijri-card') || doc.getElementById('prayer-times-card')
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

  function attachSpaceWeatherUi(env) {
    if (!env || !env.document) throw new Error('attachSpaceWeatherUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.spaceWeatherApi || win.DaymarkSpaceWeather || root.DaymarkSpaceWeather || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('space-weather-form');
    const buttonEl = element('space-weather-check');
    const clearEl = element('space-weather-clear');
    const statusEl = element('space-weather-status');
    const resultEl = element('space-weather-result');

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
      if (!api || typeof api.fetchesPlanetaryKp !== 'function') {
        status('The space weather glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const record = await api.fetchesPlanetaryKp(fetchImpl);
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
      if (record.kpText) lines.push('Kp index: ' + record.kpText);
      if (record.band) lines.push('Band: ' + record.band);
      if (record.description) lines.push('Conditions: ' + record.description);
      if (record.timestamp) lines.push('Sampled at: ' + record.timestamp + ' UTC');
      if (record.stationCount !== null && record.stationCount !== undefined) {
        lines.push('Stations reporting: ' + record.stationCount);
      }
      if (record.aRunning !== null && record.aRunning !== undefined) {
        lines.push('Running A-index: ' + record.aRunning);
      }
      lines.push('From the public NOAA SWPC open API.');
      if (record.timestampTruncated) lines.push('The timestamp was shortened to fit this card.');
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
      status('Cleared. Tap Check for the latest planetary Kp index.', false);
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

  const api = { attachSpaceWeatherUi: attachSpaceWeatherUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkSpaceWeatherUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachSpaceWeatherUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
