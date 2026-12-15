(function (root) {
  'use strict';

  // Asteroid close-approach glance UI wiring for the web prototype, fed by
  // the public NASA/JPL SBDB Close Approach Data API. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in
  // index.html, so index.html keeps its minimal, guard-friendly surface.
  // Mirrors the rnm-ui.js lifecycle: attachAsteroidUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'asteroid-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Asteroid close-approach card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'asteroid-heading');
    aside.setAttribute('aria-describedby', 'asteroid-description');

    const heading = doc.createElement('h2');
    heading.id = 'asteroid-heading';
    heading.textContent = 'Asteroid close approach glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'asteroid-description';
    description.textContent = 'The closest known asteroid close approaches to Earth, from the public NASA/JPL Close Approach Data API (no account, no API key). The list is fetched on demand, directly over HTTPS, and shown nearest first. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'asteroid-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'List the closest asteroid close approaches');

    const distanceLabel = doc.createElement('label');
    distanceLabel.setAttribute('for', 'asteroid-dist');
    distanceLabel.textContent = 'Search within';
    form.appendChild(distanceLabel);

    const distanceSelect = doc.createElement('select');
    distanceSelect.id = 'asteroid-dist';
    distanceSelect.setAttribute('aria-label', 'Maximum miss distance');
    const choices = [
      { value: '0.05', text: '0.05 AU (about 19.5 lunar distances)' },
      { value: '0.1', text: '0.1 AU (about 39 lunar distances)' },
      { value: '0.2', text: '0.2 AU (about 78 lunar distances)' }
    ];
    for (let i = 0; i < choices.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', choices[i].value);
      option.textContent = choices[i].text;
      distanceSelect.appendChild(option);
    }
    form.appendChild(distanceSelect);

    const checkButton = doc.createElement('button');
    checkButton.id = 'asteroid-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check close approaches';
    checkButton.setAttribute('title', 'List the closest known asteroid close approaches');
    checkButton.setAttribute('aria-label', 'Check the closest asteroid close approaches');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'asteroid-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the asteroid close-approach view');
    clearButton.setAttribute('aria-label', 'Clear the asteroid close-approach view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'asteroid-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'asteroid-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('rnm-card') || doc.getElementById('rhyme-card')
      || doc.getElementById('swapi-card') || doc.getElementById('ghibli-card')
      || doc.getElementById('origin-card') || doc.getElementById('card-draw-card')
      || doc.getElementById('name-card') || doc.getElementById('art-card')
      || doc.getElementById('duck-card') || doc.getElementById('bookshelf-card')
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

  function attachAsteroidUi(env) {
    if (!env || !env.document) throw new Error('attachAsteroidUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.asteroidApi || win.DaymarkAsteroid || root.DaymarkAsteroid || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('asteroid-form');
    const distanceEl = element('asteroid-dist');
    const checkEl = element('asteroid-check');
    const clearEl = element('asteroid-clear');
    const statusEl = element('asteroid-status');
    const resultEl = element('asteroid-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (checkEl) {
        checkEl.disabled = isBusy;
        if (checkEl.classList && typeof checkEl.classList.toggle === 'function') checkEl.classList.toggle('is-busy', isBusy);
        checkEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
      if (distanceEl) distanceEl.disabled = isBusy;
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

    function selectedDistance() {
      if (distanceEl && typeof distanceEl.value === 'string' && distanceEl.value) {
        return distanceEl.value;
      }
      return api && api.defaultDistanceChoice ? api.defaultDistanceChoice : '0.05';
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesCloseApproaches !== 'function') {
        status('The asteroid close-approach glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the close-approach list: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const listing = await api.fetchesCloseApproaches(fetchImpl, selectedDistance());
        render(listing);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the close-approach list: ' + message, false);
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
        addLine('No known asteroid close approaches within this distance window right now.');
        return;
      }
      for (let i = 0; i < listing.records.length; i += 1) {
        const record = listing.records[i];
        addLine(listing.shown > 1 ? (String(i + 1) + '. ' + record.designation) : record.designation);
        addLine('Close approach: ' + record.timeTag + ' UTC');
        addLine('Miss distance: ' + record.distanceAuText + ' AU (about ' + record.distanceKm + ' km)');
        addLine('Relative velocity: ' + record.relativeVelocityText + ' km/s');
        if (record.absoluteMagnitude !== null) {
          addLine('Brightness (H): ' + record.absoluteMagnitude);
        }
        if (record.designationTruncated) addLine('The designation was shortened to fit this card.');
      }
      if (listing.total > listing.shown) {
        addLine('Showing the ' + listing.shown + ' closest of ' + listing.total
          + ' known close approaches in this window.');
      }
      if (api && api.docUrl && doc.createElement) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.docUrl);
        link.textContent = 'Close-approach data on the NASA/JPL Small-Body Database (ssd-api.jpl.nasa.gov)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
      addLine('From the public NASA/JPL Close Approach Data API (no account, no API key), fetched over HTTPS and ranked on your device.');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check close approaches for the latest known flybys.', false);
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

  const api = { attachAsteroidUi: attachAsteroidUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkAsteroidUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachAsteroidUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
