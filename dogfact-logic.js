(function (root) {
  'use strict';

  // Keyless dog-fact glance card for the Daymark web prototype, powered by
  // the public Dog API (https://dogapi.dog/api/v2/facts, no API key, no
  // account, no maintainer backend). Stateless like catfact-logic.js and
  // meal-logic.js: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. One tap returns one random dog fact.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://dogapi.dog/api/v2/facts',
    maxPayloadBytes: 256 * 1024,
    maxFactChars: 400,
    buildsDogFactUrl: buildDogFactUrl,
    buildsRequestInit: buildRequestInit,
    parsesDogFact: parseDogFact,
    classifiesError: classifyDogFactError,
    fetchesDogFact: fetchDogFact
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDogFact = api;

  function buildDogFactUrl() {
    return api.endpointBase;
  }

  function buildRequestInit() {
    return {
      cache: 'no-store'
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

  // dogapi.dog answers with a JSON:API envelope:
  // {"data":[{"id":"...","type":"fact","attributes":{"body":"..."}}]}
  // The parser is fail-closed: non-object payload, missing/empty data array,
  // non-object record, missing/empty/dirty body string, or control characters
  // all reject. An oversized fact is shortened with an honest truncation flag.
  function parseDogFact(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The dog fact response was malformed.');
    }
    if (!Array.isArray(payload.data) || payload.data.length < 1) {
      throw new Error('The dog fact API returned no fact. Try again in a moment.');
    }
    const record = payload.data[0];
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('The dog fact response was malformed.');
    }
    const attributes = record.attributes;
    if (!attributes || typeof attributes !== 'object' || Array.isArray(attributes)) {
      throw new Error('The dog fact response was malformed.');
    }
    const body = attributes.body;
    if (typeof body !== 'string' || !body.trim()) {
      throw new Error('The dog fact response was malformed.');
    }
    if (hasBadControlChars(body)) {
      throw new Error('The dog fact response was malformed.');
    }
    const shaped = truncateText(body.trim(), api.maxFactChars);
    if (!shaped.text) {
      throw new Error('The dog fact response was malformed.');
    }
    const id = typeof record.id === 'string' && record.id.trim()
      ? record.id.trim().slice(0, 80)
      : '';
    return {
      id: id,
      fact: shaped.text,
      truncated: shaped.truncated
    };
  }

  function classifyDogFactError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public dog fact API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The dog fact endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The dog fact API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The dog fact API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The dog fact response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The dog fact response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The dog fact glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchDogFact(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildDogFactUrl();
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The dog fact request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The dog fact response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The dog fact response was too large to read safely. Try again later.',
        malformedMessage: 'The dog fact response was malformed.',
        timeoutMessage: 'The dog fact request timed out.',
        streamRequiredMessage: 'The dog fact response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The dog fact response was malformed.');
      }
      const parsed = parseDogFact(payload);
      parsed.url = url;
      return parsed;
    } catch (error) {
      const friendly = classifyDogFactError(error);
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
