(function (root) {
  'use strict';

  // Rocket-launch countdown UI wiring for the web prototype, powered
  // by the keyless public Launch Library 2 API (ll.thespacedevs.com).
  // A deliberately stateless card: nothing is saved on this device,
  // so there is no storage key, no boot-time storage reads, and Clear
  // only empties the view. The card markup is injected here instead
  // of being hand-placed in index.html. Mirrors the hogwarts-ui.js
  // lifecycle: attachRocketsUi(env) is fully injectable for unit
  // tests, with an internal busy-guard for concurrency. There is NO
  // user text input at all: the request URL is a pinned endpoint
  // constant. The card is deliberately text-only: the API serves
  // mission artwork from a third-party CDN, so no image element is
  // ever created, and every missing optional field degrades to an
  // honest text line.

  const CARD_ID = 'rockets-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Launch card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'rockets-heading');
    aside.setAttribute('aria-describedby', 'rockets-description');

    const heading = doc.createElement('h2');
    heading.id = 'rockets-heading';
    heading.textContent = 'Rocket launch schedule';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'rockets-description';
    description.textContent = 'Pull the next upcoming rocket launches from the free public Launch Library 2 API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'rockets-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load the next upcoming rocket launches');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'rockets-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load the next upcoming rocket launches');
    refreshButton.textContent = 'Load launches';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'rockets-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current launch schedule from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'rockets-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load launches to pull from the public Launch Library 2 API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'rockets-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Rocket launch schedule result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('hogwarts-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  // Locale-free UTC rendering: the API already serves UTC stamps, so
  // the card shows the exact net time without any local timezone
  // arithmetic that could differ across devices.
  function formatsNet(net) {
    if (typeof net !== 'string' || net.length !== 20) return '';
    return net.slice(0, 16).replace('T', ' ') + ' UTC';
  }

  function attachRocketsUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.rocketsApi || (typeof root.DaymarkRockets !== 'undefined' ? root.DaymarkRockets : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('rockets-refresh');
    const clearEl = element('rockets-clear');
    const formEl = element('rockets-form');
    const statusEl = element('rockets-status');
    const resultEl = element('rockets-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (refreshEl) {
        refreshEl.disabled = busy;
        if (refreshEl.classList && typeof refreshEl.classList.toggle === 'function') refreshEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (formEl && formEl.setAttribute) formEl.setAttribute('aria-busy', busy ? 'true' : 'false');
    }

    function setStatus(message, isError, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', !!isError);
        statusEl.classList.toggle('is-success', !!isSuccess && !isError);
      }
    }

    function clearResults() {
      if (resultEl) {
        resultEl.textContent = '';
        if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
          resultEl.classList.add('is-empty');
        }
      }
      setStatus('Cleared. Nothing was saved on this device.', false, false);
    }

    function textLine(className, message) {
      const line = doc.createElement('p');
      line.className = className;
      line.textContent = message;
      return line;
    }

    function renderLaunches(launches, dropped) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      for (let i = 0; i < launches.length; i += 1) {
        const launch = launches[i];
        const item = doc.createElement('article');
        item.className = 'feed-item rockets-item';

        if (item.setAttribute) {
          item.setAttribute('aria-label', launch.name + ', ' + formatsNet(launch.net));
        }

        const title = doc.createElement('h3');
        title.className = 'rockets-title';
        title.textContent = launch.name;
        item.appendChild(title);

        item.appendChild(textLine('rockets-net', formatsNet(launch.net) || 'Launch time not reported by the API'));

        item.appendChild(textLine('rockets-status', typeof launch.status === 'string'
          ? 'Status: ' + launch.status
          : 'Status not reported by the API'));

        const rocketParts = [];
        if (typeof launch.rocket === 'string') rocketParts.push(launch.rocket);
        if (typeof launch.rocketVariant === 'string') rocketParts.push(launch.rocketVariant);
        if (rocketParts.length > 0) item.appendChild(textLine('rockets-rocket', 'Rocket: ' + rocketParts.join(' ')));

        if (typeof launch.provider === 'string') {
          item.appendChild(textLine('rockets-provider', 'Provider: ' + launch.provider));
        }

        const placeParts = [];
        if (typeof launch.pad === 'string') placeParts.push(launch.pad);
        if (typeof launch.location === 'string') placeParts.push(launch.location);
        if (placeParts.length > 0) item.appendChild(textLine('rockets-place', 'From ' + placeParts.join(', ')));

        resultEl.appendChild(item);
      }

      if (typeof dropped === 'number' && dropped > 0) {
        resultEl.appendChild(textLine('rockets-dropped',
          'Dropped ' + dropped + ' unreadable' + (dropped === 1 ? ' entry' : ' entries') + ' reported by the API.'));
      }
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesLaunches !== 'function') {
        setStatus('The launch schedule is unavailable in this environment.', true, false);
        return;
      }
      setBusy(true);
      setStatus('Loading the next launches from the public Launch Library 2 API...', false, false);
      try {
        const parsed = await api.fetchesLaunches(fetchImpl);
        renderLaunches(parsed.launches, parsed.dropped);
        setStatus('Loaded ' + parsed.launches.length + (parsed.launches.length === 1 ? ' launch' : ' launches')
          + ' at ' + now() + '. Nothing is saved on this device.', false, true);
      if (statusEl && typeof statusEl.focus === 'function') {
        statusEl.focus();
      }
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The launch schedule could not load. Check your connection and try again.', true, false);
      } finally {
        setBusy(false);
      }
    }

    const submitHandler = function (event) {
      event.preventDefault();
      onRefresh();
    };

    if (formEl && typeof formEl.addEventListener === 'function') {
      formEl.addEventListener('submit', submitHandler);
    }
    if (clearEl && typeof clearEl.addEventListener === 'function') {
      clearEl.addEventListener('click', function () { clearResults(); });
    }

    return {
      onRefresh: onRefresh,
      onClear: clearResults,
      detach() {
        if (formEl && typeof formEl.removeEventListener === 'function') {
          formEl.removeEventListener('submit', submitHandler);
        }
      }
    };
  }

  const ui = { CARD_ID: CARD_ID, formatsNet: formatsNet, attachRocketsUi: attachRocketsUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkRocketsUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
