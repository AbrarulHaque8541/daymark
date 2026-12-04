(function (root) {
  'use strict';

  // Unit converter glance UI wiring for the web prototype. A deliberately
  // stateless card: everything is computed locally, nothing is fetched,
  // nothing is saved on this device, so there is no storage key and Clear
  // only empties the view. The card markup is injected here instead of
  // being hand-placed in index.html. Mirrors the space-weather-ui.js
  // lifecycle: attachUnitConvertUi(env) is fully injectable for unit
  // tests, with an internal busy-guard.

  var CARD_ID = 'unit-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Unit converter card host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'unit-heading');
    aside.setAttribute('aria-describedby', 'unit-description');

    var heading = doc.createElement('h2');
    heading.id = 'unit-heading';
    heading.textContent = 'Unit converter';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'unit-description';
    description.textContent = 'Converts length, mass and temperature entirely on this device: no network request is made, no API key is needed, and it works fully offline. Nothing is saved on your device. Amounts are limited to plain numbers up to 1e12.';
    aside.appendChild(description);

    var form = doc.createElement('form');
    form.id = 'unit-form';

    var categoryLabel = doc.createElement('label');
    categoryLabel.setAttribute('for', 'unit-category');
    categoryLabel.textContent = 'Category';
    form.appendChild(categoryLabel);

    var categorySelect = doc.createElement('select');
    categorySelect.id = 'unit-category';
    form.appendChild(categorySelect);

    var amountLabel = doc.createElement('label');
    amountLabel.setAttribute('for', 'unit-value');
    amountLabel.textContent = 'Amount';
    form.appendChild(amountLabel);

    var amountInput = doc.createElement('input');
    amountInput.id = 'unit-value';
    amountInput.type = 'text';
    amountInput.inputMode = 'decimal';
    amountInput.maxLength = 32;
    amountInput.placeholder = 'e.g. 2.5';
    amountInput.autocomplete = 'off';
    form.appendChild(amountInput);

    var fromLabel = doc.createElement('label');
    fromLabel.setAttribute('for', 'unit-from');
    fromLabel.textContent = 'From unit';
    form.appendChild(fromLabel);

    var fromSelect = doc.createElement('select');
    fromSelect.id = 'unit-from';
    form.appendChild(fromSelect);

    var toLabel = doc.createElement('label');
    toLabel.setAttribute('for', 'unit-to');
    toLabel.textContent = 'To unit';
    form.appendChild(toLabel);

    var toSelect = doc.createElement('select');
    toSelect.id = 'unit-to';
    form.appendChild(toSelect);

    var buttonRow = doc.createElement('div');
    buttonRow.className = 'button-row';

    var button = doc.createElement('button');
    button.id = 'unit-convert';
    button.type = 'submit';
    button.className = 'button button-primary';
    button.textContent = 'Convert';
    buttonRow.appendChild(button);

    var swap = doc.createElement('button');
    swap.id = 'unit-swap';
    swap.type = 'button';
    swap.className = 'button button-quiet';
    swap.textContent = 'Swap units';
    buttonRow.appendChild(swap);

    var clear = doc.createElement('button');
    clear.id = 'unit-clear';
    clear.type = 'button';
    clear.className = 'button button-quiet';
    clear.textContent = 'Clear';
    buttonRow.appendChild(clear);

    form.appendChild(buttonRow);
    aside.appendChild(form);

    var result = doc.createElement('p');
    result.className = 'briefing-result';
    result.id = 'unit-result';
    aside.appendChild(result);

    var status = doc.createElement('p');
    status.className = 'briefing-status';
    status.id = 'unit-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    status.textContent = 'Pick a category and units, then tap Convert.';
    aside.appendChild(status);

    return aside;
  }

  function placeCard(doc, card) {
    var anchorIds = ['space-weather-card', 'show-card', 'meal-card'];
    var anchor = null;
    for (var i = 0; i < anchorIds.length; i += 1) {
      var candidate = typeof doc.getElementById === 'function' ? doc.getElementById(anchorIds[i]) : null;
      if (candidate && candidate.parentNode) { anchor = candidate; break; }
    }
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      var ref = typeof anchor.nextSibling === 'undefined' ? null : anchor.nextSibling;
      anchor.parentNode.insertBefore(card, ref);
      return;
    }
    if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(card);
      return;
    }
    throw new Error('Unit converter card host is unavailable.');
  }

  function attachUnitConvertUi(env) {
    env = env || {};
    var doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('Unit converter UI needs a document.');
    var unitApi = env.unitApi !== undefined ? env.unitApi : (typeof root.DaymarkUnitConvert !== 'undefined' ? root.DaymarkUnitConvert : null);

    var card = ensureCard(doc);
    placeCard(doc, card);
    var formEl = doc.getElementById('unit-form');
    var categoryEl = doc.getElementById('unit-category');
    var valueEl = doc.getElementById('unit-value');
    var fromEl = doc.getElementById('unit-from');
    var toEl = doc.getElementById('unit-to');
    var buttonEl = doc.getElementById('unit-convert');
    var swapEl = doc.getElementById('unit-swap');
    var clearEl = doc.getElementById('unit-clear');
    var resultEl = doc.getElementById('unit-result');
    var statusEl = doc.getElementById('unit-status');

    if (!unitApi) {
      if (statusEl) statusEl.textContent = 'The unit converter engine is unavailable right now.';
      return { attached: true, handle: null };
    }

    var busy = false;

    function setBusy(next, message) {
      busy = next;
      if (buttonEl) {
        if (buttonEl.setAttribute) buttonEl.setAttribute('aria-busy', next ? 'true' : 'false');
        if (buttonEl.disabled !== undefined) buttonEl.disabled = next;
        if (buttonEl.classList && typeof buttonEl.classList.toggle === 'function') {
          buttonEl.classList.toggle('is-busy', next);
        }
      }
      if (next && statusEl && message) statusEl.textContent = message;
    }

    function status(text, success) {
      if (!statusEl) return;
      statusEl.textContent = text;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-success', success === true);
      }
    }

    function fillSelect(select, units, selectedId) {
      if (!select) return;
      while (select.firstChild) {
        if (select.removeChild) select.removeChild(select.firstChild);
        else break;
      }
      for (var i = 0; i < units.length; i += 1) {
        var option = doc.createElement('option');
        option.value = units[i].id;
        option.textContent = units[i].label;
        select.appendChild(option);
        if (units[i].id === selectedId) {
          if (select.selectedIndex !== undefined) select.selectedIndex = i;
        }
      }
    }

    function fillCategories() {
      if (!categoryEl) return;
      var categories = unitApi.listsCategories();
      for (var i = 0; i < categories.length; i += 1) {
        var option = doc.createElement('option');
        option.value = categories[i].id;
        option.textContent = categories[i].label + ' (' + categories[i].baseNote + ')';
        categoryEl.appendChild(option);
        if (categories[i].id === 'length') {
          if (categoryEl.selectedIndex !== undefined) categoryEl.selectedIndex = i;
        }
      }
    }

    function currentCategory() {
      if (!categoryEl) return 'length';
      var raw = typeof categoryEl.value === 'string' ? categoryEl.value : 'length';
      var normalized = unitApi.normalizesCategory(raw);
      return normalized === null ? 'length' : normalized;
    }

    function refreshUnits() {
      var category = currentCategory();
      var units = unitApi.unitsFor(category);
      var fromId = units.length > 0 ? units[0].id : null;
      var toId = units.length > 1 ? units[1].id : fromId;
      var previousFrom = fromEl && typeof fromEl.value === 'string' ? fromEl.value : null;
      var previousTo = toEl && typeof toEl.value === 'string' ? toEl.value : null;
      var keepFrom = null;
      var keepTo = null;
      for (var i = 0; i < units.length; i += 1) {
        if (units[i].id === previousFrom) keepFrom = previousFrom;
        if (units[i].id === previousTo) keepTo = previousTo;
      }
      fillSelect(fromEl, units, keepFrom || fromId);
      fillSelect(toEl, units, keepTo || toId);
    }

    function clearResult() {
      if (resultEl) resultEl.textContent = '';
    }

    function renderResult(outcome) {
      if (!resultEl) return;
      var lines = [
        outcome.amount + ' ' + outcome.fromUnit + ' = ' + outcome.resultText,
        'Category: ' + outcome.category,
        'Computed entirely on this device; no network request was made.'
      ];
      resultEl.textContent = '';
      for (var i = 0; i < lines.length; i += 1) {
        var line = doc.createElement('span');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
      if (resultEl.setAttribute) resultEl.setAttribute('aria-live', 'polite');
    }

    function onConvert() {
      if (busy) return;
      clearResult();
      if (!valueEl || !fromEl || !toEl) {
        status('The converter form is unavailable right now.', false);
        return;
      }
      setBusy(true, 'Converting...');
      var outcome = null;
      try {
        outcome = unitApi.converts({
          category: typeof categoryEl.value === 'string' ? categoryEl.value : '',
          amount: typeof valueEl.value === 'string' ? valueEl.value : String(valueEl.value),
          from: typeof fromEl.value === 'string' ? fromEl.value : '',
          to: typeof toEl.value === 'string' ? toEl.value : ''
        });
      } catch (error) {
        setBusy(false);
        var message = error && error.message ? String(error.message) : 'That conversion could not be computed.';
        status(message, false);
        return;
      }
      setBusy(false);
      renderResult(outcome);
      status('Converted. Nothing was sent anywhere and nothing is saved on this device.', true);
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Pick units and tap Convert.', false);
    }

    function onSwap(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      if (busy) return;
      if (!fromEl || !toEl) return;
      var fromVal = typeof fromEl.value === 'string' ? fromEl.value : '';
      var toVal = typeof toEl.value === 'string' ? toEl.value : '';
      fromEl.value = toVal;
      toEl.value = fromVal;
      clearResult();
      status('Units swapped. Tap Convert to update the result.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onConvert();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    function onCategoryChange() {
      refreshUnits();
      status('Units updated for the selected category.', false);
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (swapEl) swapEl.addEventListener('click', onSwap);
    if (clearEl) clearEl.addEventListener('click', onClearClick);
    if (categoryEl && categoryEl.addEventListener) categoryEl.addEventListener('change', onCategoryChange);

    fillCategories();
    refreshUnits();

    return {
      onConvert: onConvert,
      onClear: onClear,
      onSwap: onSwap,
      refreshUnits: refreshUnits,
      detach: function () {
        setBusy(false);
      }
    };
  }

  var api = { attachUnitConvertUi: attachUnitConvertUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkUnitConvertUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachUnitConvertUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
