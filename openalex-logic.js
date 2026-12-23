(function (root) {
  'use strict';

  // Keyless fresh open-access research glance card for the Daymark web
  // prototype, powered by the free public OpenAlex API (api.openalex.org:
  // no API key, no account, no maintainer backend). Stateless like every
  // other glance card: no DOM, no storage, so it is directly unit-testable
  // and safe to reuse. There is NO user text input at all: the request URL
  // is a single pinned constant, so nothing user-supplied can ever reach
  // the endpoint. The parser is fail-closed on the required core (clean
  // OpenAlex work id, clean bounded title, strict calendar publication
  // date, confirmed open-access flag) while dirty optional fields (doi
  // link, authors, venue, citation count) degrade to null instead of
  // rejecting the whole result set. Nothing is ever persisted on the
  // device, and no third-party images are rendered.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.openalex.org/works?filter=is_oa:true&sort=publication_date:desc&per_page=24&select=id,doi,title,publication_date,authorships,primary_location,cited_by_count,open_access',
    sourcePageUrl: 'https://openalex.org',
    maxWorks: 24,
    maxRendered: 8,
    maxTitleChars: 300,
    maxAuthorChars: 120,
    maxVenueChars: 150,
    maxAuthors: 3,
    maxAuthorships: 60,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    parsesWorks: parsesWorks,
    sortsWorks: sortsWorks,
    classifiesError: classifyError,
    fetchesFreshResearch: fetchFreshResearch
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkOpenAlex = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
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

  function isTwoDigits(value, index) {
    const a = value.charCodeAt(index);
    const b = value.charCodeAt(index + 1);
    return a >= 48 && a <= 57 && b >= 48 && b <= 57;
  }

  function digitPair(value, index) {
    return (value.charCodeAt(index) - 48) * 10 + (value.charCodeAt(index + 1) - 48);
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function daysInMonth(year, month) {
    const table = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month === 2 && isLeapYear(year)) return 29;
    return table[month - 1];
  }

  // Strict 'YYYY-MM-DD' with real-calendar validation.
  function isStrictDate(value) {
    if (typeof value !== 'string' || value.length !== 10) return false;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return false;
    if (!isTwoDigits(value, 0) || !isTwoDigits(value, 5) || !isTwoDigits(value, 8)) return false;
    const year = digitPair(value, 0) * 100 + digitPair(value, 2);
    const month = digitPair(value, 5);
    const day = digitPair(value, 8);
    if (year < 1000 || year > 2100) return false;
    if (month < 1 || month > 12) return false;
    if (day < 1 || day > daysInMonth(year, month)) return false;
    return true;
  }

  // Clean 'https://openalex.org/W' + digits id, validated char by char.
  function parsesWorkId(value) {
    const prefix = 'https://openalex.org/W';
    if (typeof value !== 'string') return null;
    if (value.lastIndexOf(prefix, 0) !== 0) return null;
    const suffix = value.slice(prefix.length);
    if (suffix.length < 1 || suffix.length > 12) return null;
    let parsed = 0;
    for (let i = 0; i < suffix.length; i += 1) {
      const code = suffix.charCodeAt(i);
      if (code < 48 || code > 57) return null;
      parsed = parsed * 10 + (code - 48);
      if (parsed > 1000000000000) return null;
    }
    if (parsed < 1) return null;
    return { url: value, numericId: parsed };
  }

  // Clean doi link pinned onto https://doi.org/ with a bounded suffix.
  function parsesDoi(value) {
    const prefix = 'https://doi.org/';
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') return null;
    if (value.lastIndexOf(prefix, 0) !== 0) return null;
    const suffix = value.slice(prefix.length);
    if (suffix.length < 6 || suffix.length > 160) return null;
    if (suffix.indexOf('//') !== -1) return null;
    for (let i = 0; i < suffix.length; i += 1) {
      const code = suffix.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const upper = code >= 65 && code <= 90;
      const lower = code >= 97 && code <= 122;
      const punct = code === 46 || code === 95 || code === 47 || code === 40
        || code === 41 || code === 58 || code === 45 || code === 59;
      if (!digit && !upper && !lower && !punct) return null;
    }
    return value;
  }

  function parsesAuthors(value) {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value) || value.length < 1 || value.length > api.maxAuthorships) return null;
    const names = [];
    for (let i = 0; i < value.length && names.length < api.maxAuthors; i += 1) {
      const entry = value[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const author = entry.author;
      if (!author || typeof author !== 'object' || Array.isArray(author)) return null;
      const name = cleanBounded(author.display_name, api.maxAuthorChars);
      if (name === null) return null;
      names.push(name);
    }
    if (names.length < 1) return null;
    return names;
  }

  function parsesVenue(value) {
    if (value === null || value === undefined) return null;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const source = value.source;
    if (source === null || source === undefined) return null;
    if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
    return cleanBounded(source.display_name, api.maxVenueChars);
  }

  function parsesWork(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const id = parsesWorkId(value.id);
    if (id === null) return null;
    const title = cleanBounded(value.title, api.maxTitleChars);
    if (title === null) return null;
    if (!isStrictDate(value.publication_date)) return null;
    const access = value.open_access;
    if (!access || typeof access !== 'object' || Array.isArray(access)) return null;
    if (access.is_oa !== true) return null;
    const doi = parsesDoi(value.doi);
    const authors = parsesAuthors(value.authorships);
    const venue = parsesVenue(value.primary_location);
    let citations = null;
    if (isIntInRange(value.cited_by_count, 0, 1000000000)) {
      citations = value.cited_by_count;
    }
    return {
      id: id.url,
      numericId: id.numericId,
      title: title,
      date: value.publication_date,
      doiUrl: doi,
      authors: authors,
      venue: venue,
      citations: citations
    };
  }

  function parsesWorks(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The OpenAlex response was malformed.');
    }
    const results = payload.results;
    if (!Array.isArray(results) || results.length > api.maxWorks) {
      throw new Error('The OpenAlex response was malformed.');
    }
    const clean = [];
    let dropped = 0;
    for (let i = 0; i < results.length; i += 1) {
      const parsed = parsesWork(results[i]);
      if (parsed === null) {
        dropped += 1;
        continue;
      }
      clean.push(parsed);
    }
    if (results.length > 0 && clean.length < 1) {
      throw new Error('The OpenAlex response was malformed.');
    }
    return { works: clean, dropped: dropped };
  }

  function sortsWorks(works) {
    if (!Array.isArray(works)) {
      throw new Error('The OpenAlex response was malformed.');
    }
    return works.slice().sort(function (a, b) {
      if (a.date > b.date) return -1;
      if (a.date < b.date) return 1;
      return b.numericId - a.numericId;
    });
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public OpenAlex API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The OpenAlex API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The OpenAlex API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The OpenAlex data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The OpenAlex data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The OpenAlex card is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The OpenAlex data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The OpenAlex data was too large to read safely. Try again later.',
      malformedMessage: 'The OpenAlex response was malformed.',
      timeoutMessage: 'The OpenAlex request timed out.',
      streamRequiredMessage: 'The OpenAlex data could not be read.'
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
      throw new Error('The OpenAlex request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The OpenAlex response was malformed.');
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

  async function fetchFreshResearch(fetchImpl) {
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
      const url = api.endpoint;
      if (url !== api.endpoint || url.lastIndexOf('https://', 0) !== 0) {
        throw new Error('The OpenAlex response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      const parsed = parsesWorks(result.payload);
      cancelResponse(result.response);
      const ordered = sortsWorks(parsed.works);
      const shown = ordered.slice(0, api.maxRendered);
      return {
        total: parsed.works.length,
        dropped: parsed.dropped,
        omitted: Math.max(0, ordered.length - shown.length),
        shown: shown,
        sourceUrl: api.sourcePageUrl
      };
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
