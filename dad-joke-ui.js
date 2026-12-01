(function (root) {
  'use strict';

  // Dad joke glance UI wiring for the web prototype. A deliberately stateless
  // card: nothing is saved on this device, so there is no storage key, no
  // boot-time storage reads, and Clear only empties the view. The card
  // markup is injected here instead of being hand-placed in index.html, so
  // index.html keeps its minimal, guard-friendly surface. Mirrors the
  // catfact-ui.js lifecycle: attachDadJokeUi(env) is fully injectable for
  // unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'dadjoke-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Dad joke card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'dadjoke-heading');
    aside.setAttribute('aria-describedby', 'dadjoke-description');

    const heading = doc.createElement('h2');
    heading.id = 'dadjoke-heading';
    heading.textContent = 'Dad joke of the moment';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'dadjoke-description';
    description.textContent = 'One random, family-friendly dad joke from the public icanhazdadjoke.com open API (no account, no API key) is fetched on Check, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'dadjoke-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Fetch a random dad joke');

    const checkButton = doc.createElement('button');
    checkButton.id = 'dadjoke-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Fetch a random dad joke');
    checkButton.setAttribute('aria-label', 'Fetch a random dad joke');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'dadjoke-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the dad joke view');
    clearButton.setAttribute('aria-label', 'Clear the dad joke view');
    form.appendChild(clearButton);

    const copyButton = doc.createElement('button');
    copyButton.id = 'dadjoke-copy';
    copyButton.className = 'button button-quiet';
    copyButton.setAttribute('type', 'button');
    copyButton.textContent = 'Copy';
    copyButton.setAttribute('title', 'Copy the current dad joke to the clipboard');
    copyButton.setAttribute('aria-label', 'Copy the current dad joke');
    copyButton.hidden = true;
    form.appendChild(copyButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'dadjoke-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'dadjoke-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('catfact-card') || doc.getElementById('poem-card')
      || doc.getElementById('trivia-card') || doc.getElementById('qibla-card')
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

  function attachDadJokeUi(env) {
    if (!env || !env.document) throw new Error('attachDadJokeUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.dadJokeApi || win.DaymarkDadJoke || root.DaymarkDadJoke || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('dadjoke-form');
    const buttonEl = element('dadjoke-check');
    const clearEl = element('dadjoke-clear');
    const copyEl = element('dadjoke-copy');
    const statusEl = element('dadjoke-status');
    const resultEl = element('dadjoke-result');

    let busy = false;
    let currentJoke = '';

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
      currentJoke = '';
      if (copyEl) copyEl.hidden = true;
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesDadJoke !== 'function') {
        status('The dad joke glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const record = await api.fetchesDadJoke(fetchImpl);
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
      currentJoke = record.joke || '';
      if (copyEl) copyEl.hidden = !currentJoke;
      const lines = [];
      if (record.joke) lines.push('Joke: ' + record.joke);
      if (record.joke) lines.push('From the public icanhazdadjoke.com open API.');
      if (record.jokeTruncated) {
        lines.push('The joke was shortened to fit this card.');
      }
      for (let i = 0; i < lines.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    async function onCopy() {
      if (!currentJoke || busy) return;
      try {
        if (win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function') {
          await win.navigator.clipboard.writeText(currentJoke);
          status('Copied the joke. Nothing saved on this device.', true);
        } else {
          status('Clipboard is unavailable in this browser.');
        }
      } catch (err) {
        status('Could not copy the joke.');
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check for a random dad joke.', false);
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
    if (copyEl) copyEl.addEventListener('click', onCopy);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachDadJokeUi: attachDadJokeUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDadJokeUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachDadJokeUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
