(function (root) {
  'use strict';

  // Keyless Open Library books spotlight glance card for the Daymark web
  // prototype, powered by the free public Open Library subject API
  // (openlibrary.org: no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. There is NO user text input
  // at all: the request URL is built only from a single pinned endpoint
  // prefix plus a locally drawn subject from a pinned whitelist, so
  // nothing user-supplied can ever reach the endpoint. The parser is
  // fail-closed on the required core of every book entry (clean work key,
  // clean bounded title) while dirty optional fields (authors, first
  // publish year, edition count, cover) degrade to null or to an empty
  // list instead of rejecting the entry. The cover image URL is never
  // accepted from the API: it is built locally from a validated numeric
  // cover id onto the pinned covers.openlibrary.org prefix. Dirty
  // entries are dropped with an honest count; a payload with zero clean
  // entries is refused. Nothing is ever persisted on the device, and no
  // third-party image hosts are rendered: the only image prefix ever
  // produced lives on the same provider family.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://openlibrary.org/subjects/',
    endpointSuffix: '.json?limit=12',
    imagePrefix: 'https://covers.openlibrary.org/b/id/',
    imageSuffix: '-M.jpg',
    sourcePageUrl: 'https://openlibrary.org',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxTitleChars: 300,
    maxNameChars: 120,
    maxAuthors: 3,
    maxBooks: 12,
    subjects: [
      'adventure',
      'fantasy',
      'history',
      'humor',
      'love',
      'philosophy',
      'poetry',
      'science'
    ],
    rng: null,
    picksSubject: picksSubject,
    buildsEndpoint: buildsEndpoint,
    parsesWorkKey: parsesWorkKey,
    parsesAuthors: parsesAuthors,
    parsesCoverUrl: parsesCoverUrl,
    parsesWork: parsesWork,
    parsesWorks: parsesWorks,
    picksWork: picksWork,
    classifiesError: classifyError,
    fetchesWork: fetchWork
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkOpenLibrary = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    if (value.charAt(0) === ' ' || value.charAt(value.length - 1) === ' ') return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  function isIntInRange(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= min && value <= max;
  }

  // Deterministic local subject draw: only the pinned whitelist can ever
  // be requested, so the URL stays inside the pinned host.
  function picksSubject(rng) {
    const draw = typeof rng === 'function'
      ? rng()
      : (typeof root.Math === 'object' && root.Math && typeof root.Math.random === 'function'
        ? root.Math.random()
        : 0);
    const value = isFinite(draw) ? draw : 0;
    const bounded = value >= 0 && value < 1 ? value : 0;
    const index = Math.floor(bounded * api.subjects.length);
    return api.subjects[index >= 0 && index < api.subjects.length ? index : 0];
  }

  function buildsEndpoint(subject) {
    for (let i = 0; i < api.subjects.length; i += 1) {
      if (api.subjects[i] === subject) {
        return api.endpoint + subject + api.endpointSuffix;
      }
    }
    return null;
  }

  // The work key must echo the strict /works/OL{digits}W shape. Anything
  // else is refused so the detail link can never leave the pinned host.
  function parsesWorkKey(value) {
    if (typeof value !== 'string') return null;
    if (value.length < 10 || value.length > 20) return null;
    if (value.lastIndexOf('/works/OL', 0) !== 0) return null;
    if (value.charAt(value.length - 1) !== 'W') return null;
    const digits = value.slice(9, value.length - 1);
    if (digits.length < 1 || digits.length > 10) return null;
    for (let i = 0; i < digits.length; i += 1) {
      const code = digits.charCodeAt(i);
      if (code < 48 || code > 57) return null;
    }
    return value;
  }

  // A clean list of author names. Dirty entries are skipped; the list
  // degrades to null when nothing clean survives.
  function parsesAuthors(value) {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value)) return null;
    const entries = [];
    for (let i = 0; i < value.length && entries.length < api.maxAuthors; i += 1) {
      const item = value[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const name = cleanBounded(item.name, api.maxNameChars);
      if (name === null) continue;
      entries.push(name);
    }
    return entries.length > 0 ? entries : null;
  }

  // The cover URL is built locally from a validated numeric cover id and
  // pinned onto the provider's own image host. It is never taken from
  // the API, so no foreign URL can ever be rendered.
  function parsesCoverUrl(value) {
    if (!isIntInRange(value, 1, 1000000000000)) return null;
    return api.imagePrefix + String(value) + api.imageSuffix;
  }

  function parsesWork(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const key = parsesWorkKey(raw.key);
    if (key === null) return null;
    const title = cleanBounded(raw.title, api.maxTitleChars);
    if (title === null) return null;
    return {
      key: key,
      title: title,
      authors: parsesAuthors(raw.authors),
      firstPublishYear: isIntInRange(raw.first_publish_year, 1000, 2100) ? raw.first_publish_year : null,
      editionCount: isIntInRange(raw.edition_count, 0, 1000000) ? raw.edition_count : null,
      coverUrl: parsesCoverUrl(raw.cover_id)
    };
  }

  function parsesWorks(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.works)) {
      throw new Error('The Open Library response was malformed.');
    }
    if (payload.works.length < 1 || payload.works.length > api.maxBooks) {
      throw new Error('The Open Library response was malformed.');
    }
    const survivors = [];
    let dropped = 0;
    for (let i = 0; i < payload.works.length; i += 1) {
      const work = parsesWork(payload.works[i]);
      if (work === null) dropped += 1;
      else survivors.push(work);
    }
    if (survivors.length < 1) {
      throw new Error('The Open Library response had no readable books.');
    }
    return { works: survivors, dropped: dropped };
  }

  // Deterministic local pick via an injectable rng (never Math.random
  // inside tests); falls back to Math.random only when no rng is set.
  function picksWork(works, rng) {
    if (!Array.isArray(works) || works.length < 1) {
      throw new Error('The Open Library response was malformed.');
    }
    const draw = typeof rng === 'function'
      ? rng()
      : (typeof root.Math === 'object' && root.Math && typeof root.Math.random === 'function'
        ? root.Math.random()
        : 0);
    const value = isFinite(draw) ? draw : 0;
    const bounded = value >= 0 && value < 1 ? value : 0;
    const index = Math.floor(bounded * works.length);
    return works[index >= 0 && index < works.length ? index : 0];
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Open Library API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Open Library API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Open Library API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Open Library data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('no readable books') !== -1) {
      return 'The Open Library data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Open Library books are unavailable in this environment.';
    }
    return null;
  }

  function readResponseBounded(response) {
    const responseBodyModule = (typeof require === 'function')
      ? require('./response-body-logic.js')
      : (root.DaymarkResponseBody || null);
    const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
      ? responseBodyModule.readBoundedText
      : null;
    if (!readBoundedText) throw new Error('The Open Library data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The Open Library data was too large to read safely. Try again later.',
      malformedMessage: 'The Open Library response was malformed.',
      timeoutMessage: 'The Open Library request timed out.',
      streamRequiredMessage: 'The Open Library data could not be read.'
    });
  }

  async function fetchJson(url, fetchImpl, controller) {
    const init = {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { 'Accept': 'application/json' }
    };
    if (controller) init.signal = controller.signal;
    const response = await fetchImpl(url, init);
    if (!response || typeof response !== 'object') {
      throw new Error('The Open Library request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The Open Library response was malformed.');
    }
  }

  function cancelResponse(response) {
    if (response && response.body && typeof response.body.cancel === 'function') {
      try {
        const cancellation = response.body.cancel();
        if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
      } catch (error) {
        // the caller already has its answer; the stream cleanup is best-effort
      }
    }
  }

  async function fetchWork(fetchImpl, rng) {
    if (typeof fetchImpl !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    let controller = null;
    let timer = null;
    if (typeof root.AbortController === 'function') {
      controller = new root.AbortController();
      timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
    }
    try {
      const subject = picksSubject(typeof rng === 'function' ? rng : (typeof api.rng === 'function' ? api.rng : null));
      const url = buildsEndpoint(subject);
      if (url === null || url.lastIndexOf('https://openlibrary.org/subjects/', 0) !== 0) {
        throw new Error('The Open Library response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      const parsed = parsesWorks(result.payload);
      const picked = picksWork(parsed.works, null);
      picked.subject = subject;
      picked.dropped = parsed.dropped;
      picked.total = parsed.works.length;
      return picked;
    } catch (error) {
      const friendly = classifyError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (controller && typeof root.clearTimeout === 'function') {
        try { root.clearTimeout(timer); } catch (cleanupError) { /* best effort */ }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
