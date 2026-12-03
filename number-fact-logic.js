(function (root) {
  'use strict';

  // Keyless number-fact glance card for the Daymark web prototype, powered by
  // the public numbersapi.com open API (no API key, no account, no maintainer
  // backend). Stateless: no DOM, no storage. One tap returns one random trivia
  // fact about a number.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://numbersapi.com/random/trivia?json',
    maxPayloadBytes: 256 * 1024,
    maxFactChars: 400,
    buildsNumberFactUrl: buildNumberFactUrl,
    buildsRequestInit: buildRequestInit,
    parsesNumberFact: parseNumberFact,
    classifiesError: classifyNumberFactError,
    fetchesNumberFact: fetchNumberFact
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNumberFact = api;

  function buildNumberFactUrl() {
    return api.endpointBase;
  }

  function buildRequestInit() {
    return {
      cache: 'no-store',
      headers: { 'Accept': 'application/json' }
    };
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

  function parseNumberFact(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The number fact response was malformed.');
    }
    if (payload.found === false) {
      throw new Error('The number fact API returned no fact. Try again in a moment.');
    }
    const text = payload.text;
    if (typeof text !== 'string' || !text.trim()) {
      throw new Error('The number fact response was malformed.');
    }
    if (hasBadControlChars(text)) {
      throw new Error('The number fact response was malformed.');
    }
    const shaped = truncateText(text.trim(), api.maxFactChars);
    if (!shaped.text) {
      throw new Error('The number fact response was malformed.');
    }
    const number = payload.number;
    return {
      fact: shaped.text,
      factTruncated: shaped.truncated,
      number: typeof number === 'number' || typeof number === 'string' ? String(number) : null
    };
  }

  function classifyNumberFactError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public number fact API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The number fact endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The number fact API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The number fact API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The number fact response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The number fact response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The number fact glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchNumberFact(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildNumberFactUrl();
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The number fact request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The number fact response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The number fact response was too large to read safely. Try again later.',
        malformedMessage: 'The number fact response was malformed.',
        timeoutMessage: 'The number fact request timed out.',
        streamRequiredMessage: 'The number fact response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The number fact response was malformed.');
      }
      const record = parseNumberFact(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyNumberFactError(error);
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
          // best-effort stream cleanup
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
