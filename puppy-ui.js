(function (root) {
  'use strict';

  // Puppy-break glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view.
  // Mirrors the bored-ui.js lifecycle: attachPuppyUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.
  // There are no timers and no polling in this card: it acts only when the
  // user taps Check, so it costs zero battery while idle. The photo loads
  // lazily and never leaks a referrer to the image host.

  var CARD_ID = 'puppy-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Puppy card host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'puppy-heading');
    aside.setAttribute('aria-describedby', 'puppy-description');

    var heading = doc.createElement('h2');
    heading.id = 'puppy-heading';
    heading.textContent = 'Puppy break';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'puppy-description';
    description.textContent = 'One random dog photo from the free public Dog CEO API (no account, no API key), fetched on Check, directly over HTTPS, for a quick de-stress break. Nothing is saved on your device, online or offline. Photos provided by dog.ceo.';
    aside.appendChild(description);

    var actions = doc.createElement('div');
    actions.id = 'puppy-actions';

    var checkButton = doc.createElement('button');
    checkButton.id = 'puppy-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'button');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Show a random dog photo');
    checkButton.setAttribute('aria-label', 'Show a random dog photo');
    actions.appendChild(checkButton);

    var clearButton = doc.createElement('button');
    clearButton.id = 'puppy-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the puppy view');
    clearButton.setAttribute('aria-label', 'Clear the puppy view');
    actions.appendChild(clearButton);
    aside.appendChild(actions);

    var statusLine = doc.createElement('p');
    statusLine.id = 'puppy-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    var result = doc.createElement('div');
    result.id = 'puppy-result';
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

  function attachPuppyUi(env) {
    var settings = env || {};
    var doc = settings.document;
    if (!doc && typeof document !== 'undefined') doc = document;
    if (!doc) throw new Error('attachPuppyUi requires a document.');
    var win = settings.window || root;
    // An explicitly provided puppyApi always wins, even when it is null:
    // callers must be able to test the unavailable-module path even when the
    // shared global fallback (root.DaymarkPuppy) was loaded earlier.
    var api = Object.prototype.hasOwnProperty.call(settings, 'puppyApi')
      ? settings.puppyApi
      : ((win && win.DaymarkPuppy) || root.DaymarkPuppy || null);
    var now = typeof settings.now === 'function' ? settings.now : function () { return new Date().toISOString(); };
    var fetchImpl = settings.fetch
      || (win && typeof win.fetch === 'function' ? function (input, init) { return win.fetch(input, init); } : null);

    ensureCard(doc);

    var element = function (id) { return doc.getElementById(id); };
    var checkEl = element('puppy-check');
    var clearEl = element('puppy-clear');
    var statusEl = element('puppy-status');
    var resultEl = element('puppy-result');

    var busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (checkEl) {
        checkEl.disabled = isBusy;
        if (checkEl.classList && typeof checkEl.classList.toggle === 'function') checkEl.classList.toggle('is-busy', isBusy);
        checkEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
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
      if (record.imageTruncated) return ' · the photo link was shortened to 300 characters';
      return '';
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesPuppy !== 'function') {
        status('The puppy-break glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        var record = await api.fetchesPuppy(fetchImpl);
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

      var photoLine = doc.createElement('p');
      photoLine.className = 'feed-list-item';
      if (doc.createElement && typeof doc.createElement === 'function') {
        var image = doc.createElement('img');
        image.setAttribute('src', record.image);
        image.setAttribute('alt', 'A random dog photo from the Dog CEO API');
        image.setAttribute('loading', 'lazy');
        image.setAttribute('referrerpolicy', 'no-referrer');
        image.setAttribute('rel', 'noopener noreferrer');
        photoLine.appendChild(image);
        resultEl.appendChild(photoLine);
      }

      var creditLine = doc.createElement('p');
      creditLine.className = 'feed-list-item';
      var credit = doc.createElement('a');
      credit.setAttribute('href', record.siteUrl || 'https://dog.ceo/dog-api/');
      credit.setAttribute('rel', 'noopener noreferrer');
      credit.setAttribute('target', '_blank');
      credit.textContent = 'Photos provided by dog.ceo';
      creditLine.appendChild(credit);
      resultEl.appendChild(creditLine);

      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a new dog photo.', false);
    }

    function onCheckClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCheck();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (checkEl) checkEl.addEventListener('click', onCheckClick);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach: function () {
        setBusy(false);
      }
    };
  }

  var api = { attachPuppyUi: attachPuppyUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkPuppyUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachPuppyUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
