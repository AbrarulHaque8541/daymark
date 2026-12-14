(function (root) {
  'use strict';

  // Quick-translator glance UI wiring for the web prototype, fed by the
  // public MyMemory translation memory API. A deliberately stateless
  // card: nothing is saved on this device, so there is no storage key,
  // no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in
  // index.html, so index.html keeps its minimal, guard-friendly surface.
  // Mirrors the crossref-ui.js lifecycle: attachTranslateUi(env) is
  // fully injectable for unit tests, with an internal busy-guard.

  const CARD_ID = 'translate-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Translate card host is unavailable.');

    const logic = (typeof require === 'function')
      ? require('./translate-logic.js')
      : (root.DaymarkTranslate || null);
    const pairs = (logic && Array.isArray(logic.langPairs)) ? logic.langPairs : [];

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'translate-heading');
    aside.setAttribute('aria-describedby', 'translate-description');

    const heading = doc.createElement('h2');
    heading.id = 'translate-heading';
    heading.textContent = 'Quick translator';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'translate-description';
    description.textContent = 'Translate a short phrase between curated language pairs with the public MyMemory translation memory (no account, no API key). Fetched on demand, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'translate-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Translate a short phrase');

    const sourceInput = doc.createElement('input');
    sourceInput.id = 'translate-source';
    sourceInput.className = 'briefing-input';
    sourceInput.setAttribute('type', 'text');
    sourceInput.setAttribute('maxlength', '300');
    sourceInput.setAttribute('placeholder', 'Type a phrase to translate');
    sourceInput.setAttribute('aria-label', 'Phrase to translate');
    sourceInput.setAttribute('autocomplete', 'off');
    form.appendChild(sourceInput);

    const pairSelect = doc.createElement('select');
    pairSelect.id = 'translate-pair';
    pairSelect.className = 'briefing-input';
    pairSelect.setAttribute('aria-label', 'Language pair');
    for (let i = 0; i < pairs.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', String(i));
      option.textContent = pairs[i].label;
      if (i === 0) option.setAttribute('selected', 'selected');
      pairSelect.appendChild(option);
    }
    form.appendChild(pairSelect);

    const checkButton = doc.createElement('button');
    checkButton.id = 'translate-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Translate';
    checkButton.setAttribute('title', 'Translate the phrase');
    checkButton.setAttribute('aria-label', 'Translate the phrase');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'translate-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the translator view');
    clearButton.setAttribute('aria-label', 'Clear the translator view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'translate-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    statusLine.textContent = 'Type a phrase, pick a language pair, then tap Translate.';
    aside.appendChild(statusLine);

    const resultEl = doc.createElement('div');
    resultEl.id = 'translate-result';
    resultEl.className = 'feed-list';
    resultEl.setAttribute('aria-live', 'polite');
    aside.appendChild(resultEl);

    const anchor = doc.getElementById('crossref-card')
      || doc.getElementById('nobel-card')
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

  function attachTranslateUi(env) {
    if (!env || !env.document) throw new Error('attachTranslateUi requires a document.');
    const doc = env.document;
    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const card = ensureCard(doc);
    const formEl = doc.getElementById('translate-form');
    const sourceEl = doc.getElementById('translate-source');
    const pairEl = doc.getElementById('translate-pair');
    const checkEl = doc.getElementById('translate-check');
    const clearEl = doc.getElementById('translate-clear');
    const statusEl = doc.getElementById('translate-status');
    const resultEl = doc.getElementById('translate-result');

    let busy = false;

    const logic = (typeof require === 'function')
      ? require('./translate-logic.js')
      : (root.DaymarkTranslate || null);

    function status(text, isError) {
      if (!statusEl) return;
      statusEl.textContent = text;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', isError === true);
      }
    }

    function setBusy(next) {
      busy = next;
      if (checkEl) checkEl.disabled = next;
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

    function readSource() {
      const raw = sourceEl && typeof sourceEl.value === 'string' ? sourceEl.value : '';
      if (!logic || typeof logic.validatesSource !== 'function') return raw;
      return logic.validatesSource(raw);
    }

    function readPairIndex() {
      if (!pairEl || typeof pairEl.value !== 'string') return 0;
      const parsed = Number(pairEl.value);
      if (!isFinite(parsed) || Math.floor(parsed) !== parsed || parsed < 0) return 0;
      return parsed;
    }

    function render(source, result) {
      if (!resultEl || !result) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine('Translation');
      addLine(result.translationDisplay.truncated
        ? result.translationDisplay.text + '…'
        : result.translation);
      if (source) {
        addLine('Original: ' + source);
      }
      if (result.matchPresent) {
        addLine('Match quality: ' + String(Math.round(result.match * 100)) + '%');
      }
      addLine('From the public MyMemory translation memory (no account, no API key), fetched over HTTPS and shown read-only. Nothing is saved.');
    }

    async function onCheck() {
      if (busy) return;
      const source = readSource();
      if (source === null) {
        status('Please enter a phrase of 1 to 300 readable characters to translate.', true);
        return;
      }
      setBusy(true);
      status('Translating with MyMemory…', false);
      clearResult();
      try {
        if (!logic || typeof logic.fetchesTranslation !== 'function') {
          throw new Error('The translate module is unavailable.');
        }
        const pairIndex = readPairIndex();
        const result = await logic.fetchesTranslation(
          (env && typeof env.fetch === 'function') ? env.fetch
            : (win && typeof win.fetch === 'function' ? win.fetch.bind(win) : null),
          source,
          pairIndex
        );
        render(source, result);
        status('Translated with MyMemory.', false);
      } catch (error) {
        const friendly = logic && typeof logic.classifiesError === 'function'
          ? logic.classifiesError(error)
          : null;
        status(friendly || 'The translator could not load. Try again in a moment.', true);
      } finally {
        setBusy(false);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      if (sourceEl) sourceEl.value = '';
      status('Cleared. Type a phrase and tap Translate.', false);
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

  const api = { attachTranslateUi: attachTranslateUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkTranslateUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachTranslateUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
