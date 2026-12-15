(function (root) {
  'use strict';

  // Studio Ghibli film spotlight glance UI wiring for the web prototype. A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being hand-placed
  // in index.html, so index.html keeps its minimal, guard-friendly surface.
  // Mirrors the origin-ui.js lifecycle: attachGhibliUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'ghibli-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Ghibli film card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'ghibli-heading');
    aside.setAttribute('aria-describedby', 'ghibli-description');

    const heading = doc.createElement('h2');
    heading.id = 'ghibli-heading';
    heading.textContent = 'Ghibli film glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'ghibli-description';
    description.textContent = 'A random Studio Ghibli film spotlight, from the public ghibliapi.vercel.app open API (no account, no API key). The catalog is fetched on demand, directly over HTTPS, and the spotlight draw happens on your device. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'ghibli-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Spotlight a random Studio Ghibli film');

    const surpriseButton = doc.createElement('button');
    surpriseButton.id = 'ghibli-surprise';
    surpriseButton.className = 'button button-primary';
    surpriseButton.setAttribute('type', 'submit');
    surpriseButton.textContent = 'Surprise me';
    surpriseButton.setAttribute('title', 'Spotlight a random Studio Ghibli film');
    surpriseButton.setAttribute('aria-label', 'Spotlight a random Studio Ghibli film');
    form.appendChild(surpriseButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'ghibli-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the Ghibli film view');
    clearButton.setAttribute('aria-label', 'Clear the Ghibli film view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'ghibli-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'ghibli-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('origin-card') || doc.getElementById('card-draw-card')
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

  function attachGhibliUi(env) {
    if (!env || !env.document) throw new Error('attachGhibliUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.ghibliApi || win.DaymarkGhibli || root.DaymarkGhibli || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('ghibli-form');
    const surpriseEl = element('ghibli-surprise');
    const clearEl = element('ghibli-clear');
    const statusEl = element('ghibli-status');
    const resultEl = element('ghibli-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (surpriseEl) {
        surpriseEl.disabled = isBusy;
        if (surpriseEl.classList && typeof surpriseEl.classList.toggle === 'function') surpriseEl.classList.toggle('is-busy', isBusy);
        surpriseEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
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

    async function onSurprise() {
      if (busy) return;
      if (!api || typeof api.fetchesFilms !== 'function' || typeof api.picksRandomFilm !== 'function') {
        status('The Ghibli film glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load films: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const films = await api.fetchesFilms(fetchImpl);
        const film = api.picksRandomFilm(films, typeof env.rng === 'function' ? env.rng : null);
        render(film);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load films: ' + message, false);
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

    function render(film) {
      if (!resultEl || !film) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      if (film.title) addLine('Title: ' + film.title);
      if (film.romanisedTitle) addLine('Romanised title: ' + film.romanisedTitle);
      if (film.director) addLine('Directed by ' + film.director + ' (' + film.releaseYear + ')');
      if (film.runningMinutes && typeof film.rtScore === 'number') {
        const scoreLine = addLine('Runtime: ' + film.runningMinutes + ' minutes · Rotten Tomatoes score: ' + film.rtScore + '%');
        if (scoreLine && scoreLine.classList && typeof scoreLine.classList.add === 'function') {
          scoreLine.classList.add('is-score');
        }
        if (scoreLine && scoreLine.style && typeof scoreLine.style.setProperty === 'function') {
          scoreLine.style.setProperty('--ghibli-score', film.rtScore + '%');
        }
      }
      if (film.description) addLine(film.description);
      if (film.image && doc.createElement) {
        const poster = doc.createElement('img');
        poster.className = 'ghibli-poster';
        poster.setAttribute('src', film.image);
        poster.setAttribute('alt', film.title + ' poster');
        poster.setAttribute('loading', 'lazy');
        poster.setAttribute('referrerpolicy', 'no-referrer');
        if (resultEl.appendChild) resultEl.appendChild(poster);
      }
      if (film.url) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', film.url);
        link.textContent = 'Film record on the Ghibli API (ghibliapi.vercel.app)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
      addLine('From the public Studio Ghibli API (ghibliapi.vercel.app, no account, no API key), catalog fetched over HTTPS and spotlighted locally.');
      if (film.titleTruncated) addLine('The title was shortened to fit this card.');
      if (film.descriptionTruncated) addLine('The description was shortened to fit this card.');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Surprise me for another Ghibli film spotlight.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onSurprise();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (surpriseEl) surpriseEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onSurprise: onSurprise,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachGhibliUi: attachGhibliUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkGhibliUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachGhibliUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
