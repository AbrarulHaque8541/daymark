(function (root) {
  'use strict';

  // Research paper spotlight glance UI wiring for the web prototype, fed
  // by the public Crossref REST API. A deliberately stateless card:
  // nothing is saved on this device, so there is no storage key, no
  // boot-time storage reads, and Clear only empties the view. The card
  // markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // nobel-ui.js lifecycle: attachCrossrefUi(env) is fully injectable
  // for unit tests, with an internal busy-guard.

  const CARD_ID = 'crossref-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Crossref card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'crossref-heading');
    aside.setAttribute('aria-describedby', 'crossref-description');

    const heading = doc.createElement('h2');
    heading.id = 'crossref-heading';
    heading.textContent = 'Research paper spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'crossref-description';
    description.textContent = 'A randomly drawn open-access-indexed journal paper on a curated topic, from the public Crossref API (no account, no API key). Fetched on demand, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'crossref-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Spotlight a research paper');

    const checkButton = doc.createElement('button');
    checkButton.id = 'crossref-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Spotlight a paper';
    checkButton.setAttribute('title', 'Spotlight a research paper');
    checkButton.setAttribute('aria-label', 'Spotlight a research paper');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'crossref-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the research spotlight view');
    clearButton.setAttribute('aria-label', 'Clear the research spotlight view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'crossref-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    statusLine.textContent = 'Tap the button to draw a paper.';
    aside.appendChild(statusLine);

    const resultEl = doc.createElement('div');
    resultEl.id = 'crossref-result';
    resultEl.className = 'feed-list';
    resultEl.setAttribute('aria-live', 'polite');
    aside.appendChild(resultEl);

    const anchor = doc.getElementById('nobel-card')
      || doc.getElementById('hacker-news-card') || doc.getElementById('tide-card')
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
      || doc.getElementById('weather-card');
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachCrossrefUi(env) {
    if (!env || !env.document) throw new Error('attachCrossrefUi requires a document.');
    const doc = env.document;
    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const card = ensureCard(doc);
    const formEl = doc.getElementById('crossref-form');
    const checkEl = doc.getElementById('crossref-check');
    const clearEl = doc.getElementById('crossref-clear');
    const statusEl = doc.getElementById('crossref-status');
    const resultEl = doc.getElementById('crossref-result');

    let busy = false;

    const logic = (typeof require === 'function')
      ? require('./crossref-logic.js')
      : (root.DaymarkCrossref || null);

    function status(text, isError, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = text;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', isError === true);
        statusEl.classList.toggle('is-success', isSuccess === true);
      }
    }

    function setBusy(next) {
      busy = next;
      if (checkEl) {
        checkEl.disabled = next;
        if (checkEl.classList && typeof checkEl.classList.toggle === 'function') {
          checkEl.classList.toggle('is-busy', next);
        }
        if (typeof checkEl.setAttribute === 'function') {
          checkEl.setAttribute('aria-busy', next ? 'true' : 'false');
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
      if (resultEl.classList && typeof resultEl.classList.add === 'function') {
        resultEl.classList.add('is-empty');
      }
    }

    function addLine(text) {
      if (!resultEl || !text) return;
      const line = doc.createElement('p');
      line.className = 'feed-list-item';
      line.textContent = text;
      if (resultEl.appendChild) resultEl.appendChild(line);
      return line;
    }

    function addLink(href, text) {
      if (!resultEl || !href || !text) return null;
      const link = doc.createElement('a');
      link.className = 'feed-list-item';
      link.setAttribute('href', href);
      link.setAttribute('rel', 'noopener noreferrer');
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
      const title = spotlight.titleDisplay && spotlight.titleDisplay.truncated
        ? spotlight.titleDisplay.text + '\u2026'
        : spotlight.title;
      addLine(spotlight.topic + ' \u00b7 ' + String(spotlight.year));
      addLine(title);
      if (spotlight.shownAuthors && spotlight.shownAuthors.length > 0) {
        let authorsLine = 'By ' + spotlight.shownAuthors.join(', ');
        if (spotlight.omittedAuthors > 0) {
          authorsLine += ' and ' + String(spotlight.omittedAuthors) + ' more';
        }
        addLine(authorsLine);
      } else {
        addLine('No readable author list was recorded for this paper.');
      }
      if (spotlight.journalDisplay) {
        addLine(spotlight.journalDisplay.truncated
          ? spotlight.journalDisplay.text + '\u2026'
          : spotlight.journal);
      }
      if (spotlight.url && spotlight.doi) {
        addLink(spotlight.url, 'DOI ' + spotlight.doi + ' (doi.org)');
      }
      addLine('From the public Crossref API (no account, no API key), fetched over HTTPS and shown read-only.');
    }

    async function onCheck() {
      if (busy) return;
      setBusy(true);
      status('Drawing a paper from Crossref\u2026', false);
      clearResult();
      try {
        if (!logic || typeof logic.fetchesSpotlight !== 'function') {
          throw new Error('The Crossref module is unavailable.');
        }
        const spotlight = await logic.fetchesSpotlight(
          (env && typeof env.fetch === 'function') ? env.fetch
            : (win && typeof win.fetch === 'function' ? win.fetch.bind(win) : null)
        );
        render(spotlight);
        status('Spotlighted a paper from Crossref.', false, true);
      } catch (error) {
        const friendly = logic && typeof logic.classifiesError === 'function'
          ? logic.classifiesError(error)
          : null;
        status(friendly || 'The research spotlight could not load. Try again in a moment.', true);
      } finally {
        setBusy(false);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Spotlight a paper for a new draw.', false, false);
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

  const api = { attachCrossrefUi: attachCrossrefUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCrossrefUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachCrossrefUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
