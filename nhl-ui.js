(function (root) {
  'use strict';

  // NHL scoreboard glance UI wiring for the web prototype, powered by the
  // keyless public NHL stats API (api-web.nhle.com). A deliberately
  // stateless card: nothing is saved on this device, so there is no
  // storage key, no boot-time storage reads, and Clear only empties the
  // view. The card markup is injected here instead of being hand-placed
  // in index.html, so index.html keeps its minimal, guard-friendly
  // surface. Mirrors the verse-ui.js lifecycle: attachNhlUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for
  // concurrency. There is NO user text input at all: the request URL is
  // a pinned constant inside nhl-logic.js.

  const CARD_ID = 'nhl-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('NHL card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'nhl-heading');
    aside.setAttribute('aria-describedby', 'nhl-description');

    const heading = doc.createElement('h2');
    heading.id = 'nhl-heading';
    heading.textContent = 'NHL scoreboard';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'nhl-description';
    description.textContent = 'See today\'s NHL games, scores and start times, from the free public NHL stats API (no account, no API key). The refresh runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'nhl-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Refresh the NHL scoreboard');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'nhl-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Refresh today\'s NHL scoreboard from the public stats API');
    refreshButton.textContent = 'Refresh scoreboard';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'nhl-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current scoreboard from the view');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'nhl-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Tap Refresh scoreboard to see today\'s games. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'nhl-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('verse-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachNhlUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.nhlApi || (typeof root.DaymarkNhl !== 'undefined' ? root.DaymarkNhl : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('nhl-refresh');
    const clearEl = element('nhl-clear');
    const formEl = element('nhl-form');
    const statusEl = element('nhl-status');
    const resultEl = element('nhl-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (refreshEl) {
        refreshEl.disabled = busy;
        if (refreshEl.classList && typeof refreshEl.classList.toggle === 'function') refreshEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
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
      if (!api || typeof api.fetchesScoreboard !== 'function') {
        status('The NHL scoreboard glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the scoreboard: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const result = await api.fetchesScoreboard(fetchImpl);
        render(result);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the scoreboard: ' + message, false);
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

    function stateLabel(state) {
      return (api && api.stateLabels && api.stateLabels[state]) || state;
    }

    function render(result) {
      if (!resultEl || !result) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      addLine('Games for ' + result.currentDate, 'feed-list-title');
      if (!result.games || result.games.length === 0) {
        addLine('No NHL games are listed for this date.', 'feed-list-meta');
      }
      for (let i = 0; i < result.games.length; i += 1) {
        const game = result.games[i];
        const hasScores = game.awayTeam.score !== null && game.homeTeam.score !== null;
        const headline = hasScores
          ? game.awayTeam.abbrev + ' ' + game.awayTeam.score + ' - ' + game.homeTeam.score + ' '
            + game.homeTeam.abbrev + ' · ' + stateLabel(game.gameState)
          : game.awayTeam.abbrev + ' vs ' + game.homeTeam.abbrev + ' · ' + stateLabel(game.gameState);
        addLine(headline, 'feed-list-item');
        addLine(game.awayTeam.name + ' vs ' + game.homeTeam.name + ' · '
          + (game.venue === null ? 'venue not reported' : game.venue) + ' · '
          + game.startTimeUTC.slice(11, 16) + ' UTC', 'feed-list-meta');
      }
      if (result.droppedCount > 0) {
        addLine('Dropped ' + result.droppedCount + ' results with incomplete data.', 'feed-list-meta');
      }
      if (result.omittedCount > 0) {
        addLine('Showing ' + result.shownCount + ' of ' + result.totalCleanCount
          + ' games; ' + result.omittedCount + ' omitted.', 'feed-list-meta');
      }
      if (api && api.sourcePageUrl) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.sourcePageUrl);
        link.textContent = 'Score data from api-web.nhle.com (no account, no API key)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Refresh scoreboard to load today\'s games again.', false);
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

  const api = { attachNhlUi: attachNhlUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNhlUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachNhlUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
