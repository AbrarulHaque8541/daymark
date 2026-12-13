(function (root) {
  'use strict';

  // Nobel laureate spotlight glance UI wiring for the web prototype, fed
  // by the public Nobel Prize API. A deliberately stateless card: nothing
  // is saved on this device, so there is no storage key, no boot-time
  // storage reads, and Clear only empties the view. The card markup is
  // injected here instead of being hand-placed in index.html, so
  // index.html keeps its minimal, guard-friendly surface. Mirrors the
  // hacker-news-ui.js lifecycle: attachNobelUi(env) is fully injectable
  // for unit tests, with an internal busy-guard.

  const CARD_ID = 'nobel-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Nobel card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'nobel-heading');
    aside.setAttribute('aria-describedby', 'nobel-description');

    const heading = doc.createElement('h2');
    heading.id = 'nobel-heading';
    heading.textContent = 'Nobel laureate spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'nobel-description';
    description.textContent = "A randomly drawn Nobel Prize year and one of its laureates, from the public Nobel Prize API (no account, no API key). Fetched on demand, directly over HTTPS. This card does not save anything on your device, online or offline.";
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'nobel-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Spotlight a Nobel laureate');

    const checkButton = doc.createElement('button');
    checkButton.id = 'nobel-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Spotlight a laureate';
    checkButton.setAttribute('title', 'Spotlight a Nobel laureate');
    checkButton.setAttribute('aria-label', 'Spotlight a Nobel laureate');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'nobel-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the Nobel spotlight view');
    clearButton.setAttribute('aria-label', 'Clear the Nobel spotlight view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'nobel-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'nobel-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('hackernews-card') || doc.getElementById('tide-card')
      || doc.getElementById('asteroid-card') || doc.getElementById('rnm-card')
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

  function attachNobelUi(env) {
    if (!env || !env.document) throw new Error('attachNobelUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = ('nobelApi' in env) ? env.nobelApi : (win.DaymarkNobel || root.DaymarkNobel || null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('nobel-form');
    const checkEl = element('nobel-check');
    const clearEl = element('nobel-clear');
    const statusEl = element('nobel-status');
    const resultEl = element('nobel-result');

    let busy = false;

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
      if (resultEl.classList && typeof resultEl.classList.add === 'function') {
        resultEl.classList.add('is-empty');
      }
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesSpotlight !== 'function') {
        status('The Nobel spotlight is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the spotlight: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const spotlight = await api.fetchesSpotlight(fetchImpl);
        render(spotlight);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the spotlight: ' + message, false);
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

    function addLink(href, text) {
      const link = doc.createElement('a');
      link.className = 'feed-list-item';
      link.setAttribute('href', href);
      link.textContent = text;
      if (resultEl.appendChild) resultEl.appendChild(link);
      return link;
    }

    function render(spotlight) {
      if (!resultEl || !spotlight) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      const name = spotlight.display && spotlight.display.truncated
        ? spotlight.display.text + '…'
        : spotlight.name;
      addLine(spotlight.year + ' · ' + spotlight.category);
      addLine(name);
      if (spotlight.motivationDisplay) {
        const motivation = spotlight.motivationDisplay.truncated
          ? spotlight.motivationDisplay.text + '…'
          : spotlight.motivationDisplay.text;
        addLine('Citation: ' + motivation);
      } else {
        addLine('Citation: no readable citation was recorded for this laureate.');
      }
      if (spotlight.profileUrl) {
        addLink(spotlight.profileUrl, 'Nobel Prize organisation (nobelprize.org)');
      }
      addLine('From the public Nobel Prize API (no account, no API key), fetched over HTTPS and shown read-only.');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Spotlight a laureate for a new draw.', false);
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

  const api = { attachNobelUi: attachNobelUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNobelUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachNobelUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
