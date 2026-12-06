(function (root) {
  'use strict';

  // Keyless name-stats glance card for the Daymark web prototype, powered by
  // the public agify.io open API (api.agify.io, no API key, no account, no
  // maintainer backend). Stateless like catfact-logic.js: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. One lookup returns a
  // sample-based median age estimate for a first name, or an honest "not
  // available yet" when the public sample has no age for that name.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://api.agify.io/',
    maxPayloadBytes: 256 * 1024,
    maxNameChars: 60,
    buildsNameStatsUrl: buildNameStatsUrl,
    normalizesName: normalizeName,
    parsesNameStats: parseNameStats,
    classifiesError: classifyNameStatsError,
    fetchesNameStats: fetchNameStats
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNameStats = api;

  // The name is normalized before it ever reaches a URL: trimmed, internal
  // whitespace collapsed, control characters refused, hard length cap, and at
  // least one letter required. Anything else is refused before any fetch.
  function normalizeName(rawName) {
    if (typeof rawName !== 'string') return null;
    let trimmed = '';
    let pendingSpace = false;
    for (let i = 0; i < rawName.length; i += 1) {
      const code = rawName.charCodeAt(i);
      if (code === 32 || code === 9 || code === 10 || code === 13) {
        if (trimmed.length > 0) pendingSpace = true;
        continue;
      }
      if (code < 32) return null; // other control characters are refused
      if (pendingSpace) {
        trimmed += ' ';
        pendingSpace = false;
      }
      trimmed += rawName.charAt(i);
    }
    if (!trimmed.length || trimmed.length > api.maxNameChars) return null;
    let hasLetter = false;
    for (let i = 0; i < trimmed.length; i += 1) {
      const code = trimmed.charCodeAt(i);
      if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code > 127) {
        hasLetter = true;
        break;
      }
    }
    if (!hasLetter) return null;
    return trimmed;
  }

  function buildNameStatsUrl(rawName) {
    const name = normalizeName(rawName);
    if (!name) {
      throw new Error('Enter a name made of letters (up to 60 characters) to look up.');
    }
    return api.endpointBase + '?name=' + encodeURIComponent(name);
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function isNonNegativeInteger(value) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= 0;
  }

  // agify answers with a {"name": "...", "count": N, "age": N-or-null} record.
  // The parser is fail-closed: a non-object payload, a missing or dirty name,
  // a missing or negative sample count, or an out-of-range age are all
  // rejected as malformed. age === null is honest data (the sample has no
  // age estimate yet) and is surfaced as ageKnown === false, never invented.
  function parseNameStats(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The name stats response was malformed.');
    }
    if (typeof payload.name !== 'string' || !payload.name.trim() || hasBadControlChars(payload.name)) {
      throw new Error('The name stats response was malformed.');
    }
    if (!isNonNegativeInteger(payload.count) || payload.count > 1000000000) {
      throw new Error('The name stats response was malformed.');
    }
    let age = null;
    if (payload.age !== null && payload.age !== undefined) {
      if (!isNonNegativeInteger(payload.age) || payload.age < 1 || payload.age > 150) {
        throw new Error('The name stats response was malformed.');
      }
      age = payload.age;
    }
    const shaped = truncateText(payload.name.trim(), api.maxNameChars);
    if (!shaped.text) {
      throw new Error('The name stats response was malformed.');
    }
    return {
      name: shaped.text,
      nameTruncated: shaped.truncated,
      count: payload.count,
      age: age,
      ageKnown: age !== null
    };
  }

  function classifyNameStatsError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public agify API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The name stats endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The agify API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The agify API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The name stats response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The name stats response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The name stats glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchNameStats(fetch, rawName) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildNameStatsUrl(rawName);
    let response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The name stats request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The name stats response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The name stats response was too large to read safely. Try again later.',
        malformedMessage: 'The name stats response was malformed.',
        timeoutMessage: 'The name stats request timed out.',
        streamRequiredMessage: 'The name stats response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The name stats response was malformed.');
      }
      const record = parseNameStats(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyNameStatsError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (response && response.body && typeof response.body.cancel === 'function') {
        try {
          const cancellation = response.body.cancel();
          if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(() => {});
        } catch (error) {
          // the caller already has its answer; the stream cleanup is best-effort
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
