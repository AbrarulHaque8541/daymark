(function (root) {
  'use strict';

  // Next-launch glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view.
  // Mirrors the card-draw-ui.js lifecycle: attachLaunchUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.
  // There are no timers and no polling in this card: it acts only when the
  // user taps Check, so it costs zero battery while idle. The card image
  // loads lazily and never leaks a referrer to the image host.

  var CARD_ID = 'launch-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Launch host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'launch-heading');
    aside.setAttribute('aria-describedby', 'launch-description');

    var heading = doc.createElement('h2');
    heading.id = 'launch-heading';
    heading.textContent = 'Next rocket launch';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'launch-description';
    description.textContent = 'The next upcoming rocket launch from the free public Launch Library 2 API (no account, no API key), fetched on Check, directly over HTTPS, as a short countdown. Nothing is saved on your device, online or offline. Data provided by thespacedevs.com.';
    aside.appendChild(description);

    var actions = doc.createElement('div');
    actions.id = 'launch-actions';

    var checkButton = doc.createElement('button');
    checkButton.id = 'launch-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'button');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Show the next upcoming rocket launch');
    checkButton.setAttribute('aria-label', 'Show the next upcoming rocket launch');
    actions.appendChild(checkButton);

    var clearButton = doc.createElement('button');
    clearButton.id = 'launch-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the launch view');
    clearButton.setAttribute('aria-label', 'Clear the launch view');
    actions.appendChild(clearButton);
    aside.appendChild(actions);

    var statusLine = doc.createElement('p');
    statusLine.id = 'launch-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    var result = doc.createElement('div');
    result.id = 'launch-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    var anchor = (doc.getElementById('card-draw-card') || doc.getElementById('name-stats-card')
      || doc.getElementById('art-card') || doc.getElementById('duck-card')
      || doc.getElementById('bookshelf-card') || doc.getElementById('book-card')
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

  function attachLaunchUi(env) {
    var settings = env || {};
    var doc = settings.document;
    if (!doc && typeof document !== 'undefined') doc = document;
    if (!doc) throw new Error('attachLaunchUi requires a document.');
    var win = settings.window || root;
    // An explicitly provided launchApi always wins, even when it is null:
    // callers must be able to test the unavailable-module path even when the
    // shared global fallback (root.DaymarkLaunch) was loaded earlier.
    var api = Object.prototype.hasOwnProperty.call(settings, 'launchApi')
      ? settings.launchApi
      : ((win && win.DaymarkLaunch) || root.DaymarkLaunch || null);
    var now = typeof settings.now === 'function' ? settings.now : function () { return Date.now(); };
    var fetchImpl = settings.fetch
      || (win && typeof win.fetch === 'function' ? function (input, init) { return win.fetch(input, init); } : null);

    ensureCard(doc);

    var element = function (id) { return doc.getElementById(id); };
    var checkEl = element('launch-check');
    var clearEl = element('launch-clear');
    var statusEl = element('launch-status');
    var resultEl = element('launch-result');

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
      if (record.nameTruncated) notes.push('the launch name was shortened to 120 characters');
      if (record.missionTruncated) notes.push('the mission was shortened to 200 characters');
      if (record.imageTruncated) notes.push('the image link was shortened to 300 characters');
      if (notes.length === 0) return '';
      return ' · ' + notes.join(' and ');
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesLaunch !== 'function') {
        status('The launch glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        var record = await api.fetchesLaunch(fetchImpl);
        render(record);
        status('Updated · nothing saved on this device' + describeTruncation(record), true);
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

      if (record.image) {
        var cardLine = doc.createElement('p');
        cardLine.className = 'feed-list-item';
        var image = doc.createElement('img');
        image.setAttribute('src', record.image);
        image.setAttribute('alt', record.name + ' launch photo');
        image.setAttribute('loading', 'lazy');
        image.setAttribute('referrerpolicy', 'no-referrer');
        image.setAttribute('rel', 'noopener noreferrer');
        cardLine.appendChild(image);
        resultEl.appendChild(cardLine);
      }

      var nameLine = doc.createElement('p');
      nameLine.className = 'feed-list-item';
      nameLine.textContent = record.name;
      resultEl.appendChild(nameLine);

      var countdownMs = record.netMs;
      var nowMs = now();
      var countdown = (typeof api.describesCountdown === 'function')
        ? api.describesCountdown(countdownMs, nowMs)
        : '';
      var detailParts = [];
      if (countdown) detailParts.push(countdown);
      detailParts.push('launches ' + record.net + ' UTC');
      var detailLine = doc.createElement('p');
      detailLine.className = 'feed-list-item';
      detailLine.textContent = detailParts.join(' · ');
      resultEl.appendChild(detailLine);

      var facts = [];
      if (record.lsp) facts.push(record.lsp);
      if (record.mission) facts.push(record.mission);
      if (record.pad) facts.push(record.pad);
      if (record.location) facts.push(record.location);
      facts.push('status: ' + record.status);
      if (facts.length > 0) {
        var factLine = doc.createElement('p');
        factLine.className = 'feed-list-item';
        factLine.textContent = facts.join(' · ');
        resultEl.appendChild(factLine);
      }

      var creditLine = doc.createElement('p');
      creditLine.className = 'feed-list-item';
      var credit = doc.createElement('a');
      credit.setAttribute('href', record.siteUrl || 'https://thespacedevs.com/llapi/');
      credit.setAttribute('rel', 'noopener noreferrer');
      credit.setAttribute('target', '_blank');
      credit.textContent = 'Data provided by thespacedevs.com';
      creditLine.appendChild(credit);
      resultEl.appendChild(creditLine);

      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for the next launch.', false);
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

  var api = { attachLaunchUi: attachLaunchUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkLaunchUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachLaunchUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
