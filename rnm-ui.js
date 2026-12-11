(function (root) {
  'use strict';

  // Rick and Morty multiverse character glance UI wiring for the web
  // prototype. A deliberately stateless card: nothing is saved on this
  // device, so there is no storage key, no boot-time storage reads, and
  // Clear only empties the view. The card markup is injected here instead
  // of being hand-placed in index.html, so index.html keeps its minimal,
  // guard-friendly surface. Mirrors the swapi-ui.js lifecycle:
  // attachRnmUi(env) is fully injectable for unit tests, with an internal
  // busy-guard for concurrency.

  const CARD_ID = 'rnm-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Multiverse character card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'rnm-heading');
    aside.setAttribute('aria-describedby', 'rnm-description');

    const heading = doc.createElement('h2');
    heading.id = 'rnm-heading';
    heading.textContent = 'Multiverse character glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'rnm-description';
    description.textContent = 'A random Rick and Morty character spotlight, from the public rickandmortyapi.com open API (no account, no API key). The record is fetched on demand, directly over HTTPS, and the character draw happens on your device. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'rnm-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Spotlight a random multiverse character');

    const spotlightButton = doc.createElement('button');
    spotlightButton.id = 'rnm-spotlight';
    spotlightButton.className = 'button button-primary';
    spotlightButton.setAttribute('type', 'submit');
    spotlightButton.textContent = 'Spotlight a character';
    spotlightButton.setAttribute('title', 'Spotlight a random Rick and Morty character');
    spotlightButton.setAttribute('aria-label', 'Spotlight a random Rick and Morty character');
    form.appendChild(spotlightButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'rnm-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the multiverse character view');
    clearButton.setAttribute('aria-label', 'Clear the multiverse character view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'rnm-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'rnm-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('rhyme-card') || doc.getElementById('swapi-card')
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

  function attachRnmUi(env) {
    if (!env || !env.document) throw new Error('attachRnmUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.rnmApi || win.DaymarkRnm || root.DaymarkRnm || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('rnm-form');
    const spotlightEl = element('rnm-spotlight');
    const clearEl = element('rnm-clear');
    const statusEl = element('rnm-status');
    const resultEl = element('rnm-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (spotlightEl) {
        spotlightEl.disabled = isBusy;
        if (spotlightEl.classList && typeof spotlightEl.classList.toggle === 'function') spotlightEl.classList.toggle('is-busy', isBusy);
        spotlightEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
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

    async function onSpotlight() {
      if (busy) return;
      if (!api || typeof api.fetchesCharacter !== 'function' || typeof api.picksRandomId !== 'function') {
        status('The multiverse character glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the character record: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const id = api.picksRandomId(typeof env.rng === 'function' ? env.rng : null);
        const character = await api.fetchesCharacter(fetchImpl, id);
        render(character);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the character record: ' + message, false);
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

    function render(character) {
      if (!resultEl || !character) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      if (character.name) addLine('Name: ' + character.name);
      addLine('Status: ' + character.status + ' · Species: ' + character.species + ' · Gender: ' + character.gender);
      if (character.type) addLine('Type: ' + character.type);
      if (character.origin && character.origin.name) addLine('Origin: ' + character.origin.name);
      if (character.location && character.location.name) addLine('Last seen: ' + character.location.name);
      addLine('Appears in ' + character.episodesCount + ' episode' + (character.episodesCount === 1 ? '' : 's') + ' on the codex.');
      if (character.image && doc.createElement) {
        const portrait = doc.createElement('img');
        portrait.className = 'feed-list-item feed-image';
        portrait.setAttribute('src', character.image);
        portrait.setAttribute('alt', character.name ? ('Portrait of ' + character.name) : 'Character portrait');
        portrait.setAttribute('loading', 'lazy');
        portrait.setAttribute('referrerpolicy', 'no-referrer');
        if (resultEl.appendChild) resultEl.appendChild(portrait);
      }
      if (character.url) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', character.url);
        link.textContent = 'Character record on the Rick and Morty API (rickandmortyapi.com)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
      addLine('From the public Rick and Morty API (rickandmortyapi.com, no account, no API key), record fetched over HTTPS and spotlighted locally.');
      if (character.nameTruncated) addLine('The name was shortened to fit this card.');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Spotlight a character for another multiverse character.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onSpotlight();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (spotlightEl) spotlightEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onSpotlight: onSpotlight,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachRnmUi: attachRnmUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkRnmUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachRnmUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
