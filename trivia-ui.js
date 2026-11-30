(function (root) {
  'use strict';

  // Trivia glance UI wiring for the web prototype. A deliberately stateless
  // card: nothing is saved on this device, so there is no storage key, no
  // boot-time storage reads, and Clear only empties the view. The card
  // markup is injected here instead of being hand-placed in index.html, so
  // index.html keeps its minimal, guard-friendly surface. Mirrors the
  // qibla-ui.js lifecycle: attachTriviaUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'trivia-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Trivia card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'trivia-heading');
    aside.setAttribute('aria-describedby', 'trivia-description');

    const heading = doc.createElement('h2');
    heading.id = 'trivia-heading';
    heading.textContent = 'Trivia question';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'trivia-description';
    description.textContent = 'One trivia question at a time from the public Open Trivia DB open API (opentdb.com, no account, no API key) is fetched on Check, directly over HTTPS. Pick a category, then tap Check. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'trivia-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Check a trivia question');

    const categorySelect = doc.createElement('select');
    categorySelect.id = 'trivia-category';
    categorySelect.setAttribute('aria-label', 'Trivia category');
    const categories = typeof doc.__triviaCategories === 'function'
      ? doc.__triviaCategories()
      : [];
    for (let i = 0; i < categories.length; i += 1) {
      const option = doc.createElement('option');
      option.value = categories[i].name;
      option.textContent = categories[i].name;
      categorySelect.appendChild(option);
    }
    form.appendChild(categorySelect);

    const difficultySelect = doc.createElement('select');
    difficultySelect.id = 'trivia-difficulty';
    difficultySelect.setAttribute('aria-label', 'Trivia difficulty');
    for (let i = 0; i < 4; i += 1) {
      const option = doc.createElement('option');
      option.value = ['', 'easy', 'medium', 'hard'][i];
      option.textContent = ['Any difficulty', 'Easy', 'Medium', 'Hard'][i];
      difficultySelect.appendChild(option);
    }
    form.appendChild(difficultySelect);

    const checkButton = doc.createElement('button');
    checkButton.id = 'trivia-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Check a trivia question');
    checkButton.setAttribute('aria-label', 'Check a trivia question');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'trivia-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the trivia view');
    clearButton.setAttribute('aria-label', 'Clear the trivia view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'trivia-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'trivia-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('qibla-card') || doc.getElementById('hijri-card')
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

  function attachTriviaUi(env) {
    if (!env || !env.document) throw new Error('attachTriviaUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.triviaApi || win.DaymarkTrivia || root.DaymarkTrivia || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);
    if (typeof doc.__triviaCategories !== 'function') {
      doc.__triviaCategories = (api && typeof api.categories === 'function') ? api.categories : () => [];
    }
    if (card && typeof card.__triviaCategoriesFilled === 'undefined') {
      const categorySelect = doc.getElementById('trivia-category');
      const categories = doc.__triviaCategories();
      if (categorySelect && categories.length) {
        for (let i = 0; i < categories.length; i += 1) {
          const option = doc.createElement('option');
          option.value = categories[i].name;
          option.textContent = categories[i].name;
          categorySelect.appendChild(option);
        }
        card.__triviaCategoriesFilled = true;
      }
    }

    const element = (id) => doc.getElementById(id);
    const formEl = element('trivia-form');
    const categoryEl = element('trivia-category');
    const difficultyEl = element('trivia-difficulty');
    const buttonEl = element('trivia-check');
    const clearEl = element('trivia-clear');
    const statusEl = element('trivia-status');
    const resultEl = element('trivia-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (buttonEl) {
        buttonEl.disabled = isBusy;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') buttonEl.classList.toggle('is-busy', isBusy);
        buttonEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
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

    function selectedCategory() {
      const value = categoryEl && typeof categoryEl.value === 'string' ? categoryEl.value : '';
      const resolved = api && typeof api.normalizesCategory === 'function'
        ? api.normalizesCategory(value)
        : null;
      if (!resolved) {
        status('That category is not in the list. Pick one of the offered categories.');
        return null;
      }
      return resolved;
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesTrivia !== 'function') {
        status('The trivia glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      const category = selectedCategory();
      if (!category) return;
      const difficulty = difficultyEl && typeof difficultyEl.value === 'string'
        ? difficultyEl.value
        : '';
      setBusy(true);
      try {
        const record = await api.fetchesTrivia(fetchImpl, category.id, difficulty);
        render(record, category);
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

    function render(record, category) {
      if (!resultEl || !record) return;
      clearResult();
      const lines = [];
      const shownCategory = record.category || (category ? category.name : '');
      if (shownCategory) {
        lines.push('Category: ' + shownCategory + ' (' + record.difficulty + ')');
      }
      if (record.question) lines.push('Question: ' + record.question);
      if (record.wrongAnswers && record.wrongAnswers.length) {
        lines.push('Wrong options: ' + record.wrongAnswers.join(' · '));
      }
      if (record.answer) lines.push('Answer: ' + record.answer);
      if (record.questionTruncated || record.answerTruncated || record.wrongTruncated) {
        lines.push('Some text was shortened to fit this card.');
      }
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
      status('Cleared. Pick a category and tap Check for a trivia question.', false);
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
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachTriviaUi: attachTriviaUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkTriviaUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachTriviaUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
