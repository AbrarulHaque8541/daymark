(function (root) {
  'use strict';

  // Art spotlight glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html.
  // Mirrors the show-tracker-ui.js lifecycle: attachArtUi(env) is fully
  // injectable for unit tests, with an internal busy-guard.

  const CARD_ID = 'art-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Art card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'art-heading');
    aside.setAttribute('aria-describedby', 'art-description');

    const heading = doc.createElement('h2');
    heading.id = 'art-heading';
    heading.textContent = 'Art spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'art-description';
    description.textContent = 'Check picks one public-domain artwork from a curated Met collection through the public Metropolitan Museum of Art Collection API (no account, no API key) and shows it with a museum link when available. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'art-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Spotlight an artwork by artist or culture');

    const label = doc.createElement('label');
    label.id = 'art-query-label';
    label.setAttribute('for', 'art-department');
    label.textContent = 'Met collection';
    form.appendChild(label);

    const departmentSelect = doc.createElement('select');
    departmentSelect.id = 'art-department';
    departmentSelect.setAttribute('aria-labelledby', 'art-query-label');
    const artApi = root.DaymarkArt || null;
    const departments = (artApi && Array.isArray(artApi.departments)) ? artApi.departments : [];
    for (let i = 0; i < departments.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', String(departments[i].id));
      option.textContent = departments[i].name;
      departmentSelect.appendChild(option);
    }
    form.appendChild(departmentSelect);

    const checkButton = doc.createElement('button');
    checkButton.id = 'art-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    checkButton.setAttribute('title', 'Spotlight an artwork');
    checkButton.setAttribute('aria-label', 'Spotlight an artwork for the entered artist or culture');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'art-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the art spotlight view');
    clearButton.setAttribute('aria-label', 'Clear the art spotlight view');
    form.appendChild(clearButton);
    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'art-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'art-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('duck-card') || doc.getElementById('bookshelf-card')
      || doc.getElementById('show-card') || doc.getElementById('pokedex-card')
      || doc.getElementById('meal-card') || doc.getElementById('dadjoke-card')
      || doc.getElementById('catfact-card') || doc.getElementById('poem-card')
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

  function attachArtUi(env) {
    if (!env || !env.document) throw new Error('attachArtUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.artApi || win.DaymarkArt || root.DaymarkArt || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const rng = typeof env.rng === 'function' ? env.rng : null;
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('art-form');
    const inputEl = element('art-department');
    const buttonEl = element('art-check');
    const clearEl = element('art-clear');
    const statusEl = element('art-status');
    const resultEl = element('art-result');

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

    function addLinkLine(container, prefix, url, linkText) {
      if (!url || typeof doc.createElement !== 'function') return;
      const anchor = doc.createElement('a');
      anchor.textContent = linkText;
      anchor.setAttribute('href', url);
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
      container.appendChild(anchor);
      if (prefix) {
        const note = doc.createElement('span');
        note.textContent = prefix;
        container.appendChild(note);
      }
    }

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesArtSpotlight !== 'function') {
        status('The art spotlight is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not check: fetch is unavailable in this browser.');
        return;
      }
      const inputValue = inputEl && typeof inputEl.value === 'string' ? inputEl.value : '';
      setBusy(true);
      try {
        const record = await api.fetchesArtSpotlight(fetchImpl, inputValue, rng);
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
      const lines = [];
      if (record.title) lines.push('Title: ' + record.title);
      lines.push('Artist: ' + (record.artist ? record.artist : 'Not recorded'));
      if (record.date) lines.push('Date: ' + record.date);
      if (record.culture) lines.push('Culture: ' + record.culture);
      if (record.medium) lines.push('Medium: ' + record.medium);
      if (typeof record.poolSize === 'number') {
        lines.push('Picked from ' + record.poolSize + ' matching public-domain works.');
      }
      for (let i = 0; i < lines.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (record.imageUrl && typeof doc.createElement === 'function') {
        const imageLine = doc.createElement('p');
        imageLine.className = 'feed-list-item';
        addLinkLine(imageLine, ' opens the museum image.', record.imageUrl, 'View the image');
        if (resultEl.appendChild) resultEl.appendChild(imageLine);
      }
      if (record.objectUrl && typeof doc.createElement === 'function') {
        const linkLine = doc.createElement('p');
        linkLine.className = 'feed-list-item';
        addLinkLine(linkLine, ' opens the museum page.', record.objectUrl, record.title ? record.title : 'View on the Met site');
        if (resultEl.appendChild) resultEl.appendChild(linkLine);
      }
      const notes = [];
      notes.push('From the public Met Museum Collection API.');
      if (record.titleTruncated || record.artistTruncated) {
        notes.push('Some entries were shortened to fit this card.');
      }
      notes.push('Nothing was saved on this device.');
      for (let i = 0; i < notes.length; i += 1) {
        const line = doc.createElement('p');
        line.className = 'feed-list-item';
        line.textContent = notes[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Pick a collection and tap Check.', false);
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

  const api = { attachArtUi: attachArtUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkArtUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachArtUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
