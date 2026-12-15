(function (root) {
  'use strict';

  // Means-like word explorer glance UI wiring for the web prototype. A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being hand-placed
  // in index.html, so index.html keeps its minimal, guard-friendly surface.
  // Mirrors the rhyme-ui.js lifecycle: attachMeansLikeUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'means-like-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Word explorer card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'means-like-heading');
    aside.setAttribute('aria-describedby', 'means-like-description');

    const heading = doc.createElement('h2');
    heading.id = 'means-like-heading';
    heading.textContent = 'Word explorer';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'means-like-description';
    description.textContent = 'Type one word and get words with similar meanings, from the public Datamuse open API (no account, no API key). The list is fetched on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'means-like-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Find words with similar meanings');

    const wordInput = doc.createElement('input');
    wordInput.id = 'means-like-word';
    wordInput.className = 'briefing-input';
    wordInput.setAttribute('type', 'text');
    wordInput.setAttribute('maxlength', '40');
    wordInput.setAttribute('autocomplete', 'off');
    wordInput.setAttribute('spellcheck', 'false');
    wordInput.setAttribute('placeholder', 'one word, letters only');
    wordInput.setAttribute('aria-label', 'Word to explore');
    form.appendChild(wordInput);

    const findButton = doc.createElement('button');
    findButton.id = 'means-like-find';
    findButton.className = 'button button-primary';
    findButton.setAttribute('type', 'submit');
    findButton.textContent = 'Explore word';
    form.appendChild(findButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'means-like-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'means-like-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Type a word and tap Explore word. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'means-like-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const rhyme = typeof doc.getElementById === 'function' ? doc.getElementById('rhyme-card') : null;
      if (rhyme && rhyme.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, rhyme.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachMeansLikeUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onFind() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.meansLikeApi || (typeof root.DaymarkMeansLike !== 'undefined' ? root.DaymarkMeansLike : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const wordEl = element('means-like-word');
    const findEl = element('means-like-find');
    const clearEl = element('means-like-clear');
    const formEl = element('means-like-form');
    const statusEl = element('means-like-status');
    const resultEl = element('means-like-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (findEl) {
        findEl.disabled = busy;
        if (findEl.classList && typeof findEl.classList.toggle === 'function') findEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (wordEl) wordEl.disabled = busy;
    }

    function status(message, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message || '';
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-success', !!isSuccess);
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
      if (!api || typeof api.fetchesMeansLike !== 'function') {
        status('The word explorer glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the word list: fetch is unavailable in this browser.');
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
        const result = await api.fetchesMeansLike(fetchImpl, typed);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the word list: ' + message, false);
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
      addLine('Words like ' + result.word + ': ' + String(result.count)
        + (result.count === 1 ? ' match found.' : ' matches found.'));
      if (!result.count) {
        addLine('No similar words were listed for this word.');
      }
      for (let i = 0; i < result.shown; i += 1) {
        const entry = result.words[i];
        const tags = entry.tags && entry.tags.length
          ? ' · ' + entry.tags.slice(0, 3).join(', ')
          : '';
        addLine(entry.word + ' (relevance score ' + String(entry.score) + tags + ')');
      }
      if (result.count > result.shown) {
        addLine('Showing the top ' + String(result.shown) + ' of ' + String(result.count) + ' matches.');
      }
      if (result.anyWordTruncated) addLine('Some matching words were shortened to fit this card.');
      if (api.endpoint) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', 'https://www.datamuse.com/api/');
        link.textContent = 'Word data from the public Datamuse API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Type another word and tap Explore word.', false);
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

  const api = { attachMeansLikeUi: attachMeansLikeUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMeansLikeUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachMeansLikeUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
