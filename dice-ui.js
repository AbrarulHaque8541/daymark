(function (root) {
  'use strict';

  // Offline dice & coin glance UI. Stateless, nothing saved, pure local rolls.
  // Injected card, busy guard, is-success on status.

  var CARD_ID = 'dice-card';

  function ensureCard(doc) {
    var existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;
    if (typeof doc.createElement !== 'function') throw new Error('Dice card host is unavailable.');

    var aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'dice-heading');
    aside.setAttribute('aria-describedby', 'dice-description');

    var heading = doc.createElement('h2');
    heading.id = 'dice-heading';
    heading.textContent = 'Dice & coin';
    aside.appendChild(heading);

    var description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'dice-description';
    description.textContent = 'Rolls standard dice or a coin entirely on this device. No network request is made, nothing is saved. Count is 1–10, modifier ±1000.';
    aside.appendChild(description);

    var form = doc.createElement('form');
    form.id = 'dice-form';

    var facesLabel = doc.createElement('label');
    facesLabel.setAttribute('for', 'dice-faces');
    facesLabel.textContent = 'Sides';
    form.appendChild(facesLabel);

    var facesSelect = doc.createElement('select');
    facesSelect.id = 'dice-faces';
    [2, 4, 6, 8, 10, 12, 20, 100].forEach(function (n) {
      var opt = doc.createElement('option');
      opt.value = String(n);
      opt.textContent = n === 2 ? 'Coin (2)' : n + '-sided';
      facesSelect.appendChild(opt);
    });
    facesSelect.value = '6';
    form.appendChild(facesSelect);

    var countLabel = doc.createElement('label');
    countLabel.setAttribute('for', 'dice-count');
    countLabel.textContent = 'Count';
    form.appendChild(countLabel);

    var countInput = doc.createElement('input');
    countInput.id = 'dice-count';
    countInput.type = 'number';
    countInput.min = '1';
    countInput.max = '10';
    countInput.value = '1';
    form.appendChild(countInput);

    var modLabel = doc.createElement('label');
    modLabel.setAttribute('for', 'dice-modifier');
    modLabel.textContent = 'Modifier';
    form.appendChild(modLabel);

    var modInput = doc.createElement('input');
    modInput.id = 'dice-modifier';
    modInput.type = 'number';
    modInput.value = '0';
    form.appendChild(modInput);

    var rollButton = doc.createElement('button');
    rollButton.id = 'dice-roll';
    rollButton.className = 'button button-primary';
    rollButton.type = 'submit';
    rollButton.textContent = 'Roll';
    form.appendChild(rollButton);

    var clearButton = doc.createElement('button');
    clearButton.id = 'dice-clear';
    clearButton.className = 'button button-quiet';
    clearButton.type = 'button';
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    var result = doc.createElement('pre');
    result.id = 'dice-result';
    result.className = 'feed-result';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    var status = doc.createElement('p');
    status.id = 'dice-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    aside.appendChild(status);

    var host = doc.getElementById('glance-cards') || doc.body;
    host.appendChild(aside);
    return aside;
  }

  function attachDiceUi(env) {
    var doc = env && env.document;
    if (!doc) return;
    var card = ensureCard(doc);
    var form = doc.getElementById('dice-form');
    var resultEl = doc.getElementById('dice-result');
    var statusEl = doc.getElementById('dice-status');
    var rollBtn = doc.getElementById('dice-roll');
    var clearBtn = doc.getElementById('dice-clear');
    var busy = false;

    function setStatus(text, isSuccess) {
      if (statusEl) {
        statusEl.textContent = text || '';
        if (statusEl.classList) statusEl.classList.toggle('is-success', !!isSuccess);
      }
    }

    function doRoll() {
      if (busy) return;
      busy = true;
      if (rollBtn && rollBtn.classList) rollBtn.classList.add('is-busy');
      setStatus('Rolling…', false);
      var faces = doc.getElementById('dice-faces').value;
      var count = doc.getElementById('dice-count').value;
      var mod = doc.getElementById('dice-modifier').value;
      var api = root.DaymarkDice;
      var out = api && api.rolls ? api.rolls(faces, count, mod) : null;
      busy = false;
      if (rollBtn && rollBtn.classList) rollBtn.classList.remove('is-busy');
      if (!out) {
        setStatus('Invalid input. Use 1–10 dice, standard sides, modifier ±1000.', false);
        if (resultEl) resultEl.textContent = '';
        return;
      }
      if (resultEl) resultEl.textContent = out.rolls.join(' + ') + (out.modifier ? (out.modifier > 0 ? ' + ' : ' ') + out.modifier : '') + ' = ' + out.total;
      setStatus(out.summary, true);
    }

    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); doRoll(); });
    if (clearBtn) clearBtn.addEventListener('click', function () {
      if (resultEl) resultEl.textContent = '';
      setStatus('', false);
      if (doc.getElementById('dice-count')) doc.getElementById('dice-count').value = '1';
      if (doc.getElementById('dice-modifier')) doc.getElementById('dice-modifier').value = '0';
    });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { attachDiceUi: attachDiceUi, ensureCard: ensureCard };
  root.DaymarkDiceUi = { attachDiceUi: attachDiceUi };
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
