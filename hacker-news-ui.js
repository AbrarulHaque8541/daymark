(function (root) {
  'use strict';

  // Hacker News front-page glance UI wiring for the web prototype, fed
  // by the public Hacker News Search API on Algolia. A deliberately
  // stateless card: nothing is saved on this device, so there is no
  // storage key, no boot-time storage reads, and Clear only empties the
  // view. The card markup is injected here instead of being hand-placed
  // in index.html, so index.html keeps its minimal, guard-friendly
  // surface. Mirrors the tide-ui.js lifecycle: attachHackerNewsUi(env)
  // is fully injectable for unit tests, with an internal busy-guard.

  const CARD_ID = 'hackernews-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Hacker News card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'hackernews-heading');
    aside.setAttribute('aria-describedby', 'hackernews-description');

    const heading = doc.createElement('h2');
    heading.id = 'hackernews-heading';
    heading.textContent = 'Hacker News front page glance';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'hackernews-description';
    description.textContent = "The top stories on the Hacker News front page right now, from the public Hacker News Search API (no account, no API key). Stories link to their discussion threads; external links are https-only. Fetched on demand, directly over HTTPS. This card does not save anything on your device, online or offline.";
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'hackernews-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'List the current Hacker News front page');

    const checkButton = doc.createElement('button');
    checkButton.id = 'hackernews-check';
    checkButton.className = 'button button-primary';
    checkButton.setAttribute('type', 'submit');
    checkButton.textContent = 'Check front page';
    checkButton.setAttribute('title', 'List the current Hacker News front page');
    checkButton.setAttribute('aria-label', 'List the current Hacker News front page');
    form.appendChild(checkButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'hackernews-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.textContent = 'Clear';
    clearButton.setAttribute('title', 'Clear the Hacker News view');
    clearButton.setAttribute('aria-label', 'Clear the Hacker News view');
    form.appendChild(clearButton);

    aside.appendChild(form);

    const statusLine = doc.createElement('p');
    statusLine.id = 'hackernews-status';
    statusLine.className = 'feed-status';
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.setAttribute('aria-atomic', 'true');
    aside.appendChild(statusLine);

    const result = doc.createElement('div');
    result.id = 'hackernews-result';
    result.className = 'feed-list';
    result.setAttribute('aria-live', 'polite');
    aside.appendChild(result);

    const anchor = (doc.getElementById('tide-card') || doc.getElementById('asteroid-card')
      || doc.getElementById('rnm-card') || doc.getElementById('rhyme-card')
      || doc.getElementById('swapi-card') || doc.getElementById('ghibli-card')
      || doc.getElementById('origin-card') || doc.getElementById('card-draw-card')
      || doc.getElementById('name-card') || doc.getElementById('art-card')
      || doc.getElementById('duck-card') || doc.getElementById('bookshelf-card')
      || doc.getElementById('poem-card') || doc.getElementById('trivia-card')
      || doc.getElementById('qibla-card') || doc.getElementById('hijri-card')
      || doc.getElementById('prayer-times-card') || doc.getElementById('space-news-card')
      || doc.getElementById('iss-card') || doc.getElementById('earthquake-card')
      || doc.getElementById('country-card') || doc.getElementById('weather-card'));
    if (anchor && anchor.parentNode && typeof anchor.parentNode.insertBefore === 'function') {
      anchor.parentNode.insertBefore(aside, anchor.nextSibling);
    } else if (doc.body && typeof doc.body.appendChild === 'function') {
      doc.body.appendChild(aside);
    }
    return aside;
  }

  function attachHackerNewsUi(env) {
    if (!env || !env.document) throw new Error('attachHackerNewsUi requires a document.');
    const doc = env.document;
    const win = env.window || root;
    const api = env.hackerNewsApi || win.DaymarkHackerNews || root.DaymarkHackerNews || null;
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    const card = ensureCard(doc);

    const element = (id) => doc.getElementById(id);
    const formEl = element('hackernews-form');
    const checkEl = element('hackernews-check');
    const clearEl = element('hackernews-clear');
    const statusEl = element('hackernews-status');
    const resultEl = element('hackernews-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = isBusy;
      if (checkEl) {
        checkEl.disabled = isBusy;
        if (checkEl.classList && typeof checkEl.classList.toggle === 'function') checkEl.classList.toggle('is-busy', isBusy);
        checkEl.setAttribute('aria-busy', isBusy ? 'true' : 'false');
      }
    }

    function status(message, isSuccess) {
      if (statusEl) {
        statusEl.textContent = message;
        if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
          statusEl.classList.toggle('is-success', isSuccess === true);
        }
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

    async function onCheck() {
      if (busy) return;
      if (!api || typeof api.fetchesFrontPage !== 'function') {
        status('The Hacker News glance is unavailable in this environment.');
        return;
      }
      if (!fetchImpl) {
        status('Could not load the front page: fetch is unavailable in this browser.');
        return;
      }
      setBusy(true);
      try {
        const listing = await api.fetchesFrontPage(fetchImpl);
        render(listing);
        status('Updated · ' + now().slice(0, 16).replace('T', ' ')
          + ' UTC · nothing saved on this device', true);
      } catch (error) {
        const message = error && error.message ? error.message : 'unknown error';
        const friendly = typeof api.classifiesError === 'function'
          ? api.classifiesError(error)
          : null;
        status(friendly ? friendly : 'Could not load the front page: ' + message, false);
        clearResult();
      } finally {
        setBusy(false);
      }
    }

    function addLine(text, points) {
      const line = doc.createElement('p');
      line.className = 'feed-list-item';
      const textNode = doc.createTextNode(text);
      line.appendChild(textNode);
      if (typeof points === 'number' && points > 0) {
        line.classList.add('has-points');
        const bar = doc.createElement('span');
        bar.className = 'points-bar';
        bar.setAttribute('aria-hidden', 'true');
        const pct = Math.min(100, Math.round((points / 500) * 100));
        bar.style.width = pct + '%';
        bar.style.maxWidth = '120px';
        line.appendChild(bar);
      }
      if (resultEl.appendChild) resultEl.appendChild(line);
      return line;
    }

    function addLink(href, text) {
      const link = doc.createElement('a');
      link.className = 'feed-list-item';
      link.setAttribute('href', href);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('aria-label', text + ' (opens in new tab)');
      link.textContent = text;
      if (resultEl.appendChild) resultEl.appendChild(link);
      return link;
    }

    function render(listing) {
      if (!resultEl || !listing) return;
      clearResult();
      if (resultEl.classList && typeof resultEl.classList.remove === 'function') {
        resultEl.classList.remove('is-empty');
      }
      if (!listing.items || listing.items.length === 0) {
        addLine('The Hacker News front page is empty right now.');
        return;
      }
      for (let i = 0; i < listing.items.length; i += 1) {
        const item = listing.items[i];
        const title = item.display.truncated ? item.display.text + '…' : item.display.text;
        addLine(String(i + 1) + '. ' + title + ' · ' + item.points
          + (item.points === 1 ? ' point' : ' points') + ' · '
          + item.comments + (item.comments === 1 ? ' comment' : ' comments')
          + ' · by ' + item.author, item.points);
        addLink(item.discussionUrl, 'Discussion for: ' + title);
        if (item.url) {
          addLink(item.url, 'Story link: ' + item.url);
        }
      }
      if (listing.omitted > 0) {
        addLine('(+' + listing.omitted + ' more front-page stories not shown.)');
      }
      if (api && api.docUrl && doc.createElement) {
        const link = doc.createElement('a');
        link.className = 'feed-list-item';
        link.setAttribute('href', api.docUrl);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute('aria-label', 'Hacker News Search API documentation (opens in new tab)');
        link.textContent = 'Hacker News Search API documentation (hn.algolia.com)';
        if (resultEl.appendChild) resultEl.appendChild(link);
      }
      addLine('From the public Hacker News Search API (no account, no API key), fetched over HTTPS and shown read-only.');
    }

    function onClear() {
      if (busy) return;
      clearResult();
      status('Cleared. Tap Check front page for the latest stories.', false);
    }

    function onSubmit(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onCheck();
    }

    function onClearClick(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      onClear();
    }

    if (formEl) formEl.addEventListener('submit', onSubmit);
    if (checkEl) checkEl.addEventListener('click', onSubmit);
    if (clearEl) clearEl.addEventListener('click', onClearClick);

    return {
      onCheck: onCheck,
      onClear: onClear,
      detach() {
        setBusy(false);
      }
    };
  }

  const api = { attachHackerNewsUi: attachHackerNewsUi, ensureCard: ensureCard, CARD_ID: CARD_ID };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkHackerNewsUi = api;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => api.attachHackerNewsUi({});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
