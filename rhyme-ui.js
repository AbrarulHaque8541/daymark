(function (root) {
  'use strict';

  // Rhyme finder glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html,
  // so index.html keeps its minimal, guard-friendly surface. Mirrors the
  // swapi-ui.js lifecycle: attachRhymeUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'rhyme-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Rhyme finder card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'rhyme-heading');
    aside.setAttribute('aria-describedby', 'rhyme-description');

    const heading = doc.createElement('h2');
    heading.id = 'rhyme-heading';
    heading.textContent = 'Rhyme finder';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'rhyme-description';
    description.textContent = 'Type one word and get rhyming words, from the public Datamuse open API (no account, no API key). The list is fetched on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'rhyme-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Find rhymes for a word');

    const wordInput = doc.createElement('input');
    wordInput.id = 'rhyme-word';
    wordInput.className = 'briefing-input';
    wordInput.setAttribute('type', 'text');
    wordInput.setAttribute('maxlength', '40');
    wordInput.setAttribute('autocomplete', 'off');
    wordInput.setAttribute('spellcheck', 'false');
    wordInput.setAttribute('placeholder', 'one word, letters only');
    wordInput.setAttribute('aria-label', 'Word to find rhymes for');
    form.appendChild(wordInput);

    const findButton = doc.createElement('button');
    findButton.id = 'rhyme-find';
    findButton.className = 'button button-primary';
    findButton.setAttribute('type', 'submit');
    findButton.textContent = 'Find rhymes';
    findButton.setAttribute('title', 'Find rhymes for the typed word');
    findButton.setAttribute('aria-label', 'Find rhymes for the typed word');
    form.appendChild(findButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'rhyme-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the rhyme finder view');
    clearButton.setAttribute('aria-label', 'Clear the rhyme finder view');
    form.appendChild(clearButton);

    const sampleButton = doc.createElement('button');
    sampleButton.id = 'rhyme-sample';
    sampleButton.className = 'button button-quiet';
    sampleButton.setAttribute('type', 'button');
    sampleButton.textContent = 'Try sample';
    sampleButton.setAttribute('title', 'Fill a sample word (time)');
    sampleButton.setAttribute('aria-label', 'Try sample word time');
    form.appendChild(sampleButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'rhyme-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'rhyme-result';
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

  function attachRhymeUi(env) {
    if (!env || !env.document) throw new Error('attachRhymeUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.rhymeApi || win.DaymarkRhyme || root.DaymarkRhyme || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('rhyme-form');
    const wordEl = element('rhyme-word');
    const findEl = element('rhyme-find');
    const clearEl = element('rhyme-clear');
    const sampleEl = element('rhyme-sample');
    const statusEl = element('rhyme-status');
    const resultEl = element('rhyme-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (findEl) {
        findEl.disabled = isBusy;
        if (findEl.classList && typeof findEl.classList.toggle === 'function') findEl.classList.toggle('is-busy', isBusy);
        findEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
      if (wordEl) wordEl.disabled = isBusy;
      if (sampleEl) sampleEl.disabled = isBusy;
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
      if (!api || typeof api.fetchesRhymes !== 'function') {
        status('The rhyme finder glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the rhyme list: fetch is unavailable in this browser.');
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
        const result = await api.fetchesRhymes(fetchImpl, typed);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the rhyme list: ' + message, false);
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
      addLine('Rhymes for ' + result.word + ': ' + String(result.count)
        + (result.count === 1 ? ' match found.' : ' matches found.'));
      if (!result.count) {
        addLine('No rhymes were listed for this word.');
      }
      let maxScore = 1;
      for (let j = 0; j < result.shown; j += 1) {
        if (result.rhymes[j].score > maxScore) maxScore = result.rhymes[j].score;
      }
      for (let i = 0; i < result.shown; i += 1) {
        const entry = result.rhymes[i];
        const syllables = entry.numSyllables === null
          ? ''
          : ' · ' + String(entry.numSyllables) + (entry.numSyllables === 1 ? ' syllable' : ' syllables');
        const line = addLine(entry.word + ' (relevance score ' + String(entry.score) + syllables + ')');
        if (line && line.classList && typeof line.classList.add === 'function') {
          line.classList.add('is-score');
          const pct = Math.round((entry.score / maxScore) * 100);
          line.style.setProperty('--rhyme-score', String(pct) + '%');
        }
      }
      if (result.count > result.shown) {
        addLine('Showing the top ' + String(result.shown) + ' of ' + String(result.count) + ' matches.');
      }
      if (result.anyWordTruncated) addLine('Some rhyming words were shortened to fit this card.');
      if (api.endpoint) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', 'https://www.datamuse.com/api/');
        link.textContent = 'Rhyme data from the public Datamuse API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      if (wordEl) wordEl.value = '';
      clearResult();
      status('Cleared. Type another word and tap Find rhymes.', false);
    }

    function onSample() {
      if (busy) return;
      if (wordEl) {
        wordEl.value = 'time';
        if (typeof wordEl.focus === 'function') wordEl.focus();
      }
      status('Sample word filled. Tap Find rhymes.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onFind();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    function onSampleClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onSample();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (findEl) findEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);
    if (sampleEl) sampleEl.addEventListener('click', onSampleClick);

    return {
      onFind: onFind,
      onClear: onClear,
      onSample: onSample,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachRhymeUi: attachRhymeUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkRhymeUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachRhymeUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
