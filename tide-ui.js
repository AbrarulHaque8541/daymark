(function (root) {
  'use strict';

  // High/low tide glance UI wiring for the web prototype, fed by the
  // public NOAA CO-OPS Tides & Currents data API. A deliberately stateless
  // card: nothing is saved on this device, so there is no storage key, no
  // boot-time storage reads, and Clear only empties the view. The card
  // markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // asteroid-ui.js lifecycle: attachTideUi(env) is fully injectable for
  // unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'tide-card';

  function ensureTidePolish(doc) {
    if (!doc || !doc.head || typeof doc.createElement !== 'function') return;
    if (typeof doc.querySelector === 'function' && doc.querySelector('link[href="tide-polish.css"]')) return;
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'tide-polish.css';
    doc.head.appendChild(link);
  }


  function ensureCard(doc) {
    ensureTidePolish(doc);
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Tide card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'tide-heading');
    aside.setAttribute('aria-describedby', 'tide-description');

    const heading = doc.createElement('h2');
    heading.id = 'tide-heading';
    heading.textContent = 'High/low tide glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'tide-description';
    description.textContent = "Today's predicted high and low tides at a NOAA water-level station, from the public Tides & Currents data API (no account, no API key). Times are the station's local clock and levels are metres above mean lower low water. Fetched on demand, directly over HTTPS. This card does not save anything on your device, online or offline.";
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'tide-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'List the predicted high and low tides');

    const stationLabel = doc.createElement('label');
    stationLabel.setAttribute('for', 'tide-station');
    stationLabel.textContent = 'Station';
    form.appendChild(stationLabel);

    const stationSelect = doc.createElement('select');
    stationSelect.id = 'tide-station';
    stationSelect.setAttribute('aria-label', 'NOAA tide station');
    const choices = (root.DaymarkTide && root.DaymarkTide.stationChoices) || [];
    for (let i = 0; i < choices.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', choices[i].id);
      option.textContent = choices[i].name;
      stationSelect.appendChild(option);
    }
    form.appendChild(stationSelect);

    const checkButton = doc.createElement('button');
    checkButton.id = 'tide-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check tides';
    checkButton.setAttribute('title', 'List the predicted high and low tides for today');
    checkButton.setAttribute('aria-label', 'Check the predicted high and low tides');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'tide-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the tide view');
    clearButton.setAttribute('aria-label', 'Clear the tide view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'tide-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'tide-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('asteroid-card') || doc.getElementById('rnm-card')
      || doc.getElementById('rhyme-card') || doc.getElementById('swapi-card')
      || doc.getElementById('ghibli-card') || doc.getElementById('origin-card')
      || doc.getElementById('card-draw-card') || doc.getElementById('name-card')
      || doc.getElementById('art-card') || doc.getElementById('duck-card')
      || doc.getElementById('bookshelf-card') || doc.getElementById('poem-card')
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

  function attachTideUi(env) {
    if (!env || !env.document) throw new Error('attachTideUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.tideApi || win.DaymarkTide || root.DaymarkTide || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('tide-form');
    const stationEl = element('tide-station');
    const checkEl = element('tide-check');
    const clearEl = element('tide-clear');
    const statusEl = element('tide-status');
    const resultEl = element('tide-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (checkEl) {
        checkEl.disabled = isBusy;
        if (checkEl.classList && typeof checkEl.classList.toggle === 'function') checkEl.classList.toggle('is-busy', isBusy);
        checkEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
      if (stationEl) stationEl.disabled = isBusy;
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
      if (resultEl.classList && typeof resultEl.classList.add === 'function') {
        resultEl.classList.add('is-empty');
      }
    }

    function selectedStation() {
      if (stationEl && typeof stationEl.value === 'string' && stationEl.value) {
        return stationEl.value;
      }
      return api && api.defaultStation ? api.defaultStation : '';
    }

    function todayStamp() {
      if (api && typeof api.buildsDateStamp === 'function') {
        return api.buildsDateStamp(new Date());
      }
      return '';
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesTides !== 'function') {
        status('The tide glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the tide predictions: fetch is unavailable in this browser.');
        return;
      }
      let stamp = '';
      try {
        stamp = todayStamp();
      } catch (error) {
        status('Could not determine the date on this device.');
        return;
      }
      setBusy(true);
      try {
        const listing = await api.fetchesTides(fetchImpl, selectedStation(), stamp);
        render(listing);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the tide predictions: ' + message, false);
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

    function render(listing) {
      if (!resultEl || !listing) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      if (!listing.records || listing.records.length === 0) {
        addLine('No high/low tide predictions were published for this station today.');
        return;
      }
      addLine('Station: ' + listing.stationName + ' (NOAA ' + listing.station + ')');
      for (let i = 0; i < listing.records.length; i += 1) {
        const record = listing.records[i];
        addLine((record.high ? 'High tide' : 'Low tide') + ' at ' + record.clock
          + ' · ' + record.levelText + ' m');
      }
      if (api && api.docUrl && doc.createElement) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.docUrl);
        link.textContent = 'Tides & Currents data API documentation (api.tidesandcurrents.noaa.gov)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
      addLine('From the public NOAA CO-OPS Tides & Currents data API (no account, no API key), fetched over HTTPS and shown in the station clock.');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check tides for the latest published predictions.', false);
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
    if (checkEl) checkEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachTideUi: attachTideUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkTideUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachTideUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
