(function (root) {
  'use strict';

  // Keyless rocket-launch countdown glance card for the Daymark web
  // prototype, powered by the free public Launch Library 2 API
  // (ll.thespacedevs.com: no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no
  // storage, so it is directly unit-testable and safe to reuse. There
  // is NO user text input at all: the request URL is a single pinned
  // constant that loads the next upcoming launches, so nothing
  // user-supplied can ever reach the endpoint. The parser is
  // fail-closed: a clean bounded id, a clean bounded name and a
  // strictly calendar-checked UTC launch timestamp are the required
  // core of every entry, and every other field degrades honestly to
  // null instead of being trusted. The card is deliberately
  // text-only: the API serves mission artwork from a third-party
  // CDN, so no image URL is ever produced or rendered. Dirty entries
  // are dropped with an honest count; a payload with zero clean
  // entries is refused. Nothing is ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=8&hide_recent_previous=true',
    sourcePageUrl: 'https://ll.thespacedevs.com',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxNameChars: 300,
    maxEntries: 8,
    parsesNet: parsesNet,
    parsesLaunch: parsesLaunch,
    parsesLaunches: parsesLaunches,
    sortsLaunches: sortsLaunches,
    classifiesError: classifyError,
    fetchesLaunches: fetchLaunches
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkRockets = api;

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

  // The launch id is a UUID-shaped hex string with dashes on Launch
  // Library 2. Anything outside that charset is refused outright.
  function parsesId(value) {
    const id = cleanBoundedSet(value, 64, '-');
    if (id === null) return null;
    for (let i = 0; i < id.length; i += 1) {
      const code = id.charCodeAt(i);
      const isHex = (code >= 48 && code <= 57) || (code >= 97 && code <= 102) || (code >= 65 && code <= 70);
      if (!isHex && code !== 45) return null;
    }
    return id;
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

  // The net timestamp must be a strict calendar-checked
  // 'YYYY-MM-DDTHH:MM:SSZ' UTC stamp. No regex, no Date parsing: every
  // character is validated by char code and every month/day/hour/
  // minute/second pair is range-checked, so malformed stamps can
  // never be rendered.
  function parsesNet(value) {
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
    if (year < 2000 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > daysInMonth(year, month)) return null;
    if (hour > 23 || minute > 59 || second > 60) return null;
    return value;
  }

  // A string field degrades to null when the API leaves it out or
  // serves it dirty; nothing dirty is ever echoed to the card.
  function safePath(object, keys, maxRaw) {
    let current = object;
    for (let i = 0; i < keys.length; i += 1) {
      if (!current || typeof current !== 'object' || Array.isArray(current)) return null;
      current = current[keys[i]];
    }
    return cleanBounded(current, maxRaw);
  }

  function parsesLaunch(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const id = parsesId(raw.id);
    const name = cleanBounded(raw.name, api.maxNameChars);
    const net = parsesNet(raw.net);
    if (id === null || name === null || net === null) return null;
    const status = raw.status && typeof raw.status === 'object' && !Array.isArray(raw.status) ? raw.status : null;
    const pad = raw.pad && typeof raw.pad === 'object' && !Array.isArray(raw.pad) ? raw.pad : null;
    return {
      id: id,
      name: name,
      net: net,
      status: status === null ? null : cleanBounded(status.name, 60),
      provider: safePath(raw, ['launch_service_provider', 'name'], 200),
      rocket: safePath(raw, ['rocket', 'configuration', 'name'], 200),
      rocketVariant: safePath(raw, ['rocket', 'configuration', 'variant'], 100),
      pad: pad === null ? null : cleanBounded(pad.name, 120),
      location: pad === null ? null : safePath(pad, ['location', 'name'], 200)
    };
  }

  function parsesLaunches(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The launch API response was malformed.');
    }
    const results = payload.results;
    if (!Array.isArray(results)) {
      throw new Error('The launch API response was malformed.');
    }
    if (results.length < 1 || results.length > api.maxEntries) {
      throw new Error('The launch API response was malformed.');
    }
    const survivors = [];
    let dropped = 0;
    for (let i = 0; i < results.length; i += 1) {
      const entry = parsesLaunch(results[i]);
      if (entry === null) dropped += 1;
      else survivors.push(entry);
    }
    if (survivors.length < 1) {
      throw new Error('The launch API response had no readable launches.');
    }
    return { launches: sortsLaunches(survivors), dropped: dropped };
  }

  // Newest calendar first means soonest launch first: the next rocket
  // off the pad leads the card. The sort is stable and purely local.
  function sortsLaunches(launches) {
    return launches.slice(0).sort(function (a, b) {
      if (a.net === b.net) return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      return a.net < b.net ? -1 : 1;
    });
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public launch API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The launch API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The launch API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The launch data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('no readable launches') !== -1) {
      return 'The launch data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The launch schedule is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The launch data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The launch data was too large to read safely. Try again later.',
      malformedMessage: 'The launch API response was malformed.',
      timeoutMessage: 'The launch request timed out.',
      streamRequiredMessage: 'The launch data could not be read.'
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
      throw new Error('The launch request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The launch API response was malformed.');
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

  async function fetchLaunches(fetchImpl) {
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
      if (url.lastIndexOf('https://ll.thespacedevs.com/', 0) !== 0) {
        throw new Error('The launch API response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      const parsed = parsesLaunches(result.payload);
      parsed.total = parsed.launches.length;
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
