(function (root) {
  'use strict';

  // Star Wars codex glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // ghibli-ui.js lifecycle: attachSwapiUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'swapi-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Star Wars codex card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'swapi-heading');
    aside.setAttribute('aria-describedby', 'swapi-description');

    const heading = doc.createElement('h2');
    heading.id = 'swapi-heading';
    heading.textContent = 'Star Wars codex glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'swapi-description';
    description.textContent = 'A random Star Wars character spotlight, from the public swapi.dev open API (no account, no API key). The record is fetched on demand, directly over HTTPS, and the character draw happens on your device. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'swapi-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Spotlight a random Star Wars character');

    const spotlightButton = doc.createElement('button');
    spotlightButton.id = 'swapi-spotlight';
    spotlightButton.className = 'button button-primary';
    spotlightButton.setAttribute('type', 'submit');
    spotlightButton.textContent = 'Spotlight a character';
    spotlightButton.setAttribute('title', 'Spotlight a random Star Wars character');
    spotlightButton.setAttribute('aria-label', 'Spotlight a random Star Wars character');
    form.appendChild(spotlightButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'swapi-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the Star Wars codex view');
    clearButton.setAttribute('aria-label', 'Clear the Star Wars codex view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'swapi-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'swapi-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('ghibli-card') || doc.getElementById('origin-card')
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

  function attachSwapiUi(env) {
    if (!env || !env.document) throw new Error('attachSwapiUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.swapiApi || win.DaymarkSwapi || root.DaymarkSwapi || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('swapi-form');
    const spotlightEl = element('swapi-spotlight');
    const clearEl = element('swapi-clear');
    const statusEl = element('swapi-status');
    const resultEl = element('swapi-result');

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
      if (!api || typeof api.fetchesPerson !== 'function' || typeof api.picksRandomId !== 'function') {
        status('The Star Wars codex glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the character record: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const id = api.picksRandomId(typeof env.rng === 'function' ? env.rng : null);
        const person = await api.fetchesPerson(fetchImpl, id);
        render(person);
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

    function render(person) {
      if (!resultEl || !person) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      if (person.name) addLine('Name: ' + person.name);
      addLine('Height: ' + person.height + ' · Mass: ' + person.mass);
      addLine('Born: ' + person.birthYear + ' · Gender: ' + person.gender);
      addLine('Hair: ' + person.hairColor + ' · Skin: ' + person.skinColor + ' · Eyes: ' + person.eyeColor);
      addLine('Appears in ' + person.filmsCount + ' film' + (person.filmsCount === 1 ? '' : 's') + ' on the codex.');
      if (person.homeworld && doc.createElement) {
        const home = doc.createElement('a');
        home.className = 'feed-list-item';
        home.setAttribute('href', person.homeworld);
        home.textContent = 'Homeworld record on swapi.dev';
        if (resultEl.appendChild) resultEl.appendChild(home);
      }
      if (person.url) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', person.url);
        link.textContent = 'Character record on the Star Wars API (swapi.dev)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
      addLine('From the public Star Wars API (swapi.dev, no account, no API key), record fetched over HTTPS and spotlighted locally.');
      if (person.nameTruncated) addLine('The name was shortened to fit this card.');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Spotlight a character for another Star Wars character.', false);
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

  const api = { attachSwapiUi: attachSwapiUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkSwapiUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachSwapiUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
