(function (root) {
  'use strict';

  // Number fact glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device. Markup is injected
  // here instead of hand-placed in index.html. Mirrors dad-joke-ui.js
  // lifecycle: attachNumberFactUi(env) is fully injectable, with an
  // internal busy-guard.

  const CARD_ID = 'numberfact-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Number fact card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'numberfact-heading');
    aside.setAttribute('aria-describedby', 'numberfact-description');

    const heading = doc.createElement('h2');
    heading.id = 'numberfact-heading';
    heading.textContent = 'Number fact of the moment';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'numberfact-description';
    description.textContent = 'One random trivia fact about a number from the public numbersapi.com open API (no account, no API key) is fetched on Check, directly over HTTPS. This card does not save anything on your device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'numberfact-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Fetch a random number fact');

    const actions = doc.createElement('div');
    actions.className = 'briefing-actions';

    const check = doc.createElement('button');
    check.type = 'submit';
    check.id = 'numberfact-check';
    check.className = 'button';
    check.textContent = 'Check';
    actions.appendChild(check);

    const clear = doc.createElement('button');
    clear.type = 'button';
    clear.id = 'numberfact-clear';
    clear.className = 'button button-quiet';
    clear.textContent = 'Clear';
    actions.appendChild(clear);

    form.appendChild(actions);
    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'numberfact-status';
    status.className = 'briefing-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.hidden = true;
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'numberfact-result';
    result.className = 'briefing-result';
    result.hidden = true;
    aside.appendChild(result);

    // Inject after #pokedex-card if present, else at end of body or main.
    const pokedex = doc.getElementById ? doc.getElementById('pokedex-card') : null;
    if (pokedex && pokedex.parentNode) {
      pokedex.parentNode.insertBefore(aside, pokedex.nextSibling);
    } else {
      const main = doc.querySelector ? doc.querySelector('main') : null;
      if (main) main.appendChild(aside);
      else if (doc.body) doc.body.appendChild(aside);
      else doc.appendChild(aside);
    }
    return aside;
  }

  function setBusy(card, busy) {
    const check = card.querySelector('#numberfact-check');
    if (check) {
      check.disabled = busy;
      check.classList.toggle('is-busy', busy);
      check.setAttribute('aria-busy', busy ? 'true' : 'false');
    }
  }

  function showStatus(card, message, isSuccess) {
    const status = card.querySelector('#numberfact-status');
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
    status.classList.toggle('is-success', !!isSuccess);
  }

  function clearResult(card) {
    const result = card.querySelector('#numberfact-result');
    const status = card.querySelector('#numberfact-status');
    if (result) {
      result.hidden = true;
      result.textContent = '';
    }
    if (status) {
      status.hidden = true;
      status.textContent = '';
      status.classList.remove('is-success');
    }
  }

  function renderResult(card, data) {
    const result = card.querySelector('#numberfact-result');
    if (!result) return;
    result.hidden = false;
    result.textContent = '';
    const p = card.ownerDocument.createElement('p');
    p.textContent = data.fact;
    result.appendChild(p);
    if (data.number != null) {
      const meta = card.ownerDocument.createElement('p');
      meta.className = 'briefing-meta';
      meta.textContent = 'Number: ' + data.number;
      result.appendChild(meta);
    }
    if (data.factTruncated) {
      const note = card.ownerDocument.createElement('p');
      note.className = 'briefing-note';
      note.textContent = '(truncated)';
      result.appendChild(note);
    }
  }

  function attachNumberFactUi(env) {
    const doc = env && env.document;
    if (!doc) throw new Error('Number fact UI requires a document.');
    const card = ensureCard(doc);
    const form = card.querySelector('#numberfact-form');
    const clearBtn = card.querySelector('#numberfact-clear');
    let busy = false;

    async function onSubmit(event) {
      if (event && event.preventDefault) event.preventDefault();
      if (busy) return;
      busy = true;
      setBusy(card, true);
      showStatus(card, 'Fetching a number fact…', false);
      try {
        const api = env.DaymarkNumberFact || root.DaymarkNumberFact;
        if (!api || typeof api.fetchesNumberFact !== 'function') {
          throw new Error('Number fact service is unavailable.');
        }
        const readBounded = env.readBoundedText || (root.DaymarkResponseBody && root.DaymarkResponseBody.readBoundedText);
        if (typeof readBounded !== 'function') throw new Error('Response reader is unavailable.');
        const fetchImpl = env.fetch || (typeof fetch !== 'undefined' ? fetch : null);
        if (typeof fetchImpl !== 'function') throw new Error('Fetch is unavailable.');
        const data = await api.fetchesNumberFact(fetchImpl, readBounded);
        renderResult(card, data);
        showStatus(card, 'Number fact loaded.', true);
      } catch (err) {
        clearResult(card);
        const message = err && err.message ? err.message : 'Could not load a number fact.';
        showStatus(card, message, false);
      } finally {
        busy = false;
        setBusy(card, false);
      }
    }

    function onClear(event) {
      if (event && event.preventDefault) event.preventDefault();
      clearResult(card);
    }

    if (form && form.addEventListener) form.addEventListener('submit', onSubmit);
    if (clearBtn && clearBtn.addEventListener) clearBtn.addEventListener('click', onClear);

    return { card: card, detach: function () {} };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { attachNumberFactUi: attachNumberFactUi };
  root.DaymarkNumberFactUi = { attachNumberFactUi: attachNumberFactUi };

  // Auto-attach in browser when DOM is ready and the global is present.
  if (typeof document !== 'undefined' && document.readyState !== 'loading') {
    try { attachNumberFactUi({ document: document, fetch: typeof fetch !== 'undefined' ? fetch : null }); } catch (e) { /* ignore */ }
  } else if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      try { attachNumberFactUi({ document: document, fetch: typeof fetch !== 'undefined' ? fetch : null }); } catch (e) { /* ignore */ }
    });
  }
})(typeof self !== 'undefined' ? self : this);
