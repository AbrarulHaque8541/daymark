(function (root) {
  'use strict';

  // Keyless Chuck Norris facts glance card for the Daymark web prototype,
  // powered by the public api.chucknorris.io (no API key, no account, no
  // maintainer backend). Stateless like dad-joke-logic.js: no DOM, no storage,
  // so it is directly unit-testable. One lookup returns a single fact with
  // an honest 400-character cap and disclosed truncation. Everything the API
  // returns is validated fail-closed.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.chucknorris.io/jokes/random',
    maxPayloadBytes: 256 * 1024,
    maxFactChars: 400,
    buildsNorrisUrl: buildNorrisUrl,
    buildsRequestInit: buildRequestInit,
    parsesNorris: parseNorris,
    classifiesError: classifyNorrisError,
    fetchesNorris: fetchNorris
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNorris = api;

  function buildRequestInit() {
    return { cache: 'no-store' };
  }

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  function buildNorrisUrl() {
    return api.endpoint;
  }

  function parseNorris(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The Chuck Norris response was malformed.');
    }
    const raw = payload.value;
    if (typeof raw !== 'string' || !raw.trim() || hasBadControlChars(raw)) {
      throw new Error('The Chuck Norris response was malformed.');
    }
    const fact = truncateText(raw.trim(), api.maxFactChars);
    if (!fact.text) throw new Error('The Chuck Norris response was malformed.');
    return {
      fact: fact.text,
      factTruncated: fact.truncated
    };
  }

  function classifyNorrisError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public Chuck Norris API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The Chuck Norris fact was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Chuck Norris API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Chuck Norris API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Chuck Norris response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Chuck Norris response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Chuck Norris glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchNorris(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildNorrisUrl();
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The Chuck Norris request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Chuck Norris response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Chuck Norris response was too large to read safely. Try again later.',
        malformedMessage: 'The Chuck Norris response was malformed.',
        timeoutMessage: 'The Chuck Norris request timed out.',
        streamRequiredMessage: 'The Chuck Norris response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The Chuck Norris response was malformed.');
      }
      const parsed = parseNorris(payload);
      parsed.url = url;
      return parsed;
    } catch (error) {
      const friendly = classifyNorrisError(error);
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
