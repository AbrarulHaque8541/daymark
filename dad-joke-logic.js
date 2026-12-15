(function (root) {
  'use strict';

  // Keyless dad-joke glance card for the Daymark web prototype, powered by
  // the public icanhazdadjoke.com open API (no API key, no account, no
  // maintainer backend). Stateless like catfact-logic.js: no DOM, no
  // storage, so it is directly unit-testable and safe to reuse. One tap
  // returns one random, family-friendly dad joke. The JSON shape is
  // requested with an Accept header instead of any API key or token.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://icanhazdadjoke.com/',
    maxPayloadBytes: 256 * 1024,
    maxJokeChars: 400,
    buildsDadJokeUrl: buildDadJokeUrl,
    buildsRequestInit: buildRequestInit,
    parsesDadJoke: parseDadJoke,
    classifiesError: classifyDadJokeError,
    fetchesDadJoke: fetchDadJoke
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDadJoke = api;

  function buildDadJokeUrl() {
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

  // icanhazdadjoke.com answers with {"id","joke","status":200} when the
  // Accept: application/json header is sent. The parser is fail-closed:
  // anything that is not an object with a clean, human-readable joke string
  // and a 200 status is rejected as malformed. An oversized joke is
  // shortened with an honest truncation flag instead of being hidden.
  function parseDadJoke(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The dad joke response was malformed.');
    }
    if (payload.status !== undefined && payload.status !== 200) {
      throw new Error('The dad joke API returned no joke. Try again in a moment.');
    }
    const joke = payload.joke;
    if (typeof joke !== 'string' || !joke.trim()) {
      throw new Error('The dad joke response was malformed.');
    }
    if (hasBadControlChars(joke)) {
      throw new Error('The dad joke response was malformed.');
    }
    const shaped = truncateText(joke.trim(), api.maxJokeChars);
    if (!shaped.text) {
      throw new Error('The dad joke response was malformed.');
    }
    return {
      joke: shaped.text,
      jokeTruncated: shaped.truncated
    };
  }

  function classifyDadJokeError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public dad joke API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The dad joke endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The dad joke API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The dad joke API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The dad joke response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The dad joke response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The dad joke glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchDadJoke(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildDadJokeUrl();
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The dad joke request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The dad joke response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The dad joke response was too large to read safely. Try again later.',
        malformedMessage: 'The dad joke response was malformed.',
        timeoutMessage: 'The dad joke request timed out.',
        streamRequiredMessage: 'The dad joke response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The dad joke response was malformed.');
      }
      const record = parseDadJoke(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyDadJokeError(error);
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
