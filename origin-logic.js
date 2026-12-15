(function (root) {
  'use strict';

  // Keyless name-origin glance card for the Daymark web prototype, powered by
  // the public nationalize.io open API (api.nationalize.io, no API key, no
  // account, no maintainer backend). Stateless like name-stats-logic.js: no
  // DOM, no storage, so it is directly unit-testable and safe to reuse. One
  // lookup returns the public sample's most likely countries of origin for a
  // personal name, with probabilities, or an honest "no prediction yet" when
  // the public sample has nothing for that name.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://api.nationalize.io/',
    maxPayloadBytes: 256 * 1024,
    maxNameChars: 40,
    maxCountries: 5,
    buildsOriginUrl: buildOriginUrl,
    normalizesName: normalizeName,
    parsesOrigin: parseOrigin,
    classifiesError: classifyOriginError,
    fetchesOrigin: fetchOrigin
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkOrigin = api;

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

  function buildOriginUrl(rawName) {
    const name = normalizeName(rawName);
    if (!name) {
      throw new Error('Enter a name made of letters (up to 40 characters) to look up.');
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

  function isCountryId(value) {
    if (typeof value !== 'string' || value.length !== 2) return false;
    for (let i = 0; i < 2; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 65 || code > 90) return false; // exactly two uppercase A-Z letters
    }
    return true;
  }

  function isProbability(value) {
    return typeof value === 'number' && isFinite(value) && value >= 0 && value <= 1;
  }

  // Rounds a value (already in percent units) to one decimal place, half away
  // from zero (so 58.6851 -> 58.7 and -12.25 -> -12.3 via the sign trick;
  // probabilities are never negative here, but the helper stays correct).
  function roundToOneDecimal(value) {
    const scaled = value * 10;
    const sign = scaled < 0 ? -1 : 1;
    return sign * Math.round(Math.abs(scaled)) / 10;
  }

  // nationalize answers with a {"name":"...","count":N,"country":[
  //   {"country_id":"IN","probability":0.586}, ...]} record. The parser is
  // fail-closed: a non-object payload, a missing or dirty name, a missing or
  // negative sample count, or any dirty country entry (wrong id shape,
  // out-of-range probability) rejects the whole payload as malformed. An
  // EMPTY country array is honest data (the sample has no prediction yet)
  // and is surfaced as predicted === false, never invented. The list is
  // sorted by probability (descending) and capped at api.maxCountries.
  function parseOrigin(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The name origin response was malformed.');
    }
    if (typeof payload.name !== 'string' || !payload.name.trim() || hasBadControlChars(payload.name)) {
      throw new Error('The name origin response was malformed.');
    }
    if (!isNonNegativeInteger(payload.count) || payload.count > 1000000000) {
      throw new Error('The name origin response was malformed.');
    }
    if (!Array.isArray(payload.country)) {
      throw new Error('The name origin response was malformed.');
    }
    const countries = [];
    for (let i = 0; i < payload.country.length; i += 1) {
      const entry = payload.country[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error('The name origin response was malformed.');
      }
      if (!isCountryId(entry.country_id) || !isProbability(entry.probability)) {
        throw new Error('The name origin response was malformed.');
      }
      countries.push({ countryId: entry.country_id, probability: entry.probability });
    }
    countries.sort(function (a, b) { return b.probability - a.probability; });
    const capped = countries.slice(0, api.maxCountries);
    const shaped = truncateText(payload.name.trim(), api.maxNameChars);
    if (!shaped.text) {
      throw new Error('The name origin response was malformed.');
    }
    for (let i = 0; i < capped.length; i += 1) {
      capped[i].percent = roundToOneDecimal(capped[i].probability * 100);
    }
    return {
      name: shaped.text,
      nameTruncated: shaped.truncated,
      count: payload.count,
      countries: capped,
      predicted: capped.length > 0
    };
  }

  function classifyOriginError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public nationalize API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The name origin endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The nationalize API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The nationalize API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The name origin response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The name origin response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The name origin glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchOrigin(fetch, rawName) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildOriginUrl(rawName);
    let response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The name origin request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The name origin response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The name origin response was too large to read safely. Try again later.',
        malformedMessage: 'The name origin response was malformed.',
        timeoutMessage: 'The name origin request timed out.',
        streamRequiredMessage: 'The name origin response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The name origin response was malformed.');
      }
      const record = parseOrigin(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyOriginError(error);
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
