(function (root) {
  'use strict';

  // Postal-place glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html.
  // Mirrors the country-ui.js module style: attachPostalUi(env) is fully
  // injectable for unit tests.

  const CARD_ID = 'postal-card';
  const CODE_HINT = 'e.g. 110001 or 90210';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('postal card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    if (typeof aside.setAttribute === 'function') aside.setAttribute('aria-labelledby', 'postal-heading');

    const topline = doc.createElement('div');
    topline.className = 'briefing-topline';
    const dot = doc.createElement('span');
    dot.className = 'briefing-dot';
    if (typeof dot.setAttribute === 'function') dot.setAttribute('aria-hidden', 'true');
    topline.appendChild(dot);
    aside.appendChild(topline);

    const heading = doc.createElement('h2');
    heading.id = 'postal-heading';
    heading.textContent = 'Postal place glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'postal-description';
    description.textContent = 'The request goes to the public Zippopotam.us API (api.zippopotam.us) only after you tap Check. No account or API key. Nothing is saved on this device.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'postal-form';
    form.className = 'feed-form';
    if (typeof form.setAttribute === 'function') form.setAttribute('novalidate', 'novalidate');

    const countryLabel = doc.createElement('label');
    countryLabel.className = 'sr-only';
    if (typeof countryLabel.setAttribute === 'function') countryLabel.setAttribute('for', 'postal-country');
    countryLabel.textContent = 'Country';
    form.appendChild(countryLabel);

    const countrySelect = doc.createElement('select');
    countrySelect.id = 'postal-country';
    if (typeof countrySelect.setAttribute === 'function') {
      countrySelect.setAttribute('aria-label', 'Country');
    }
    const countryApi = root.DaymarkPostal || null;
    const options = countryApi && Array.isArray(countryApi.SUPPORTED_COUNTRIES)
      ? countryApi.SUPPORTED_COUNTRIES : [{ code: 'in', label: 'India' }];
    options.forEach((entry) => {
      const option = doc.createElement('option');
      option.value = entry.code;
      option.textContent = entry.label;
      countrySelect.appendChild(option);
    });
    if (countryApi && typeof countryApi.DEFAULT_COUNTRY === 'string') {
      countrySelect.value = countryApi.DEFAULT_COUNTRY;
    }
    form.appendChild(countrySelect);

    const codeLabel = doc.createElement('label');
    codeLabel.className = 'sr-only';
    if (typeof codeLabel.setAttribute === 'function') codeLabel.setAttribute('for', 'postal-code');
    codeLabel.textContent = 'Postal or PIN code';
    form.appendChild(codeLabel);

    const codeInput = doc.createElement('input');
    codeInput.id = 'postal-code';
    codeInput.type = 'text';
    codeInput.maxLength = 10;
    codeInput.autocomplete = 'off';
    if (typeof codeInput.setAttribute === 'function') {
      codeInput.setAttribute('aria-label', 'Postal or PIN code');
      codeInput.setAttribute('placeholder', CODE_HINT);
      codeInput.setAttribute('spellcheck', 'false');
    }
    form.appendChild(codeInput);

    const checkButton = doc.createElement('button');
    checkButton.id = 'postal-check';
    checkButton.className = 'button button-primary';
    if (typeof checkButton.setAttribute === 'function') checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check';
    if (typeof checkButton.setAttribute === 'function') checkButton.setAttribute('title', 'Look up places for this postal code');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'postal-clear';
    clearButton.className = 'button button-quiet';
    if (typeof clearButton.setAttribute === 'function') clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    if (typeof clearButton.setAttribute === 'function') clearButton.setAttribute('title', 'Clear the postal view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'postal-status';
    statusLine.className = 'feed-status';
    if (typeof statusLine.setAttribute === 'function') {
      statusLine.setAttribute('role', 'status');
      statusLine.setAttribute('aria-live', 'polite');
      statusLine.setAttribute('aria-atomic', 'true');
    }
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'postal-result';
    result.className = 'feed-list';
    if (typeof result.setAttribute === 'function') result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = typeof doc.getElementById === 'function'
      ? (doc.getElementById('country-card') || doc.getElementById('launch-card')
        || doc.getElementById('crypto-card') || doc.getElementById('onthisday-card')
        || doc.getElementById('wiki-card'))
      : null;
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachPostalUi(env) {
    if (!env || !env.document) throw new Error('attachPostalUi requires a document.');
    const doc = env.document;
    const win = env.window || null;
    const postalApi = 'postalApi' in env ? env.postalApi : (root.DaymarkPostal || null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = typeof env.fetch === 'function' ? env.fetch
      : (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    const element = (id) => (typeof doc.getElementById === 'function' ? doc.getElementById(id) : null);
    const countryEl = element('postal-country');
    const codeEl = element('postal-code');
    const buttonEl = element('postal-check');
    const formEl = element('postal-form');
    const statusEl = element('postal-status');
    const resultEl = element('postal-result');
    const clearEl = element('postal-clear');

    let busy = false;

    function status(message, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-success', !!isSuccess);
      }
    }

    function setBusy(isBusy) {
      busy = isBusy;
      if (buttonEl) {
        buttonEl.disabled = isBusy;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') {
          buttonEl.classList.toggle('is-busy', isBusy);
          if (clearEl && clearEl.classList) clearEl.classList.toggle('is-busy', isBusy);
        }
        if (typeof buttonEl.setAttribute === 'function') {
          if (isBusy) buttonEl.setAttribute('aria-busy', 'true');
          else buttonEl.removeAttribute('aria-busy');
        }
      }
    }

    function clearResult() {
      if (resultEl) {
        while (resultEl.firstChild) resultEl.removeChild(resultEl.firstChild);
        resultEl.textContent = '';
      }
    }

    function describeCoords(place) {
      const latitude = typeof place.latitude === 'number' ? place.latitude.toFixed(4) : '?';
      const longitude = typeof place.longitude === 'number' ? place.longitude.toFixed(4) : '?';
      return latitude + ', ' + longitude;
    }

    function render(record) {
      if (!resultEl || !record || !Array.isArray(record.places)) return;
      clearResult();
      record.places.forEach((place) => {
        const item = doc.createElement('div');
        item.className = 'feed-item';

        const title = doc.createElement('span');
        title.className = 'feed-item-title';
        title.textContent = place.name;
        item.appendChild(title);

        const detail = doc.createElement('span');
        detail.className = 'feed-item-date';
        detail.textContent = (place.state ? place.state : 'State not published')
          + ' \u00b7 ' + describeCoords(place);
        item.appendChild(detail);

        const summary = doc.createElement('p');
        summary.className = 'feed-item-summary';
        summary.textContent = record.country + ' \u00b7 code ' + record.postalCode
          + (place.stateAbbr ? ' \u00b7 ' + place.stateAbbr : '');
        item.appendChild(summary);

        resultEl.appendChild(item);
      });
      if (record.placesOmitted > 0) {
        const note = doc.createElement('p');
        note.className = 'feed-item-summary';
        note.textContent = record.placesOmitted
          + ' further matching place(s) were left out to keep the card short.';
        resultEl.appendChild(note);
      }
      if (record.truncatedFields > 0) {
        const note = doc.createElement('p');
        note.className = 'feed-item-summary';
        note.textContent = record.truncatedFields
          + ' very long published field(s) were shortened to fit the card.';
        resultEl.appendChild(note);
      }
    }

    async function onCheck() {
      if (busy) return;
      if (!postalApi || typeof postalApi.fetchPostal !== 'function') {
        status('Postal lookup is unavailable.');
        return;
      }
      if (!fetchImpl) {
        status('Could not look up the postal code: fetch is unavailable in this browser.');
        return;
      }
      const rawCountry = countryEl && typeof countryEl.value === 'string' ? countryEl.value : '';
      const rawCode = codeEl && typeof codeEl.value === 'string' ? codeEl.value : '';
      setBusy(true);
      try {
        const record = await postalApi.fetchPostal(rawCountry, rawCode, fetchImpl, { now: now });
        render(record);
        status('Updated \u00b7 ' + record.fetchedAt.slice(0, 16).replace('T', ' ')
          + ' UTC \u00b7 not saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof postalApi.classifyPostalError === 'function'
          ? postalApi.classifyPostalError(error)
          : null;
        status(friendly ? friendly : 'Could not look up the postal code: ' + message);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Pick a country and code, then tap Check.');
    }

    if (!postalApi || typeof postalApi.fetchPostal !== 'function') {
      status('Postal lookup is unavailable.');
    } else if (!fetchImpl) {
      status('Could not look up the postal code: fetch is unavailable in this browser.');
    } else {
      status('Pick a country and code, then tap Check.');
    }

    if (formEl && typeof formEl.addEventListener === 'function') {
      formEl.addEventListener('submit', (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        return onCheck();
      });
    }
    if (buttonEl && typeof buttonEl.addEventListener === 'function') {
      buttonEl.addEventListener('click', () => { onCheck(); });
    }
    if (clearEl && typeof clearEl.addEventListener === 'function') {
      clearEl.addEventListener('click', () => { onClear(); });
    }

    return {
      onCheck,
      onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachPostalUi, ensureCard, CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkPostalUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => attachPostalUi({ document: document, window: window });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
