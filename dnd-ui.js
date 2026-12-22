(function (root) {
  'use strict';

  // D&D 5e spell codex glance UI wiring for the web prototype, powered by
  // the keyless public SRD API at www.dnd5eapi.co. A deliberately stateless
  // card: nothing is saved on this device, so there is no storage key, no
  // boot-time storage reads, and Clear only empties the view. The card
  // markup is injected here instead of being hand-placed in index.html.
  // Mirrors the meme-ui.js lifecycle: attachDndUi(env) is fully injectable
  // for unit tests, with an internal busy-guard for concurrency. There is
  // NO user text input at all: the request URLs are pinned constants and
  // the pick is made locally.

  const CARD_ID = 'dnd-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Spell codex card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'dnd-heading');
    aside.setAttribute('aria-describedby', 'dnd-description');

    const heading = doc.createElement('h2');
    heading.id = 'dnd-heading';
    heading.textContent = 'Spell codex';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'dnd-description';
    description.textContent = 'Draw one spell from the free public D&D 5e SRD API (no account, no API key). The pick runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'dnd-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Draw a D&D 5e spell');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'dnd-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Draw a spell from the D&D 5e SRD API');
    refreshButton.textContent = 'Draw a spell';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'dnd-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current spell from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'dnd-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Draw a spell to pull from the public SRD catalogue. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'dnd-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('meme-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachDndUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.dndApi || (typeof root.DaymarkDnd !== 'undefined' ? root.DaymarkDnd : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const rng = typeof env.rng === 'function' ? env.rng : () => Math.random();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('dnd-refresh');
    const clearEl = element('dnd-clear');
    const formEl = element('dnd-form');
    const statusEl = element('dnd-status');
    const resultEl = element('dnd-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (refreshEl) {
        refreshEl.disabled = busy;
        if (refreshEl.classList && typeof refreshEl.classList.toggle === 'function') refreshEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (formEl && formEl.setAttribute) formEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      if (statusEl && statusEl.setAttribute) statusEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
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

    function capText(text, maxChars) {
      if (typeof text !== 'string') return '';
      if (text.length <= maxChars) return text;
      return text.slice(0, Math.max(1, maxChars - 1)) + '\u2026';
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesSpell !== 'function') {
        status('The spell codex is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not reach the spell codex: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesSpell(fetchImpl, rng);
        render(result);
        status('Drawn \u00b7 ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC \u00b7 nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not reach the spell codex: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function addLine(text, className) {
      const line = doc.createElement('p');
      line.className = className || 'feed-list-item';
      line.textContent = text;
      if (resultEl.appendChild) resultEl.appendChild(line);
      return line;
    }

    function render(spell) {
      if (!resultEl || !spell) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine(spell.name, 'feed-list-title');
      addLine('Level ' + spell.level + (spell.school ? ' \u00b7 ' + spell.school : ''), 'feed-list-item');
      if (!spell.school) {
        addLine('School not reported by the API.', 'feed-list-item');
      }

      addLine(spell.range ? 'Range \u00b7 ' + spell.range : 'Range not reported by the API.', 'feed-list-item');
      addLine(spell.castingTime ? 'Casting time \u00b7 ' + spell.castingTime : 'Casting time not reported by the API.', 'feed-list-item');
      addLine(spell.duration ? 'Duration \u00b7 ' + spell.duration : 'Duration not reported by the API.', 'feed-list-item');

      if (spell.components && spell.components.length > 0) {
        let componentLine = 'Components \u00b7 ' + spell.components.join(', ');
        if (spell.components.indexOf('M') !== -1 && spell.material) {
          componentLine += ' (M: ' + capText(spell.material, 180) + ')';
        }
        addLine(componentLine, 'feed-list-item');
      } else {
        addLine('Components not reported by the API.', 'feed-list-item');
      }

      if (spell.concentration === true) addLine('Requires concentration.', 'feed-list-item');
      if (spell.ritual === true) addLine('Can be cast as a ritual.', 'feed-list-item');

      if (spell.description && spell.description.length > 0) {
        const shown = Math.min(spell.description.length, 3);
        for (let i = 0; i < shown; i += 1) {
          addLine(capText(spell.description[i], 400), 'feed-list-item');
        }
        if (spell.description.length > shown) {
          addLine('...' + (spell.description.length - shown) + ' more description paragraphs on the source page.', 'feed-list-item');
        }
      } else {
        addLine('Description not reported by the API.', 'feed-list-item');
      }

      if (spell.higherLevel && spell.higherLevel.length > 0) {
        addLine('At higher levels: ' + capText(spell.higherLevel[0], 300), 'feed-list-item');
      }

      if (spell.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', spell.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open the D&D 5e API site (opens in new context)');
        link.textContent = 'Browse the D&D 5e SRD API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Draw a spell to draw again.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onRefresh();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (refreshEl) refreshEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onRefresh: onRefresh,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachDndUi: attachDndUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDndUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachDndUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
