(function (root) {
  'use strict';

  // Elevation glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view.
  // Mirrors the qibla-ui.js lifecycle: attachElevationUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.
  // There are no timers and no polling in this card: it acts only when the
  // user taps Check, so it costs zero battery while idle.

  var CARD_ID = 'elevation-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Elevation host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'elevation-heading');
    aside.setAttribute('aria-describedby', 'elevation-description');

    var heading = doc.createElement('h2');
    heading.id = 'elevation-heading';
    heading.textContent = 'Elevation';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'elevation-description';
    description.textContent = 'The terrain elevation of a chosen place, from the free public Open-Meteo elevation API (no account, no API key), fetched on Check, directly over HTTPS. Nothing is saved on your device, online or offline.';
    aside.appendChild(description);

    var actions = doc.createElement('div');
    actions.id = 'elevation-actions';

    var citySelect = doc.createElement('select');
    citySelect.id = 'elevation-city';
    citySelect.className = 'feed-select';
    citySelect.setAttribute('aria-label', 'Place for the elevation reading');
    var cities = (root.DaymarkElevation && root.DaymarkElevation.cities) || {};
    var keys = Object.keys(cities);
    for (var i = 0; i < keys.length; i += 1) {
      var option = doc.createElement('option');
      option.setAttribute('value', keys[i]);
      option.textContent = cities[keys[i]].label;
      citySelect.appendChild(option);
    }
    if (root.DaymarkElevation && root.DaymarkElevation.defaultCity) {
      citySelect.value = root.DaymarkElevation.defaultCity;
    }
    actions.appendChild(citySelect);

    var checkButton = doc.createElement('button');
    checkButton.id = 'elevation-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'button');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Show the terrain elevation of the chosen place');
    checkButton.setAttribute('aria-label', 'Show the terrain elevation of the chosen place');
    actions.appendChild(checkButton);

    var clearButton = doc.createElement('button');
    clearButton.id = 'elevation-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the elevation view');
    clearButton.setAttribute('aria-label', 'Clear the elevation view');
    actions.appendChild(clearButton);
    aside.appendChild(actions);

    var statusLine = doc.createElement('p');
    statusLine.id = 'elevation-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    var result = doc.createElement('div');
    result.id = 'elevation-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    var anchor = (doc.getElementById('launch-card') || doc.getElementById('card-draw-card')
      || doc.getElementById('name-stats-card') || doc.getElementById('art-card')
      || doc.getElementById('duck-card') || doc.getElementById('bookshelf-card')
      || doc.getElementById('book-card') || doc.getElementById('poem-card')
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

  function attachElevationUi(env) {
    var settings = env || {};
    var doc = settings.document;
    if (!doc && typeof document !== 'undefined') doc = document;
    if (!doc) throw new Error('attachElevationUi requires a document.');
    var win = settings.window || root;
    // An explicitly provided elevationApi always wins, even when it is null:
    // callers must be able to test the unavailable-module path even when the
    // shared global fallback (root.DaymarkElevation) was loaded earlier.
    var api = Object.prototype.hasOwnProperty.call(settings, 'elevationApi')
      ? settings.elevationApi
      : ((win && win.DaymarkElevation) || root.DaymarkElevation || null);
    var fetchImpl = settings.fetch
      || (win && typeof win.fetch === 'function' ? function (input, init) { return win.fetch(input, init); } : null);

    ensureCard(doc);

    var element = function (id) { return doc.getElementById(id); };
    var checkEl = element('elevation-check');
    var clearEl = element('elevation-clear');
    var cityEl = element('elevation-city');
    var statusEl = element('elevation-status');
    var resultEl = element('elevation-result');

    var busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (checkEl) {
        checkEl.disabled = isBusy;
        if (checkEl.classList && typeof checkEl.classList.toggle === 'function') checkEl.classList.toggle('is-busy', isBusy);
        checkEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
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
      if (!api || typeof api.fetchesElevation !== 'function') {
        status('The elevation glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      var cityKey = cityEl && typeof cityEl.value === 'string' ? cityEl.value : null;
      setBusy(true);
      try {
        var record = await api.fetchesElevation(fetchImpl, cityKey);
        render(record);
        status('Updated · nothing saved on this device', true);
      } catch (error) {
        var message = error && error.message ? error.message : 'unknown error';
        var friendly = typeof api.classifiesError === 'function'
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

      var placeLine = doc.createElement('p');
      placeLine.className = 'feed-list-item';
      placeLine.textContent = record.city;
      resultEl.appendChild(placeLine);

      var readingLine = doc.createElement('p');
      readingLine.className = 'feed-list-item';
      readingLine.textContent = record.text;
      resultEl.appendChild(readingLine);
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a fresh reading.', false);
    }

    function onCheckClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCheck();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (checkEl) checkEl.addEventListener('click', onCheckClick);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach: function () {
        setBusy(false);
      }
    };
  }

  var api = { attachElevationUi: attachElevationUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkElevationUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachElevationUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
