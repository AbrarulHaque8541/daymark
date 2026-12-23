(function (root) {
  'use strict';

  // Bundesliga matchday scoreboard glance UI wiring for the web prototype,
  // powered by the keyless public OpenLigaDB API (api.openligadb.de). A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the uni-ui.js lifecycle:
  // attachBundesligaUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is a single pinned constant. Team crests are
  // deliberately not rendered because the API serves them from
  // third-party hosts: this card is text-only.

  const CARD_ID = 'bundesliga-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Bundesliga card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'bundesliga-heading');
    aside.setAttribute('aria-describedby', 'bundesliga-description');

    const heading = doc.createElement('h2');
    heading.id = 'bundesliga-heading';
    heading.textContent = 'Bundesliga matchday';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'bundesliga-description';
    description.textContent = 'Read the current Bundesliga matchday from the free public OpenLigaDB API (no account, no API key). The scoreboard runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'bundesliga-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load the current Bundesliga matchday');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'bundesliga-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load the current matchday scoreboard');
    refreshButton.textContent = 'Load matchday';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'bundesliga-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current scoreboard from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'bundesliga-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load matchday to pull from the public OpenLigaDB API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'bundesliga-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('uni-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function formatTimestamp(timestamp) {
    if (typeof timestamp !== 'string' || timestamp.length !== 20) return '';
    return timestamp.slice(0, 16).replace('T', ' ') + ' UTC';
  }

  function scoreLabel(match) {
    if (!match.finished || !match.finalScore) return null;
    return match.finalScore.pointsTeam1 + ' : ' + match.finalScore.pointsTeam2;
  }

  function attachBundesligaUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.bundesligaApi || (typeof root.DaymarkBundesliga !== 'undefined' ? root.DaymarkBundesliga : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('bundesliga-refresh');
    const clearEl = element('bundesliga-clear');
    const formEl = element('bundesliga-form');
    const statusEl = element('bundesliga-status');
    const resultEl = element('bundesliga-result');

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

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesMatchday !== 'function') {
        status('The Bundesliga card is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not reach the Bundesliga API: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesMatchday(fetchImpl);
        render(result);
        status('Loaded \u00b7 ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC \u00b7 nothing saved on this device', true);
        if (statusEl && typeof statusEl.focus === 'function') statusEl.focus();
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not reach the Bundesliga API: ' + message, false);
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

    function renderMatch(match) {
      const score = scoreLabel(match);
      let line = match.team1.name + ' vs ' + match.team2.name;
      if (score) line = match.team1.name + ' ' + score + ' ' + match.team2.name;
      addLine(line, 'feed-list-item');
      addLine(formatTimestamp(match.timestamp)
        + (match.finished ? ' \u00b7 final' : ' \u00b7 scheduled'), 'feed-list-item feed-list-domain');
      if (match.goals !== null && match.goals.length > 0) {
        const last = match.goals[match.goals.length - 1];
        let goalLine = last.scorer + ' ' + last.minute + "'"
          + ' (' + last.scoreTeam1 + ':' + last.scoreTeam2 + ')';
        if (last.penalty) goalLine += ' penalty';
        if (last.ownGoal) goalLine += ' own goal';
        if (last.overtime) goalLine += ' overtime';
        addLine('Latest goal \u00b7 ' + goalLine, 'feed-list-item');
      }
    }

    function render(draw) {
      if (!resultEl || !draw) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      let title = 'Bundesliga matchday';
      if (draw.matchday) title += ' \u00b7 ' + draw.matchday;
      if (draw.season) title += ' (' + draw.season + '/' + String(draw.season + 1).slice(2) + ')';
      addLine(title, 'feed-list-title');
      if (draw.total < 1) {
        addLine('No matches are scheduled on the current matchday.', 'feed-list-item');
      } else {
        let countLine = draw.total + ' verified match' + (draw.total === 1 ? '' : 'es')
          + ' received \u00b7 showing ' + draw.shown.length + '.';
        if (draw.dropped > 0) countLine += ' Dropped ' + draw.dropped + ' malformed entr'
          + (draw.dropped === 1 ? 'y' : 'ies') + '.';
        if (draw.omitted > 0) countLine += ' Omitted ' + draw.omitted + ' later match'
          + (draw.omitted === 1 ? '' : 'es') + '.';
        addLine(countLine, 'feed-list-item');
        for (let i = 0; i < draw.shown.length; i += 1) {
          renderMatch(draw.shown[i]);
        }
      }
      if (draw.sourceUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', draw.sourceUrl);
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('title', 'Open the OpenLigaDB API page (opens in new context)');
        link.textContent = 'Browse the OpenLigaDB API (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Load matchday to load again.', false);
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

  const api = { attachBundesligaUi: attachBundesligaUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkBundesligaUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachBundesligaUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
