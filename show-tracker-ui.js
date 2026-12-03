(function (root) {
  'use strict';

  // Show-tracker glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html.
  // Mirrors the meal-ui.js lifecycle: attachShowTrackerUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'show-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Show card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'show-heading');
    aside.setAttribute('aria-describedby', 'show-description');

    const heading = doc.createElement('h2');
    heading.id = 'show-heading';
    heading.textContent = 'Show tracker';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'show-description';
    description.textContent = 'Type a show name and Check looks it up on the public TVmaze open API (no account, no API key), including the next scheduled episode when one is listed. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'show-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Look up a show on TVmaze');

    const input = doc.createElement('input');
    input.id = 'show-query';
    input.className = 'text-input';
    input.setAttribute('type', 'text');
    input.setAttribute('name', 'show');
    input.setAttribute('placeholder', 'e.g. Planet Earth');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('maxlength', '80');
    input.setAttribute('aria-label', 'Show name to look up');
    form.appendChild(input);

    const checkButton = doc.createElement('button');
    checkButton.id = 'show-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Look up the show');
    checkButton.setAttribute('aria-label', 'Look up the show');
    form.appendChild(checkButton);

    const randomButton = doc.createElement('button');
    randomButton.id = 'show-random';
    randomButton.className = 'button button-quiet';
    randomButton.setAttribute('type', 'button');
    randomButton.textContent = 'Random';
    randomButton.setAttribute('title', 'Look up a random popular show');
    randomButton.setAttribute('aria-label', 'Look up a random popular show');
    form.appendChild(randomButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'show-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the show view');
    clearButton.setAttribute('aria-label', 'Clear the show view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'show-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'show-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('pokedex-card') || doc.getElementById('meal-card')
      || doc.getElementById('dadjoke-card') || doc.getElementById('catfact-card')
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

  function attachShowTrackerUi(env) {
    if (!env || !env.document) throw new Error('attachShowTrackerUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.showApi || win.DaymarkShowTracker || root.DaymarkShowTracker || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('show-form');
    const inputEl = element('show-query');
    const buttonEl = element('show-check');
    const randomEl = element('show-random');
    const clearEl = element('show-clear');
    const statusEl = element('show-status');
    const resultEl = element('show-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (buttonEl) {
        buttonEl.disabled = isBusy;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') buttonEl.classList.toggle('is-busy', isBusy);
        buttonEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
      if (randomEl) {
        randomEl.disabled = isBusy;
        if (randomEl.classList && typeof randomEl.classList.toggle === 'function') randomEl.classList.toggle('is-busy', isBusy);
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
      if (!api || typeof api.fetchesShow !== 'function') {
        status('The show tracker glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      const query = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      setBusy(true);
      try {
        const record = await api.fetchesShow(query, fetchImpl);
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
      if (record.name) lines.push('Show: ' + record.name);
      const facts = [];
      if (record.status) facts.push('Status: ' + record.status);
      if (record.language) facts.push('Language: ' + record.language);
      if (record.genres && record.genres.length) facts.push('Genres: ' + record.genres.join(', '));
      if (facts.length) lines.push(facts.join(' · '));
      if (record.summary) lines.push('About: ' + record.summary);
      if (record.nextEpisode) {
        let episode = 'Next episode: ' + record.nextEpisode.label;
        if (record.nextEpisode.name) episode += ' · ' + record.nextEpisode.name;
        if (record.nextEpisode.when) episode += ' · ' + record.nextEpisode.when;
        lines.push(episode);
      } else {
        lines.push('Next episode: none listed.');
      }
      if (record.link) lines.push('Show page: ' + record.link);
      if (record.name) lines.push('From the public TVmaze open API.');
      if (record.nameTruncated) lines.push('The show name was shortened to fit this card.');
      if (record.summaryTruncated) lines.push('The summary was shortened to fit this card.');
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
      status('Cleared. Type a show name and tap Check.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCheck();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    function onRandomClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      if (busy) return;
      if (!api || typeof api.picksRandomShowName !== 'function') {
        status('Random show is unavailable in this environment.');
        return;
      }
      try {
        const name = api.picksRandomShowName();
        if (inputEl) inputEl.value = name;
        onCheck();
      } catch (error) {
        status(error && error.message ? error.message : 'Could not pick a random show.');
      }
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);
    if (randomEl) randomEl.addEventListener('click', onRandomClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachShowTrackerUi: attachShowTrackerUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkShowTrackerUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachShowTrackerUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);