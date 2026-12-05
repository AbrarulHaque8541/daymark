(function (root) {
  'use strict';

  // Duck-break glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view.
  // Mirrors the puppy-ui.js lifecycle: attachDuckUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.
  // There are no timers and no polling in this card: it acts only when the
  // user taps Check, so it costs zero battery while idle. The photo loads
  // lazily and never leaks a referrer to the image host.
  // Image load failures replace the photo with a short accessible note.

  var CARD_ID = 'duck-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Duck card host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'duck-heading');
    aside.setAttribute('aria-describedby', 'duck-description');

    var heading = doc.createElement('h2');
    heading.id = 'duck-heading';
    heading.textContent = 'Duck break';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'duck-description';
    description.textContent = 'One random duck photo from the free public random-d.uk API (no account, no API key), fetched on Check, directly over HTTPS, for a quick de-stress break. Nothing is saved on your device, online or offline. Photos provided by random-d.uk.';
    aside.appendChild(description);

    var actions = doc.createElement('div');
    actions.id = 'duck-actions';

    var checkButton = doc.createElement('button');
    checkButton.id = 'duck-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'button');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Show a random duck photo');
    checkButton.setAttribute('aria-label', 'Show a random duck photo');
    actions.appendChild(checkButton);

    var clearButton = doc.createElement('button');
    clearButton.id = 'duck-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the duck view');
    clearButton.setAttribute('aria-label', 'Clear the duck view');
    actions.appendChild(clearButton);
    aside.appendChild(actions);

    var statusLine = doc.createElement('p');
    statusLine.id = 'duck-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    var result = doc.createElement('div');
    result.id = 'duck-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    var anchor = (doc.getElementById('book-card') || doc.getElementById('puppy-card')
      || doc.getElementById('bored-card') || doc.getElementById('quote-card')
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

  function attachDuckUi(env) {
    var settings = env || {};
    var doc = settings.document;
    if (!doc && typeof document !== 'undefined') doc = document;
    if (!doc) throw new Error('attachDuckUi requires a document.');
    var win = settings.window || root;
    var api = Object.prototype.hasOwnProperty.call(settings, 'duckApi')
      ? settings.duckApi
      : ((win && win.DaymarkDuck) || root.DaymarkDuck || null);
    var now = typeof settings.now === 'function' ? settings.now : function () { return new Date().toISOString(); };
    var fetchImpl = settings.fetch
      || (win && typeof win.fetch === 'function' ? function (input, init) { return win.fetch(input, init); } : null);

    ensureCard(doc);

    var element = function (id) { return doc.getElementById(id); };
    var checkEl = element('duck-check');
    var clearEl = element('duck-clear');
    var statusEl = element('duck-status');
    var resultEl = element('duck-result');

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
      var notes = [];
      if (record.upgradedToHttps) notes.push('the photo link was upgraded from http to https');
      if (record.imageTruncated) notes.push('the photo link was shortened to 300 characters');
      if (notes.length === 0) return '';
      return ' · ' + notes.join(' and ');
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesDuck !== 'function') {
        status('The duck-break glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        var record = await api.fetchesDuck(fetchImpl);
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
        image.setAttribute('alt', 'A random duck photo from the random-d.uk API');
        image.setAttribute('loading', 'lazy');
        image.setAttribute('referrerpolicy', 'no-referrer');
        image.setAttribute('rel', 'noopener noreferrer');
        image.addEventListener('error', function () {
          if (photoLine && photoLine.parentNode) {
            var note = doc.createElement('span');
            note.textContent = 'Photo could not be displayed.';
            note.setAttribute('role', 'note');
            photoLine.textContent = '';
            photoLine.appendChild(note);
          }
        });
        photoLine.appendChild(image);
        resultEl.appendChild(photoLine);
      }

      var creditLine = doc.createElement('p');
      creditLine.className = 'feed-list-item';
      var credit = doc.createElement('a');
      credit.setAttribute('href', record.siteUrl || 'https://random-d.uk/');
      credit.setAttribute('rel', 'noopener noreferrer');
      credit.setAttribute('target', '_blank');
      credit.textContent = 'Photos provided by random-d.uk';
      creditLine.appendChild(credit);
      resultEl.appendChild(creditLine);

      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a new duck photo.', false);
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

  var api = { attachDuckUi: attachDuckUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDuckUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachDuckUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
