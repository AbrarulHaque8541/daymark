(function (root) {
  'use strict';

  // Keyless cat-fact glance card for the Daymark web prototype, powered by
  // the public MeowFacts open API (meowfacts.herokuapp.com, no API key, no
  // account, no maintainer backend). Stateless like poem-logic.js: no DOM,
  // no storage, so it is directly unit-testable and safe to reuse. One tap
  // returns one random cat fact.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://meowfacts.herokuapp.com/',
    maxPayloadBytes: 256 * 1024,
    maxFactChars: 400,
    buildsCatFactUrl: buildCatFactUrl,
    parsesCatFact: parseCatFact,
    classifiesError: classifyCatFactError,
    fetchesCatFact: fetchCatFact
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCatFact = api;

  function buildCatFactUrl() {
    return api.endpointBase;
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

  // MeowFacts answers with a {"data": ["one fact"]} envelope. The parser is
  // fail-closed: anything that is not an object with a non-empty array whose
  // first entry is a clean, human-readable string is rejected as malformed.
  // An oversized fact is shortened with an honest truncation flag instead of
  // being hidden.
  function parseCatFact(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The cat fact response was malformed.');
    }
    if (!Array.isArray(payload.data) || payload.data.length < 1) {
      throw new Error('The cat fact API returned no fact. Try again in a moment.');
    }
    const fact = payload.data[0];
    if (typeof fact !== 'string' || !fact.trim()) {
      throw new Error('The cat fact response was malformed.');
    }
    if (hasBadControlChars(fact)) {
      throw new Error('The cat fact response was malformed.');
    }
    const shaped = truncateText(fact.trim(), api.maxFactChars);
    if (!shaped.text) {
      throw new Error('The cat fact response was malformed.');
    }
    return {
      fact: shaped.text,
      factTruncated: shaped.truncated
    };
  }

  function classifyCatFactError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public MeowFacts API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The cat fact endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The MeowFacts API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The MeowFacts API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The cat fact response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The cat fact response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The cat fact glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchCatFact(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildCatFactUrl();
    let response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The cat fact request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The cat fact response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The cat fact response was too large to read safely. Try again later.',
        malformedMessage: 'The cat fact response was malformed.',
        timeoutMessage: 'The cat fact request timed out.',
        streamRequiredMessage: 'The cat fact response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The cat fact response was malformed.');
      }
      const record = parseCatFact(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyCatFactError(error);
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
