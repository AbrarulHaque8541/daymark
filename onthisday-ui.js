(function (root) {
  'use strict';

  // On-this-day glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html.
  // Mirrors the space-weather-ui.js lifecycle: attachOnThisDayUi(env) is
  // fully injectable for unit tests, with an internal busy-guard.

  const CARD_ID = 'onthisday-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('On-this-day card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'onthisday-heading');
    aside.setAttribute('aria-describedby', 'onthisday-description');

    const heading = doc.createElement('h2');
    heading.id = 'onthisday-heading';
    heading.textContent = 'On this day';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'onthisday-description';
    description.textContent = 'Check reads the curated historical highlights for one calendar date from the public English Wikipedia REST feed (no account, no API key) and lists up to five of them. Leave the date empty for today, or enter it as MM-DD. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'onthisday-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Check the historical highlights for a date');

    const label = doc.createElement('label');
    label.id = 'onthisday-date-label';
    label.setAttribute('for', 'onthisday-date');
    label.textContent = 'Date (MM-DD)';
    form.appendChild(label);

    const dateInput = doc.createElement('input');
    dateInput.id = 'onthisday-date';
    dateInput.setAttribute('type', 'text');
    dateInput.setAttribute('maxlength', '5');
    dateInput.setAttribute('inputmode', 'numeric');
    dateInput.setAttribute('autocomplete', 'off');
    dateInput.setAttribute('placeholder', 'MM-DD');
    dateInput.setAttribute('aria-labelledby', 'onthisday-date-label');
    form.appendChild(dateInput);

    const checkButton = doc.createElement('button');
    checkButton.id = 'onthisday-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Check the historical highlights');
    checkButton.setAttribute('aria-label', 'Check the historical highlights for the entered date');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'onthisday-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the on-this-day view');
    clearButton.setAttribute('aria-label', 'Clear the on-this-day view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'onthisday-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'onthisday-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('duck-card') || doc.getElementById('show-card')
      || doc.getElementById('pokedex-card') || doc.getElementById('meal-card')
      || doc.getElementById('dadjoke-card') || doc.getElementById('catfact-card')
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

  function defaultDateValue(api, now) {
    try {
      const resolved = api.normalizesDate('', now);
      return resolved && resolved.date ? resolved.date : '';
    } catch (error) {
      return '';
    }
  }

  function attachOnThisDayUi(env) {
    if (!env || !env.document) throw new Error('attachOnThisDayUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.onThisDayApi || win.DaymarkOnThisDay || root.DaymarkOnThisDay || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('onthisday-form');
    const inputEl = element('onthisday-date');
    const buttonEl = element('onthisday-check');
    const clearEl = element('onthisday-clear');
    const statusEl = element('onthisday-status');
    const resultEl = element('onthisday-result');

    if (inputEl && !inputEl.value) {
      inputEl.value = api && typeof api.normalizesDate === 'function' ? defaultDateValue(api, now) : '';
    }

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

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesOnThisDay !== 'function') {
        status('The on-this-day glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      const inputValue = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      setBusy(true);
      try {
        const record = await api.fetchesOnThisDay(fetchImpl, inputValue, now);
        render(record);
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

    function render(record) {
      if (!resultEl || !record) return;
      clearResult();
      const events = Array.isArray(record.events) ? record.events : [];
      for (let i = 0; i < events.length; i += 1) {
        const event = events[i];
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = event.yearLabel + ' · ' + event.text;
        if (event.link && typeof doc.createElement === 'function') {
          const anchor = doc.createElement('a');
          anchor.textContent = event.title ? event.title : 'Read on Wikipedia';
          anchor.setAttribute('href', event.link);
          anchor.setAttribute('target', '_blank');
          anchor.setAttribute('rel', 'noopener noreferrer');
          line.appendChild(anchor);
        }
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      const lines = [];
      if (record.date) {
        lines.push('Date: ' + record.date + (record.defaulted ? ' (today)' : ''));
      }
      if (typeof record.count === 'number' && record.count > events.length) {
        lines.push('Showing the first ' + events.length + ' of ' + record.count + ' highlights.');
      }
      lines.push('From the public Wikipedia "On this day" selected-events REST feed.');
      let truncated = false;
      for (let i = 0; i < events.length; i += 1) {
        if (events[i].textTruncated || events[i].titleTruncated || events[i].linkTruncated) truncated = true;
      }
      if (truncated) lines.push('Some entries were shortened to fit this card.');
      lines.push('Nothing was saved on this device.');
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
      status('Cleared. Enter a date as MM-DD and tap Check.', false);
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

  const api = { attachOnThisDayUi: attachOnThisDayUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkOnThisDayUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachOnThisDayUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
