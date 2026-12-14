(function (root) {
  'use strict';

  // Next-race glance UI wiring for the web prototype, fed by the public
  // Ergast-compatible F1 API mirror at api.jolpi.ca. A deliberately
  // stateless card: nothing is saved on this device, so there is no
  // storage key, no boot-time storage reads, and Clear only empties the
  // view. The card markup is injected here instead of being hand-placed
  // in index.html, so index.html keeps its minimal, guard-friendly
  // surface. Mirrors the translate-ui.js lifecycle: attachRaceUi(env) is
  // fully injectable for unit tests, with an internal busy-guard.

  const CARD_ID = 'race-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Race card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'race-heading');
    aside.setAttribute('aria-describedby', 'race-description');

    const heading = doc.createElement('h2');
    heading.id = 'race-heading';
    heading.textContent = 'Next race';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'race-description';
    description.textContent = 'The next Formula 1 race from the public Ergast-compatible schedule (no account, no API key). Fetched on demand, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'race-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Find the next race');

    const checkButton = doc.createElement('button');
    checkButton.id = 'race-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Find next race';
    checkButton.setAttribute('title', 'Find the next race');
    checkButton.setAttribute('aria-label', 'Find the next race');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'race-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the race view');
    clearButton.setAttribute('aria-label', 'Clear the race view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'race-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    statusLine.textContent = 'Tap Find next race to check the current season schedule.';
    aside.appendChild(statusLine);

    const resultEl = doc.createElement('div');
    resultEl.id = 'race-result';
    resultEl.className = 'feed-list';
    resultEl.setAttribute('aria-live', 'polite');
    aside.appendChild(resultEl);

    const anchor = doc.getElementById('translate-card')
      || doc.getElementById('crossref-card')
      || doc.getElementById('nobel-card') || doc.getElementById('hacker-news-card')
      || doc.getElementById('tide-card') || doc.getElementById('asteroid-card')
      || doc.getElementById('rnm-card') || doc.getElementById('rhyme-card')
      || doc.getElementById('swapi-card') || doc.getElementById('ghibli-card')
      || doc.getElementById('origin-card') || doc.getElementById('card-draw-card')
      || doc.getElementById('name-card') || doc.getElementById('art-card')
      || doc.getElementById('duck-card') || doc.getElementById('bookshelf-card')
      || doc.getElementById('poem-card') || doc.getElementById('trivia-card')
      || doc.getElementById('qibla-card') || doc.getElementById('hijri-card')
      || doc.getElementById('prayer-times-card') || doc.getElementById('space-news-card')
      || doc.getElementById('iss-card') || doc.getElementById('earthquake-card')
      || doc.getElementById('country-card') || doc.getElementById('weather-card');
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachRaceUi(env) {
    if (!env || !env.document) throw new Error('attachRaceUi requires a document.');
    const doc = env.document;
    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const card = ensureCard(doc);
    const formEl = doc.getElementById('race-form');
    const checkEl = doc.getElementById('race-check');
    const clearEl = doc.getElementById('race-clear');
    const statusEl = doc.getElementById('race-status');
    const resultEl = doc.getElementById('race-result');

    let busy = false;

    const logic = (typeof require === 'function')
      ? require('./race-logic.js')
      : (root.DaymarkRace || null);

    function status(text, isError) {
      if (!statusEl) return;
      statusEl.textContent = text;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', isError === true);
        statusEl.classList.toggle('is-success', isError !== true && text && text.indexOf('Checked') === 0);
      }
    }

    function setBusy(next) {
      busy = next;
      if (checkEl) {
        checkEl.disabled = next;
        if (checkEl.classList && typeof checkEl.classList.toggle === 'function') {
          checkEl.classList.toggle('is-busy', next === true);
        }
      }
      if (card && typeof card.setAttribute === 'function') {
        if (next) card.setAttribute('aria-busy', 'true');
        else card.removeAttribute('aria-busy');
      }
    }

    function clearResult() {
      if (!resultEl) return;
      if (typeof resultEl.replaceChildren === 'function') resultEl.replaceChildren();
      else resultEl.textContent = '';
    }

    function addLine(text) {
      if (!resultEl || !text) return;
      const line = doc.createElement('p');
      line.className = 'feed-list-item';
      line.textContent = text;
      if (resultEl.appendChild) resultEl.appendChild(line);
      return line;
    }

    function render(pick) {
      if (!resultEl || !pick) return;
      clearResult();
      const isEmpty = !!(pick.seasonComplete || !pick.race);
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.toggle('is-empty', isEmpty);
      }
      if (isEmpty) {
        addLine('The current season schedule is complete — no more races are listed.');
        addLine('Try again when the next season calendar is published.');
      } else {
        const details = logic && typeof logic.describesRace === 'function'
          ? logic.describesRace(pick.race)
          : [pick.race.raceName];
        for (let i = 0; i < details.length; i += 1) addLine(details[i]);
        if (pick.pastCount > 0) {
          addLine(String(pick.pastCount) + ' earlier race(s) this season already ran.');
        }
      }
      addLine('From the public Ergast-compatible schedule (no account, no API key), fetched over HTTPS and shown read-only. Nothing is saved.');
    }

    function todayIso() {
      // Local calendar date as YYYY-MM-DD for the next-race comparison.
      try {
        const now = new Date();
        const month = String(now.getMonth() + 1);
        const day = String(now.getDate());
        return now.getFullYear() + '-'
          + (month.length < 2 ? '0' + month : month) + '-'
          + (day.length < 2 ? '0' + day : day);
      } catch (error) {
        return null;
      }
    }

    async function onCheck() {
      if (busy) return;
      setBusy(true);
      status('Checking the season schedule…', false);
      clearResult();
      try {
        if (!logic || typeof logic.fetchesNextRace !== 'function') {
          throw new Error('The race module is unavailable.');
        }
        const pick = await logic.fetchesNextRace(
          (env && typeof env.fetch === 'function') ? env.fetch
            : (win && typeof win.fetch === 'function' ? win.fetch.bind(win) : null),
          todayIso()
        );
        render(pick);
        status('Checked with the public schedule mirror.', false);
      } catch (error) {
        const friendly = logic && typeof logic.classifiesError === 'function'
          ? logic.classifiesError(error)
          : null;
        status(friendly || 'The race schedule could not load. Try again in a moment.', true);
      } finally {
        setBusy(false);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      if (resultEl && resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      status('Cleared. Tap Find next race to check the schedule again.', false);
      if (statusEl && statusEl.classList && typeof statusEl.classList.remove === 'function') {
        statusEl.classList.remove('is-success');
      }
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

  const api = { attachRaceUi: attachRaceUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkRaceUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachRaceUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
