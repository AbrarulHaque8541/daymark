(function (root) {
  'use strict';

  // Synonym finder glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // swapi-ui.js lifecycle: attachSynonymUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'synonym-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Synonym finder card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'synonym-heading');
    aside.setAttribute('aria-describedby', 'synonym-description');

    const heading = doc.createElement('h2');
    heading.id = 'synonym-heading';
    heading.textContent = 'Synonym finder';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'synonym-description';
    description.textContent = 'Type one word and get synonyms, from the public Datamuse open API (no account, no API key). The list is fetched on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'synonym-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Find synonyms for a word');

    const wordInput = doc.createElement('input');
    wordInput.id = 'synonym-word';
    wordInput.className = 'briefing-input';
    wordInput.setAttribute('type', 'text');
    wordInput.setAttribute('maxlength', '40');
    wordInput.setAttribute('autocomplete', 'off');
    wordInput.setAttribute('spellcheck', 'false');
    wordInput.setAttribute('placeholder', 'one word, letters only');
    wordInput.setAttribute('aria-label', 'Word to find synonyms for');
    form.appendChild(wordInput);

    const findButton = doc.createElement('button');
    findButton.id = 'synonym-find';
    findButton.className = 'button button-primary';
    findButton.setAttribute('type', 'submit');
    findButton.textContent = 'Find synonyms';
    findButton.setAttribute('title', 'Find synonyms for the typed word');
    findButton.setAttribute('aria-label', 'Find synonyms for the typed word');
    form.appendChild(findButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'synonym-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the synonym finder view');
    clearButton.setAttribute('aria-label', 'Clear the synonym finder view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'synonym-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'synonym-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('swapi-card') || doc.getElementById('ghibli-card')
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

  function attachSynonymUi(env) {
    if (!env || !env.document) throw new Error('attachSynonymUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.synonymApi || win.DaymarkSynonym || root.DaymarkSynonym || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('synonym-form');
    const wordEl = element('synonym-word');
    const findEl = element('synonym-find');
    const clearEl = element('synonym-clear');
    const statusEl = element('synonym-status');
    const resultEl = element('synonym-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (findEl) {
        findEl.disabled = isBusy;
        if (findEl.classList && typeof findEl.classList.toggle === 'function') findEl.classList.toggle('is-busy', isBusy);
        findEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
      if (wordEl) wordEl.disabled = isBusy;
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

    async function onFind() {
      if (busy) return;
      if (!api || typeof api.fetchesSynonyms !== 'function') {
        status('The synonym finder glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the synonym list: fetch is unavailable in this browser.');
        return;
      }
      const typed = wordEl && typeof wordEl.value === 'string' ? wordEl.value : '';
      const word = typeof api.normalizesWord === 'function' ? api.normalizesWord(typed) : typed.trim().toLowerCase();
      if (!word) {
        status('Enter a single word made of letters (up to 40 characters).', false);
        clearResult();
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesSynonyms(fetchImpl, typed);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the synonym list: ' + message, false);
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

    function render(result) {
      if (!resultEl || !result) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine('Synonyms for ' + result.word + ': ' + String(result.count)
        + (result.count === 1 ? ' match found.' : ' matches found.'));
      if (!result.count) {
        addLine('No synonyms were listed for this word.');
      }
      let maxScore = 1;
      for (let j = 0; j < result.shown; j += 1) {
        if (result.synonyms[j].score > maxScore) maxScore = result.synonyms[j].score;
      }
      for (let i = 0; i < result.shown; i += 1) {
        const entry = result.synonyms[i];
        const syllables = entry.numSyllables === null
          ? ''
          : ' · ' + String(entry.numSyllables) + (entry.numSyllables === 1 ? ' syllable' : ' syllables');
        const line = addLine(entry.word + ' (relevance score ' + String(entry.score) + syllables + ')');
        if (line && line.classList && typeof line.classList.add === 'function') {
          line.classList.add('is-score');
          const pct = Math.round((entry.score / maxScore) * 100);
          line.style.setProperty('--synonym-score', String(pct) + '%');
        }
      }
      if (result.count > result.shown) {
        addLine('Showing the top ' + String(result.shown) + ' of ' + String(result.count) + ' matches.');
      }
      if (result.anyWordTruncated) addLine('Some synonyms were shortened to fit this card.');
      if (api.endpoint) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', 'https://www.datamuse.com/api/');
        link.textContent = 'Synonym data from the public Datamuse API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Type another word and tap Find synonyms.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onFind();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (findEl) findEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onFind: onFind,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachSynonymUi: attachSynonymUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkSynonymUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachSynonymUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
