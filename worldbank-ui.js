(function (root) {
  'use strict';

  // World Bank development-indicator glance UI wiring for the web prototype.
  // A deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being hand-placed
  // in index.html, so index.html keeps its minimal, guard-friendly surface.
  // Mirrors the means-like-ui.js lifecycle: attachWorldBankUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for concurrency.

  const CARD_ID = 'worldbank-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('World Bank card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'worldbank-heading');
    aside.setAttribute('aria-describedby', 'worldbank-description');

    const heading = doc.createElement('h2');
    heading.id = 'worldbank-heading';
    heading.textContent = 'World indicator';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'worldbank-description';
    description.textContent = 'Pick a country and an indicator to see the latest years of open World Bank data (no account, no API key). The values are fetched on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'worldbank-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Show a World Bank development indicator');

    const api = root.DaymarkWorldBank || null;
    const countries = api && Array.isArray(api.countries) ? api.countries : [];
    const indicators = api && Array.isArray(api.indicators) ? api.indicators : [];

    const countrySelect = doc.createElement('select');
    countrySelect.id = 'worldbank-country';
    countrySelect.className = 'briefing-input';
    countrySelect.setAttribute('aria-label', 'Country');
    for (let i = 0; i < countries.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', countries[i].code);
      option.textContent = countries[i].name;
      countrySelect.appendChild(option);
    }
    form.appendChild(countrySelect);

    const indicatorSelect = doc.createElement('select');
    indicatorSelect.id = 'worldbank-indicator';
    indicatorSelect.className = 'briefing-input';
    indicatorSelect.setAttribute('aria-label', 'Indicator');
    for (let i = 0; i < indicators.length; i += 1) {
      const option = doc.createElement('option');
      option.setAttribute('value', indicators[i].code);
      option.textContent = indicators[i].name;
      indicatorSelect.appendChild(option);
    }
    form.appendChild(indicatorSelect);

    const showButton = doc.createElement('button');
    showButton.id = 'worldbank-show';
    showButton.className = 'button button-primary';
    showButton.setAttribute('type', 'submit');
    showButton.textContent = 'Show indicator';
    form.appendChild(showButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'worldbank-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'worldbank-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Pick a country and an indicator, then tap Show indicator. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'worldbank-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('chuck-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachWorldBankUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onShow() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.worldBankApi || (typeof root.DaymarkWorldBank !== 'undefined' ? root.DaymarkWorldBank : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const countryEl = element('worldbank-country');
    const indicatorEl = element('worldbank-indicator');
    const showEl = element('worldbank-show');
    const clearEl = element('worldbank-clear');
    const formEl = element('worldbank-form');
    const statusEl = element('worldbank-status');
    const resultEl = element('worldbank-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (showEl) {
        showEl.disabled = busy;
        if (showEl.classList && typeof showEl.classList.toggle === 'function') showEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (countryEl) countryEl.disabled = busy;
      if (indicatorEl) indicatorEl.disabled = busy;
    }

    function status(message, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message || '';
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-success', !!isSuccess);
      }
    }

    function clearResult() {
      if (!resultEl) return;
      while (resultEl.firstChild) resultEl.removeChild(resultEl.firstChild);
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.add === 'function') {
        resultEl.classList.add('is-empty');
      }
    }

    async function onShow() {
      if (busy) return;
      if (!api || typeof api.fetchesIndicator !== 'function') {
        status('The World Bank glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the indicator: fetch is unavailable in this browser.');
        return;
      }
      const countryValue = countryEl && typeof countryEl.value === 'string' ? countryEl.value : '';
      const indicatorValue = indicatorEl && typeof indicatorEl.value === 'string' ? indicatorEl.value : '';
      const country = typeof api.normalizesCountryKey === 'function' ? api.normalizesCountryKey(countryValue) : null;
      const indicator = typeof api.normalizesIndicatorKey === 'function' ? api.normalizesIndicatorKey(indicatorValue) : null;
      if (!country || !indicator) {
        status('Choose a country and an indicator from the two lists.', false);
        clearResult();
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesIndicator(fetchImpl, countryValue, indicatorValue);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the indicator: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function addLine(text) {
      const line = doc.createElement('p');
      line.className = 'feed-list-item';
      line.textContent = text;
      if (resultEl.appendChild) resultEl.appendChild(line);
      return line;
    }

    function render(result) {
      if (!resultEl || !result) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      const formatter = typeof api.formatsValue === 'function' ? api.formatsValue : String;
      addLine(result.countryName + ' · ' + result.indicatorName);
      if (!result.count) {
        addLine('No data was reported for ' + String(result.dateFrom) + '-' + String(result.dateTo) + '.');
      }
      for (let i = 0; i < result.shown; i += 1) {
        const entry = result.values[i];
        addLine(String(entry.year) + ': ' + formatter(entry.value));
      }
      if (result.count > result.shown) {
        addLine('Showing the most recent ' + String(result.shown) + ' of ' + String(result.count) + ' reported years.');
      }
      if (result.anyNameTruncated) addLine('Some names were shortened to fit this card.');
      if (api.endpoint) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', 'https://data.worldbank.org/');
        link.textContent = 'Indicator data from the World Bank open data API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Pick another country or indicator and tap Show indicator.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onShow();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (showEl) showEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onShow: onShow,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachWorldBankUi: attachWorldBankUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkWorldBankUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachWorldBankUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
