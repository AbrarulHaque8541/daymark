(function (root) {
  'use strict';

  // NASA image spotlight UI wiring for the web prototype, powered by
  // the keyless public NASA Image and Video Library API
  // (images-api.nasa.gov). A deliberately stateless card: nothing is
  // saved on this device, so there is no storage key, no boot-time
  // storage reads, and Clear only empties the view. The card markup
  // is injected here instead of being hand-placed in index.html.
  // Mirrors the rockets-ui.js lifecycle: attachNasaUi(env) is fully
  // injectable for unit tests, with an internal busy-guard for
  // concurrency. There is NO user text input at all: the request URL
  // is a pinned endpoint constant. Images are only ever rendered from
  // the pinned first-party asset host the parser accepts, loaded
  // lazily without a referrer, and every missing optional field
  // degrades to an honest text line.

  const CARD_ID = 'nasa-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Image card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'nasa-heading');
    aside.setAttribute('aria-describedby', 'nasa-description');

    const heading = doc.createElement('h2');
    heading.id = 'nasa-heading';
    heading.textContent = 'NASA image spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'nasa-description';
    description.textContent = 'Pull a fresh spotlight of NASA space images from the free public NASA Image and Video Library API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'nasa-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a NASA image spotlight');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'nasa-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a NASA image spotlight');
    refreshButton.textContent = 'Load images';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'nasa-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current image spotlight from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'nasa-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load images to pull from the public NASA Image and Video Library API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'nasa-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'NASA image spotlight result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('rockets-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function formatsStamp(stamp) {
    if (typeof stamp !== 'string' || stamp.length !== 20) return '';
    return stamp.slice(0, 16).replace('T', ' ') + ' UTC';
  }

  function attachNasaUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.nasaApi || (typeof root.DaymarkNasa !== 'undefined' ? root.DaymarkNasa : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('nasa-refresh');
    const clearEl = element('nasa-clear');
    const formEl = element('nasa-form');
    const statusEl = element('nasa-status');
    const resultEl = element('nasa-result');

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

    function renderEntries(entries, dropped) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        const item = doc.createElement('article');
        item.className = 'feed-item nasa-item';

        if (item.setAttribute) {
          item.setAttribute('aria-label', entry.title + (typeof entry.stamp === 'string' ? ', ' + formatsStamp(entry.stamp) : ''));
        }

        // The image link was already validated onto the pinned
        // first-party asset host by the parser; render it lazily and
        // without a referrer.
        if (typeof entry.image === 'string') {
          const image = doc.createElement('img');
          image.className = 'nasa-image';
          image.setAttribute('src', entry.image);
          image.setAttribute('alt', entry.title);
          image.setAttribute('loading', 'lazy');
          image.setAttribute('referrerpolicy', 'no-referrer');
          item.appendChild(image);
        }

        const title = doc.createElement('h3');
        title.className = 'nasa-title';
        title.textContent = entry.title;
        item.appendChild(title);

        item.appendChild(textLine('nasa-stamp', formatsStamp(entry.stamp) || 'Capture date not reported by the API'));

        if (typeof entry.center === 'string') {
          item.appendChild(textLine('nasa-center', 'Center: ' + entry.center));
        }

        if (typeof entry.description === 'string') {
          item.appendChild(textLine('nasa-description', entry.description));
        }

        if (Array.isArray(entry.keywords) && entry.keywords.length > 0) {
          item.appendChild(textLine('nasa-keywords', 'Keywords: ' + entry.keywords.join(', ')));
        }

        resultEl.appendChild(item);
      }

      if (typeof dropped === 'number' && dropped > 0) {
        resultEl.appendChild(textLine('nasa-dropped',
          'Dropped ' + dropped + ' unreadable' + (dropped === 1 ? ' entry' : ' entries') + ' reported by the API.'));
      }
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesEntries !== 'function') {
        setStatus('The image spotlight is unavailable in this environment.', true, false);
        return;
      }
      setBusy(true);
      setStatus('Loading a fresh spotlight from the public NASA image library...', false, false);
      try {
        const parsed = await api.fetchesEntries(fetchImpl);
        renderEntries(parsed.entries, parsed.dropped);
        setStatus('Loaded ' + parsed.entries.length + (parsed.entries.length === 1 ? ' image' : ' images')
          + ' at ' + now() + '. Nothing is saved on this device.', false, true);
        if (statusEl && typeof statusEl.focus === 'function') {
          statusEl.focus();
        }
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The image spotlight could not load. Check your connection and try again.', true, false);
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

  const ui = { CARD_ID: CARD_ID, formatsStamp: formatsStamp, attachNasaUi: attachNasaUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkNasaUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
