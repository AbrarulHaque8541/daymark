(function (root) {
  'use strict';

  // Keyless NASA image library glance card for the Daymark web
  // prototype, powered by the free public NASA Image and Video Library
  // API (images-api.nasa.gov: no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no
  // storage, so it is directly unit-testable and safe to reuse. There
  // is NO user text input at all: the request URL is a single pinned
  // constant that searches the library for a fixed term, so nothing
  // user-supplied can ever reach the endpoint. The parser is
  // fail-closed: a clean bounded archive id and a clean bounded title
  // are the required core of every entry, and every other field
  // degrades honestly to null instead of being trusted. Image links
  // are only ever accepted onto the pinned first-party asset host
  // (images-assets.nasa.gov) with a safe image extension. Dirty
  // entries are dropped with an honest count; a payload with zero
  // clean entries is refused. Nothing is ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://images-api.nasa.gov/search?q=nebula&media_type=image',
    sourcePageUrl: 'https://images.nasa.gov',
    imagePrefix: 'https://images-assets.nasa.gov/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxEntries: 8,
    maxScan: 100,
    maxTitleChars: 200,
    maxDescriptionChars: 600,
    parsesStamp: parsesStamp,
    parsesEntry: parsesEntry,
    parsesCollection: parsesCollection,
    sortsEntries: sortsEntries,
    classifiesError: classifyError,
    fetchesEntries: fetchEntries
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNasa = api;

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

  function cleanBoundedSet(value, maxRaw, allowedExtra) {
    const bounded = cleanBounded(value, maxRaw);
    if (bounded === null) return null;
    for (let i = 0; i < bounded.length; i += 1) {
      const code = bounded.charCodeAt(i);
      const isLower = code >= 97 && code <= 122;
      const isUpper = code >= 65 && code <= 90;
      const isDigit = code >= 48 && code <= 57;
      const isExtra = allowedExtra.indexOf(bounded.charAt(i)) !== -1;
      if (!isLower && !isUpper && !isDigit && !isExtra) return null;
    }
    return bounded;
  }

  function parsesId(value) {
    return cleanBoundedSet(value, 80, '._-');
  }

  function digits(value, index, count) {
    let parsed = 0;
    for (let i = 0; i < count; i += 1) {
      const code = value.charCodeAt(index + i);
      if (code < 48 || code > 57) return -1;
      parsed = parsed * 10 + (code - 48);
    }
    return parsed;
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function daysInMonth(year, month) {
    const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month === 2 && isLeapYear(year)) return 29;
    return lengths[month - 1];
  }

  function parsesStamp(value) {
    if (typeof value !== 'string' || value.length !== 20) return null;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return null;
    if (value.charAt(10) !== 'T' || value.charAt(13) !== ':') return null;
    if (value.charAt(16) !== ':' || value.charAt(19) !== 'Z') return null;
    const year = digits(value, 0, 4);
    const month = digits(value, 5, 2);
    const day = digits(value, 8, 2);
    const hour = digits(value, 11, 2);
    const minute = digits(value, 14, 2);
    const second = digits(value, 17, 2);
    if (year < 0 || month < 0 || day < 0 || hour < 0 || minute < 0 || second < 0) return null;
    if (year < 1900 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > daysInMonth(year, month)) return null;
    if (hour > 23 || minute > 59 || second > 60) return null;
    return value;
  }

  function safeLink(links) {
    if (!Array.isArray(links)) return null;
    for (let i = 0; i < links.length; i += 1) {
      const link = links[i];
      if (!link || typeof link !== 'object' || Array.isArray(link)) continue;
      const href = link.href;
      if (typeof href !== 'string') continue;
      if (href.lastIndexOf(api.imagePrefix, 0) !== 0) continue;
      if (href.indexOf('//', api.imagePrefix.length - 1) !== -1) continue;
      if (href.length > api.imagePrefix.length + 200) continue;
      const tail = href.slice(-5).toLowerCase();
      const ending = tail.charAt(0) === '.' ? tail : tail.slice(1);
      if (ending !== '.jpg' && ending !== '.png' && ending !== '.jpeg') continue;
      return href;
    }
    return null;
  }

  function parsesKeywords(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 8) return null;
    const words = [];
    for (let i = 0; i < value.length; i += 1) {
      const word = cleanBounded(value[i], 40);
      if (word === null) return null;
      words.push(word);
    }
    return words;
  }

  function parsesEntry(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const data = Array.isArray(raw.data) ? raw.data : null;
    if (data === null) return null;
    let meta = null;
    for (let i = 0; i < data.length; i += 1) {
      const candidate = data[i];
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
      if (parsesId(candidate.nasa_id) === null) continue;
      if (cleanBounded(candidate.title, api.maxTitleChars) === null) continue;
      meta = candidate;
      break;
    }
    if (meta === null) return null;
    return {
      id: parsesId(meta.nasa_id),
      title: cleanBounded(meta.title, api.maxTitleChars),
      stamp: parsesStamp(meta.date_created),
      center: cleanBounded(meta.center, 40),
      description: cleanBounded(meta.description, api.maxDescriptionChars),
      keywords: parsesKeywords(meta.keywords),
      image: safeLink(raw.links)
    };
  }

  function parsesCollection(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The image API response was malformed.');
    }
    const collection = payload.collection;
    if (!collection || typeof collection !== 'object' || Array.isArray(collection)) {
      throw new Error('The image API response was malformed.');
    }
    const items = collection.items;
    if (!Array.isArray(items) || items.length < 1 || items.length > api.maxScan) {
      throw new Error('The image API response was malformed.');
    }
    const survivors = [];
    let dropped = 0;
    for (let i = 0; i < items.length; i += 1) {
      const entry = parsesEntry(items[i]);
      if (entry === null) dropped += 1;
      else survivors.push(entry);
    }
    if (survivors.length < 1) {
      throw new Error('The image API response had no readable images.');
    }
    return { entries: sortsEntries(survivors), dropped: dropped, scanned: survivors.length + dropped };
  }

  function sortsEntries(entries) {
    return entries.slice(0).sort(function (a, b) {
      if (a.stamp === null && b.stamp === null) return compareIds(a, b);
      if (a.stamp === null) return 1;
      if (b.stamp === null) return -1;
      if (a.stamp === b.stamp) return compareIds(a, b);
      return a.stamp < b.stamp ? 1 : -1;
    });
  }

  function compareIds(a, b) {
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public image API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The image API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The image API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The image data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('no readable images') !== -1) {
      return 'The image data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The image spotlight is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The image data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The image data was too large to read safely. Try again later.',
      malformedMessage: 'The image API response was malformed.',
      timeoutMessage: 'The image request timed out.',
      streamRequiredMessage: 'The image data could not be read.'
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
      throw new Error('The image request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The image API response was malformed.');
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

  async function fetchEntries(fetchImpl) {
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
      if (url.lastIndexOf('https://images-api.nasa.gov/', 0) !== 0) {
        throw new Error('The image API response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      const parsed = parsesCollection(result.payload);
      parsed.total = parsed.entries.length;
      return parsed;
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
