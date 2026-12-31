(function (root) {
  'use strict';

  // Marine wave-forecast glance UI wiring for the web prototype. A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being hand-placed
  // in index.html, so index.html keeps its minimal, guard-friendly surface.
  // Mirrors the advice-ui.js lifecycle: attachMarineUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.
  // There are no timers and no polling in this card: it acts only when the
  // user taps Refresh, so it costs zero battery while idle.

  const CARD_ID = 'marine-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Marine card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'marine-heading');
    aside.setAttribute('aria-describedby', 'marine-description');

    const heading = doc.createElement('h2');
    heading.id = 'marine-heading';
    heading.textContent = 'Marine waves';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'marine-description';
    description.textContent = 'A wave-height, direction and period forecast for a pinned coastal spot, from the free public Open-Meteo Marine API (no account, no API key), fetched on Refresh, directly over HTTPS. Nothing is saved on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'marine-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Fetch a marine wave forecast');

    const spotSelect = doc.createElement('select');
    spotSelect.id = 'marine-spot';
    spotSelect.className = 'feed-input';
    spotSelect.setAttribute('aria-label', 'Coastal spot for the wave forecast');
    const spots = (typeof root.DaymarkMarine === 'object' && root.DaymarkMarine
      && typeof root.DaymarkMarine.listsSpots === 'function')
      ? root.DaymarkMarine.listsSpots()
      : [];
    for (let i = 0; i < spots.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', spots[i].id);
      option.textContent = spots[i].name + ' (' + spots[i].country + ')';
      spotSelect.appendChild(option);
    }
    form.appendChild(spotSelect);

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'marine-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.textContent = 'Refresh';
    refreshButton.setAttribute('title', 'Fetch the marine wave forecast');
    refreshButton.setAttribute('aria-label', 'Fetch the marine wave forecast');
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'marine-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the marine view');
    clearButton.setAttribute('aria-label', 'Clear the marine view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'marine-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    statusLine.setAttribute('tabindex', '-1');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'marine-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('nasa-card') || doc.getElementById('rockets-card')
      || doc.getElementById('hogwarts-card') || doc.getElementById('advice-card')
      || doc.getElementById('hijri-card') || doc.getElementById('weather-card'));
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachMarineUi(env) {
    const settings = env || {};
    let doc = settings.document;
    if (!doc && typeof document !== 'undefined') doc = document;
    if (!doc) throw new Error('attachMarineUi requires a document.');
    const win = settings.window || root;
    // An explicitly provided marineApi always wins, even when it is null:
    // callers must be able to test the unavailable-module path even when the
    // shared global fallback (root.DaymarkMarine) was loaded earlier.
    const api = Object.prototype.hasOwnProperty.call(settings, 'marineApi')
      ? settings.marineApi
      : ((win && win.DaymarkMarine) || root.DaymarkMarine || null);
    const now = typeof settings.now === 'function' ? settings.now : () => new Date().toISOString();
    const fetchImpl = settings.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('marine-form');
    const selectEl = element('marine-spot');
    const buttonEl = element('marine-refresh');
    const clearEl = element('marine-clear');
    const statusEl = element('marine-status');
    const resultEl = element('marine-result');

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

    function spotName(spotId) {
      const spot = api && typeof api.findsSpot === 'function' ? api.findsSpot(spotId) : null;
      return spot ? spot.name : spotId;
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesForecast !== 'function') {
        status('The marine glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not refresh: fetch is unavailable in this browser.');
        return;
      }
      const spotId = selectEl && typeof selectEl.value === 'string' ? selectEl.value : '';
      setBusy(true);
      try {
        const record = await api.fetchesForecast(fetchImpl, spotId, now());
        render(spotId, record);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') {
          statusEl.focus();
        }
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not refresh: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function render(spotId, record) {
      if (!resultEl || !record) return;
      clearResult();

      const spotLine = doc.createElement('p');
      spotLine.className = 'feed-list-item';
      spotLine.textContent = 'Spot: ' + spotName(spotId) + ' · forecast hour ' + String(record.time) + ' UTC.';
      resultEl.appendChild(spotLine);

      const heightLine = doc.createElement('p');
      heightLine.className = 'feed-list-item';
      heightLine.textContent = 'Wave height ' + String(record.height) + ' m.';
      resultEl.appendChild(heightLine);

      const detailLine = doc.createElement('p');
      detailLine.className = 'feed-list-item';
      const directionText = record.direction === null
        ? 'direction unavailable'
        : 'from ' + String(record.direction) + '°' + (record.compass ? ' (' + record.compass + ')' : '');
      const periodText = record.period === null
        ? 'period unavailable'
        : String(record.period) + ' s period';
      detailLine.textContent = directionText + ' · ' + periodText + '.';
      resultEl.appendChild(detailLine);

      if (record.droppedHours && record.droppedHours > 0) {
        const droppedLine = doc.createElement('p');
        droppedLine.className = 'feed-list-item';
        droppedLine.textContent = record.droppedHours + ' unusable forecast hour(s) dropped from '
          + String(record.readableHours) + ' readable hour(s).';
        resultEl.appendChild(droppedLine);
      }

      const linkLine = doc.createElement('p');
      linkLine.className = 'feed-list-item';
      const link = doc.createElement('a');
      link.setAttribute('href', api.siteUrl || 'https://open-meteo.com/');
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
      link.textContent = 'Forecast data from the Open-Meteo Marine API';
      linkLine.appendChild(link);
      resultEl.appendChild(linkLine);

      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Refresh to fetch a wave forecast.', false);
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
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onRefresh: onRefresh,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachMarineUi: attachMarineUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMarineUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachMarineUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
