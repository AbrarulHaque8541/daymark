(function (root) {
  'use strict';

  // Daily chess puzzle glance UI wiring for the web prototype. A deliberately
  // stateless card: nothing is saved on this device, so there is no storage
  // key, no boot-time storage reads, and Clear only empties the view. The
  // card markup is injected here instead of being hand-placed in index.html.
  // Mirrors the postal-ui.js module style: attachChessUi(env) is fully
  // injectable for unit tests.

  const CARD_ID = 'chess-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('chess card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    if (typeof aside.setAttribute === 'function') aside.setAttribute('aria-labelledby', 'chess-heading');

    const topline = doc.createElement('div');
    topline.className = 'briefing-topline';
    const dot = doc.createElement('span');
    dot.className = 'briefing-dot';
    if (typeof dot.setAttribute === 'function') dot.setAttribute('aria-hidden', 'true');
    topline.appendChild(dot);
    aside.appendChild(topline);

    const heading = doc.createElement('h2');
    heading.id = 'chess-heading';
    heading.textContent = 'Chess puzzle glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'chess-description';
    description.textContent = 'The request goes to the public Lichess puzzle API (lichess.org) only after you tap Load. No account or API key. Nothing is saved on this device, and the solution is never shown here.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'chess-form';
    form.className = 'feed-form';
    if (typeof form.setAttribute === 'function') form.setAttribute('novalidate', 'novalidate');

    const loadButton = doc.createElement('button');
    loadButton.id = 'chess-load';
    loadButton.className = 'button button-primary';
    if (typeof loadButton.setAttribute === 'function') loadButton.setAttribute('type', 'submit');
    loadButton.textContent = 'Load';
    if (typeof loadButton.setAttribute === 'function') loadButton.setAttribute('title', 'Load the daily puzzle from Lichess');
    form.appendChild(loadButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'chess-clear';
    clearButton.className = 'button button-quiet';
    if (typeof clearButton.setAttribute === 'function') clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    if (typeof clearButton.setAttribute === 'function') clearButton.setAttribute('title', 'Clear the chess puzzle view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'chess-status';
    statusLine.className = 'feed-status';
    if (typeof statusLine.setAttribute === 'function') {
      statusLine.setAttribute('role', 'status');
      statusLine.setAttribute('aria-live', 'polite');
      statusLine.setAttribute('aria-atomic', 'true');
    }
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'chess-result';
    result.className = 'feed-list';
    if (typeof result.setAttribute === 'function') result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = typeof doc.getElementById === 'function'
      ? (doc.getElementById('postal-card') || doc.getElementById('country-card')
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

  function attachChessUi(env) {
    if (!env || !env.document) throw new Error('attachChessUi requires a document.');
    const doc = env.document;
    const win = env.window || null;
    const chessApi = 'chessApi' in env ? env.chessApi : (root.DaymarkChess || null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = typeof env.fetch === 'function' ? env.fetch
      : (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    const element = (id) => (typeof doc.getElementById === 'function' ? doc.getElementById(id) : null);
    const buttonEl = element('chess-load');
    const formEl = element('chess-form');
    const statusEl = element('chess-status');
    const resultEl = element('chess-result');
    const clearEl = element('chess-clear');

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

    function describeThemes(themes) {
      if (!Array.isArray(themes) || themes.length === 0) return 'No themes published';
      return themes.join(', ');
    }

    function render(record) {
      if (!resultEl || !record) return;
      clearResult();

      const item = doc.createElement('div');
      item.className = 'feed-item';

      const title = doc.createElement('span');
      title.className = 'feed-item-title';
      title.textContent = 'Daily puzzle \u00b7 rating ' + record.rating;
      item.appendChild(title);

      const detail = doc.createElement('span');
      detail.className = 'feed-item-date';
      detail.textContent = record.perfName
        ? (record.perfName + (record.clock ? ' \u00b7 ' + record.clock : '') + ' \u00b7 played ' + record.plays + ' times')
        : ('Played ' + record.plays + ' times');
      item.appendChild(detail);

      const position = doc.createElement('p');
      position.className = 'feed-item-summary';
      position.textContent = 'Position: ' + record.fen;
      item.appendChild(position);

      const themes = doc.createElement('p');
      themes.className = 'feed-item-summary';
      themes.textContent = 'Themes: ' + describeThemes(record.themes);
      item.appendChild(themes);

      const actions = doc.createElement('p');
      actions.className = 'feed-item-summary';
      const link = doc.createElement('a');
      link.className = 'feed-item-link';
      link.textContent = 'Solve on Lichess';
      if (typeof link.setAttribute === 'function') {
        link.setAttribute('href', record.link);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('target', '_blank');
      }
      actions.appendChild(link);
      item.appendChild(actions);

      resultEl.appendChild(item);
    }

    async function onLoad() {
      if (busy) return;
      if (!chessApi || typeof chessApi.fetchChess !== 'function') {
        status('Chess puzzle loading is unavailable.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the puzzle: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const record = await chessApi.fetchChess(fetchImpl, { now: now });
        render(record);
        status('Updated \u00b7 ' + record.fetchedAt.slice(0, 16).replace('T', ' ')
          + ' UTC \u00b7 not saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof chessApi.classifyChessError === 'function'
          ? chessApi.classifyChessError(error)
          : null;
        status(friendly ? friendly : 'Could not load the puzzle: ' + message);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Load to fetch the daily puzzle again.');
    }

    if (!chessApi || typeof chessApi.fetchChess !== 'function') {
      status('Chess puzzle loading is unavailable.');
    } else if (!fetchImpl) {
      status('Could not load the puzzle: fetch is unavailable in this browser.');
    } else {
      status('Tap Load to fetch the daily puzzle from the public Lichess API.');
    }

    if (formEl && typeof formEl.addEventListener === 'function') {
      formEl.addEventListener('submit', (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        return onLoad();
      });
    }
    if (buttonEl && typeof buttonEl.addEventListener === 'function') {
      buttonEl.addEventListener('click', () => { onLoad(); });
    }
    if (clearEl && typeof clearEl.addEventListener === 'function') {
      clearEl.addEventListener('click', () => { onClear(); });
    }

    return {
      onLoad,
      onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachChessUi, ensureCard, CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkChessUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => attachChessUi({ document: document, window: window });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
