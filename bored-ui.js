(function (root) {
  'use strict';

  // Boredom-buster glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view.
  // Mirrors the quotable-ui.js lifecycle: attachBoredomUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.
  // There are no timers and no polling in this card: it acts only when the
  // user taps Check, so it costs zero battery while idle.

  var CARD_ID = 'bored-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Boredom card host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'bored-heading');
    aside.setAttribute('aria-describedby', 'bored-description');

    var heading = doc.createElement('h2');
    heading.id = 'bored-heading';
    heading.textContent = 'Boredom buster';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'bored-description';
    description.textContent = 'A random activity suggestion from the App Brewery free Bored API endpoint (no account, no API key), fetched on Check, directly over HTTPS. Choose an activity type or leave Any category for a random pick. Nothing is saved on your device, online or offline. Suggestions provided by bored-api.appbrewery.com.';
    aside.appendChild(description);

    var form = doc.createElement('form');
    form.id = 'bored-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Check an activity suggestion');

    var typeSelect = doc.createElement('select');
    typeSelect.id = 'bored-type';
    typeSelect.className = 'feed-input';
    typeSelect.setAttribute('aria-label', 'Activity type, or empty for any category');
    var anyOption = doc.createElement('option');
    anyOption.setAttribute('value', '');
    anyOption.textContent = 'Any category';
    typeSelect.appendChild(anyOption);
    var types = ['education', 'recreational', 'social', 'diy', 'charity', 'cooking', 'relaxation', 'music', 'busywork'];
    for (var i = 0; i < types.length; i += 1) {
      var opt = doc.createElement('option');
      opt.setAttribute('value', types[i]);
      opt.textContent = types[i].charAt(0).toUpperCase() + types[i].slice(1);
      typeSelect.appendChild(opt);
    }
    form.appendChild(typeSelect);

    var checkButton = doc.createElement('button');
    checkButton.id = 'bored-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Check for an activity suggestion');
    checkButton.setAttribute('aria-label', 'Check for an activity suggestion');
    form.appendChild(checkButton);

    var clearButton = doc.createElement('button');
    clearButton.id = 'bored-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the activity view');
    clearButton.setAttribute('aria-label', 'Clear the activity view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    var statusLine = doc.createElement('p');
    statusLine.id = 'bored-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    var result = doc.createElement('div');
    result.id = 'bored-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    var anchor = (doc.getElementById('quote-card') || doc.getElementById('fact-card')
      || doc.getElementById('joke-card') || doc.getElementById('advice-card')
      || doc.getElementById('xkcd-card') || doc.getElementById('hijri-card')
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

  function attachBoredomUi(env) {
    var settings = env || {};
    var doc = settings.document;
    if (!doc && typeof document !== 'undefined') doc = document;
    if (!doc) throw new Error('attachBoredomUi requires a document.');
    var win = settings.window || root;
    // An explicitly provided boredomApi always wins, even when it is null:
    // callers must be able to test the unavailable-module path even when the
    // shared global fallback (root.DaymarkBoredom) was loaded earlier.
    var api = Object.prototype.hasOwnProperty.call(settings, 'boredomApi')
      ? settings.boredomApi
      : ((win && win.DaymarkBoredom) || root.DaymarkBoredom || null);
    var now = typeof settings.now === 'function' ? settings.now : function () { return new Date().toISOString(); };
    var fetchImpl = settings.fetch
      || (win && typeof win.fetch === 'function' ? function (input, init) { return win.fetch(input, init); } : null);

    ensureCard(doc);

    var element = function (id) { return doc.getElementById(id); };
    var formEl = element('bored-form');
    var inputEl = element('bored-type');
    var buttonEl = element('bored-check');
    var clearEl = element('bored-clear');
    var statusEl = element('bored-status');
    var resultEl = element('bored-result');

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
      if (record.activityTruncated) note += ' · the activity was shortened to 200 characters';
      if (record.linkTruncated) note += ' · the link was shortened to 200 characters';
      return note;
    }

    function describeMeta(record) {
      var parts = [];
      if (record.type) parts.push('type: ' + record.type);
      if (record.participants) parts.push(record.participants + (record.participants === 1 ? ' participant' : ' participants'));
      if (record.duration) parts.push('about ' + record.duration);
      if (record.kidFriendly === true) parts.push('kid-friendly');
      if (!parts.length) return '';
      return ' (' + parts.join(' · ') + ').';
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesActivity !== 'function') {
        status('The boredom-buster glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      var requested = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      setBusy(true);
      try {
        var record = await api.fetchesActivity(fetchImpl, requested);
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

      var activityLine = doc.createElement('p');
      activityLine.className = 'feed-list-item';
      activityLine.textContent = record.activity;
      resultEl.appendChild(activityLine);

      var metaLine = doc.createElement('p');
      metaLine.className = 'feed-list-item';
      metaLine.textContent = describeMeta(record) || 'A suggestion for any category.';
      resultEl.appendChild(metaLine);

      if (record.link) {
        var linkLine = doc.createElement('p');
        linkLine.className = 'feed-list-item';
        var link = doc.createElement('a');
        link.setAttribute('href', record.link);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('target', '_blank');
        link.textContent = 'More about this activity';
        linkLine.appendChild(link);
        resultEl.appendChild(linkLine);
      }

      var creditLine = doc.createElement('p');
      creditLine.className = 'feed-list-item';
      var credit = doc.createElement('a');
      credit.setAttribute('href', record.siteUrl || 'https://bored-api.appbrewery.com/');
      credit.setAttribute('rel', 'noopener noreferrer');
      credit.setAttribute('target', '_blank');
      credit.textContent = 'Suggestions provided by bored-api.appbrewery.com';
      creditLine.appendChild(credit);
      resultEl.appendChild(creditLine);

      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a new activity suggestion.', false);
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

  var api = { attachBoredomUi: attachBoredomUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkBoredomUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachBoredomUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
