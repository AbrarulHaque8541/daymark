(function (root) {
  'use strict';

  // Word-of-the-day glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view.
  // Mirrors the bored-ui.js lifecycle: attachWordUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.
  // There are no timers and no polling in this card: it acts only when the
  // user taps Check, so it costs zero battery while idle.

  var CARD_ID = 'word-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Word card host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'word-heading');
    aside.setAttribute('aria-describedby', 'word-description');

    var heading = doc.createElement('h2');
    heading.id = 'word-heading';
    heading.textContent = 'Word of the day';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'word-description';
    description.textContent = 'One word and its meaning from the free public Free Dictionary API (no account, no API key), fetched on Check, directly over HTTPS. Leave the lookup empty for the word of the day, or type any word to see its definition. Nothing is saved on your device, online or offline. Definitions provided by dictionaryapi.dev.';
    aside.appendChild(description);

    var form = doc.createElement('form');
    form.id = 'word-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Look up a word');

    var wordInput = doc.createElement('input');
    wordInput.id = 'word-lookup';
    wordInput.className = 'feed-input';
    wordInput.setAttribute('type', 'text');
    wordInput.setAttribute('maxlength', '40');
    wordInput.setAttribute('placeholder', 'Word of the day (optional)');
    wordInput.setAttribute('aria-label', 'A word to look up, or empty for the word of the day');
    form.appendChild(wordInput);

    var checkButton = doc.createElement('button');
    checkButton.id = 'word-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Check the word of the day');
    checkButton.setAttribute('aria-label', 'Check the word of the day');
    form.appendChild(checkButton);

    var clearButton = doc.createElement('button');
    clearButton.id = 'word-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the word view');
    clearButton.setAttribute('aria-label', 'Clear the word view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    var statusLine = doc.createElement('p');
    statusLine.id = 'word-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    var result = doc.createElement('div');
    result.id = 'word-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    var anchor = (doc.getElementById('bored-card') || doc.getElementById('quote-card')
      || doc.getElementById('fact-card') || doc.getElementById('joke-card')
      || doc.getElementById('advice-card') || doc.getElementById('xkcd-card')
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

  function attachWordUi(env) {
    var settings = env || {};
    var doc = settings.document;
    if (!doc && typeof document !== 'undefined') doc = document;
    if (!doc) throw new Error('attachWordUi requires a document.');
    var win = settings.window || root;
    // An explicitly provided wordApi always wins, even when it is null:
    // callers must be able to test the unavailable-module path even when the
    // shared global fallback (root.DaymarkWord) was loaded earlier.
    var api = Object.prototype.hasOwnProperty.call(settings, 'wordApi')
      ? settings.wordApi
      : ((win && win.DaymarkWord) || root.DaymarkWord || null);
    var now = typeof settings.now === 'function' ? settings.now : function () { return new Date().toISOString(); };
    var fetchImpl = settings.fetch
      || (win && typeof win.fetch === 'function' ? function (input, init) { return win.fetch(input, init); } : null);

    ensureCard(doc);

    var element = function (id) { return doc.getElementById(id); };
    var formEl = element('word-form');
    var inputEl = element('word-lookup');
    var buttonEl = element('word-check');
    var clearEl = element('word-clear');
    var statusEl = element('word-status');
    var resultEl = element('word-result');

    var busy = false;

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

    function describeTruncation(record) {
      if (!record) return '';
      var note = '';
      if (record.definitionTruncated) note += ' · the definition was shortened to 400 characters';
      if (record.exampleTruncated) note += ' · the example was shortened to 200 characters';
      return note;
    }

    function describeMeta(record) {
      var parts = [];
      if (record.partOfSpeech) parts.push(record.partOfSpeech);
      if (record.phonetic) parts.push(record.phonetic);
      if (!parts.length) return '';
      return ' (' + parts.join(' · ') + ')';
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesWord !== 'function') {
        status('The word-of-the-day glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      var requested = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      setBusy(true);
      try {
        var record = await api.fetchesWord(fetchImpl, requested);
        render(record);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device'
          + describeTruncation(record), true);
      } catch (error) {
        var message = error && error.message ? error.message : 'unknown error';
        var friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not check: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function render(record) {
      if (!resultEl || !record) return;
      clearResult();

      var wordLine = doc.createElement('p');
      wordLine.className = 'feed-list-item';
      wordLine.textContent = record.word + describeMeta(record);
      resultEl.appendChild(wordLine);

      var definitionLine = doc.createElement('p');
      definitionLine.className = 'feed-list-item';
      definitionLine.textContent = record.definition;
      resultEl.appendChild(definitionLine);

      if (record.example) {
        var exampleLine = doc.createElement('p');
        exampleLine.className = 'feed-list-item';
        exampleLine.textContent = 'Example: ' + record.example;
        resultEl.appendChild(exampleLine);
      }

      if (record.sourceUrl) {
        var sourceLine = doc.createElement('p');
        sourceLine.className = 'feed-list-item';
        var sourceLink = doc.createElement('a');
        sourceLink.setAttribute('href', record.sourceUrl);
        sourceLink.setAttribute('rel', 'noopener noreferrer');
        sourceLink.setAttribute('target', '_blank');
        sourceLink.textContent = 'Source entry';
        sourceLine.appendChild(sourceLink);
        resultEl.appendChild(sourceLine);
      }

      var creditLine = doc.createElement('p');
      creditLine.className = 'feed-list-item';
      var credit = doc.createElement('a');
      credit.setAttribute('href', record.siteUrl || 'https://dictionaryapi.dev/');
      credit.setAttribute('rel', 'noopener noreferrer');
      credit.setAttribute('target', '_blank');
      credit.textContent = 'Definitions provided by dictionaryapi.dev';
      creditLine.appendChild(credit);
      resultEl.appendChild(creditLine);

      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for the word of the day.', false);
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
      detach: function () {
        setBusy(false);
      }
    };
  }

  var api = { attachWordUi: attachWordUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkWordUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachWordUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
