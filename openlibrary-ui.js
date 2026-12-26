(function (root) {
  'use strict';

  // Open Library books spotlight glance UI wiring for the web prototype,
  // powered by the keyless public Open Library subject API
  // (openlibrary.org). A deliberately stateless card: nothing is saved
  // on this device, so there is no storage key, no boot-time storage
  // reads, and Clear only empties the view. The card markup is injected
  // here instead of being hand-placed in index.html. Mirrors the
  // yugioh-ui.js lifecycle: attachOpenLibraryUi(env) is fully injectable
  // for unit tests, with an internal busy-guard for concurrency. There
  // is NO user text input at all: the request URL is a pinned endpoint
  // plus a locally drawn whitelist subject. The cover image is rendered
  // only from the pinned same-provider covers prefix, lazy and
  // no-referrer, and degrades to a text line when the API serves none.

  const CARD_ID = 'openlibrary-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Open Library card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'openlibrary-heading');
    aside.setAttribute('aria-describedby', 'openlibrary-description');

    const heading = doc.createElement('h2');
    heading.id = 'openlibrary-heading';
    heading.textContent = 'Open Library books spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'openlibrary-description';
    description.textContent = 'Pull one open-library book profile from the free public Open Library subject API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'openlibrary-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a random Open Library book');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'openlibrary-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a random Open Library book');
    refreshButton.textContent = 'Load book';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'openlibrary-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current book from the spotlight');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'openlibrary-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load book to pull from the public Open Library API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'openlibrary-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Open Library book result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('yugioh-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachOpenLibraryUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.openLibraryApi || (typeof root.DaymarkOpenLibrary !== 'undefined' ? root.DaymarkOpenLibrary : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('openlibrary-refresh');
    const clearEl = element('openlibrary-clear');
    const formEl = element('openlibrary-form');
    const statusEl = element('openlibrary-status');
    const resultEl = element('openlibrary-result');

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

    function setStatus(message, isError) {
      if (statusEl && statusEl.classList && typeof statusEl.classList.toggle === "function") {
        statusEl.classList.toggle("is-success", !isError && message.indexOf("Loaded ") === 0);
      }
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', !!isError);
      }
    }

    function clearResults() {
      if (resultEl) {
        resultEl.textContent = '';
        if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
          resultEl.classList.add('is-empty');
        }
      }
      setStatus('Cleared. Nothing was saved on this device.', false);
    }

    function renderWork(work) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      const item = doc.createElement('article');
      item.className = 'feed-item openlibrary-item';

      const title = doc.createElement('h3');
      title.className = 'openlibrary-title';
      title.textContent = work.title;
      item.appendChild(title);

      const metaParts = [];
      if (Array.isArray(work.authors) && work.authors.length > 0) metaParts.push(work.authors.join(', '));
      if (typeof work.firstPublishYear === 'number') metaParts.push('First published ' + work.firstPublishYear);
      if (typeof work.editionCount === 'number') metaParts.push(work.editionCount + (work.editionCount === 1 ? ' edition' : ' editions'));
      const meta = doc.createElement('p');
      meta.className = 'openlibrary-meta';
      meta.textContent = metaParts.length > 0 ? metaParts.join(' \u00b7 ') : 'Details not reported by the API';
      item.appendChild(meta);

      if (work.coverUrl && work.coverUrl.lastIndexOf('https://covers.openlibrary.org/b/id/', 0) === 0) {
        const image = doc.createElement('img');
        image.className = 'openlibrary-cover';
        image.src = work.coverUrl;
        image.alt = 'Cover of the book ' + work.title;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        item.appendChild(image);
      } else {
        const noImage = doc.createElement('p');
        noImage.className = 'openlibrary-no-cover';
        noImage.textContent = 'Cover not reported by the API';
        item.appendChild(noImage);
      }

      if (work.subject) {
        const subjectLine = doc.createElement('p');
        subjectLine.className = 'openlibrary-subject';
        subjectLine.textContent = 'Subject: ' + work.subject;
        item.appendChild(subjectLine);
      }

      if (typeof work.dropped === 'number' && work.dropped > 0) {
        const dropped = doc.createElement('p');
        dropped.className = 'openlibrary-dropped';
        dropped.textContent = 'Dropped ' + work.dropped + ' unreadable' + (work.dropped === 1 ? ' entry' : ' entries') + ' reported by the API.';
        item.appendChild(dropped);
      }

      const source = doc.createElement('p');
      source.className = 'openlibrary-source';
      const link = doc.createElement('a');
      link.href = 'https://openlibrary.org';
      link.textContent = 'Source: Open Library (free public API)';
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
      link.setAttribute('aria-label', 'Open the Open Library website in a new tab');
      source.appendChild(link);
      item.appendChild(source);

      resultEl.appendChild(item);
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesWork !== 'function') {
        setStatus('The Open Library books are unavailable in this environment.', true);
        return;
      }
      setBusy(true);
      setStatus('Loading a book from the Open Library API...', false);
      try {
        const work = await api.fetchesWork(fetchImpl);
        renderWork(work);
        setStatus('Loaded ' + work.title + ' at ' + now() + '. Nothing is saved on this device.', false);
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The Open Library book could not load. Check your connection and try again.', true);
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

  const ui = { CARD_ID: CARD_ID, attachOpenLibraryUi: attachOpenLibraryUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkOpenLibraryUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
