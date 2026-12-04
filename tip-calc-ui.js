(function (root) {
  'use strict';

  // Tip calculator glance UI. Stateless, fully offline, nothing saved.
  // Self-injecting #tip-card after #unit-card (fallback others). Busy guard, live status.

  var CARD_ID = 'tip-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;
    if (typeof doc.createElement !== 'function') throw new Error('Tip calculator card host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'tip-heading');
    aside.setAttribute('aria-describedby', 'tip-description');

    var heading = doc.createElement('h2');
    heading.id = 'tip-heading';
    heading.textContent = 'Tip calculator';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'tip-description';
    description.textContent = 'Calculates tip, total and per-person share entirely on this device: no network request is made, no API key is needed, and it works fully offline. Nothing is saved. Bill limited to 1e6, tip 0-100%, people 1-20.';
    aside.appendChild(description);

    var form = doc.createElement('form');
    form.id = 'tip-form';

    var billLabel = doc.createElement('label');
    billLabel.setAttribute('for', 'tip-bill');
    billLabel.textContent = 'Bill amount';
    form.appendChild(billLabel);

    var billInput = doc.createElement('input');
    billInput.id = 'tip-bill';
    billInput.type = 'text';
    billInput.inputMode = 'decimal';
    billInput.maxLength = 16;
    billInput.placeholder = 'e.g. 42.50';
    billInput.autocomplete = 'off';
    form.appendChild(billInput);

    var tipLabel = doc.createElement('label');
    tipLabel.setAttribute('for', 'tip-percent');
    tipLabel.textContent = 'Tip % (default 15)';
    form.appendChild(tipLabel);

    var tipInput = doc.createElement('input');
    tipInput.id = 'tip-percent';
    tipInput.type = 'text';
    tipInput.inputMode = 'decimal';
    tipInput.maxLength = 6;
    tipInput.placeholder = '15';
    tipInput.autocomplete = 'off';
    form.appendChild(tipInput);

    var peopleLabel = doc.createElement('label');
    peopleLabel.setAttribute('for', 'tip-people');
    peopleLabel.textContent = 'People (default 1)';
    form.appendChild(peopleLabel);

    var peopleInput = doc.createElement('input');
    peopleInput.id = 'tip-people';
    peopleInput.type = 'text';
    peopleInput.inputMode = 'numeric';
    peopleInput.maxLength = 3;
    peopleInput.placeholder = '1';
    peopleInput.autocomplete = 'off';
    form.appendChild(peopleInput);

    var buttonRow = doc.createElement('div');
    buttonRow.className = 'button-row';

    var button = doc.createElement('button');
    button.id = 'tip-calculate';
    button.type = 'submit';
    button.className = 'button button-primary';
    button.textContent = 'Calculate';
    buttonRow.appendChild(button);

    var clear = doc.createElement('button');
    clear.id = 'tip-clear';
    clear.type = 'button';
    clear.className = 'button button-quiet';
    clear.textContent = 'Clear';
    buttonRow.appendChild(clear);

    form.appendChild(buttonRow);
    aside.appendChild(form);

    var result = doc.createElement('p');
    result.className = 'briefing-result';
    result.id = 'tip-result';
    aside.appendChild(result);

    var status = doc.createElement('p');
    status.className = 'briefing-status';
    status.id = 'tip-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    status.textContent = 'Enter bill, tip percent and people, then tap Calculate.';
    aside.appendChild(status);

    return aside;
  }

  function placeCard(doc, card) {
    var anchorIds = ['unit-card', 'space-weather-card', 'show-card'];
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
    throw new Error('Tip calculator card host is unavailable.');
  }

  function attachTipCalcUi(env) {
    env = env || {};
    var doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('Tip calculator UI needs a document.');
    var tipApi = env.tipApi !== undefined ? env.tipApi : (typeof root.DaymarkTipCalc !== 'undefined' ? root.DaymarkTipCalc : null);

    var card = ensureCard(doc);
    placeCard(doc, card);
    var formEl = doc.getElementById('tip-form');
    var billEl = doc.getElementById('tip-bill');
    var tipEl = doc.getElementById('tip-percent');
    var peopleEl = doc.getElementById('tip-people');
    var buttonEl = doc.getElementById('tip-calculate');
    var clearEl = doc.getElementById('tip-clear');
    var resultEl = doc.getElementById('tip-result');
    var statusEl = doc.getElementById('tip-status');

    if (!tipApi) {
      if (statusEl) statusEl.textContent = 'The tip calculator engine is unavailable right now.';
      return { attached: true, handle: null };
    }

    var busy = false;

    function setBusy(next, message) {
      busy = next;
      if (buttonEl) {
        if (buttonEl.setAttribute) buttonEl.setAttribute('aria-busy', next ? 'true' : 'false');
        if (buttonEl.disabled !== undefined) buttonEl.disabled = next;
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

    function clearResult() {
      if (resultEl) resultEl.textContent = '';
    }

    function renderResult(outcome) {
      if (!resultEl) return;
      var lines = [
        'Tip: ' + outcome.tipText + ' (' + outcome.tipPercent + '%)',
        'Total: ' + outcome.totalText,
        'Per person (' + outcome.people + '): ' + outcome.perPersonText,
        'Computed entirely on this device; no network request was made.'
      ];
      resultEl.textContent = '';
      for (var i = 0; i < lines.length; i += 1) {
        var line = doc.createElement('span');
        line.className = 'feed-list-item';
        line.textContent = lines[i];
        if (resultEl.appendChild) resultEl.appendChild(line);
      }
    }

    function onCalculate() {
      if (busy) return;
      clearResult();
      if (!billEl) {
        status('The calculator form is unavailable right now.', false);
        return;
      }
      setBusy(true, 'Calculating...');
      var outcome = null;
      try {
        outcome = tipApi.computesTip({
          bill: typeof billEl.value === 'string' ? billEl.value : String(billEl.value),
          tipPercent: typeof tipEl.value === 'string' ? tipEl.value : String(tipEl.value || ''),
          people: typeof peopleEl.value === 'string' ? peopleEl.value : String(peopleEl.value || '')
        });
      } catch (error) {
        setBusy(false);
        var message = error && error.message ? String(error.message) : 'That calculation could not be computed.';
        status(message, false);
        return;
      }
      setBusy(false);
      renderResult(outcome);
      status('Calculated. Nothing was sent anywhere and nothing is saved on this device.', true);
    }

    function onClear() {
      if (busy) return;
      clearResult();
      if (billEl) billEl.value = '';
      if (tipEl) tipEl.value = '';
      if (peopleEl) peopleEl.value = '';
      status('Cleared. Enter values and tap Calculate.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCalculate();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (buttonEl) buttonEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCalculate: onCalculate,
      onClear: onClear,
      detach: function () { setBusy(false); }
    };
  }

  var api = { attachTipCalcUi: attachTipCalcUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkTipCalcUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var boot = function () { api.attachTipCalcUi({}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
