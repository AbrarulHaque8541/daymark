(function (root) {
  'use strict';

  // Keyless number trivia glance card for the Daymark web prototype, powered by
  // the public NumbersAPI at numbersapi.com (no API key, no account, no
  // maintainer backend). Stateless: no DOM, no storage.
  const MAX_TEXT_CHARS = 400;
  const ENDPOINT = 'https://numbersapi.com/random/trivia?json';

  const api = {
    mechanism: 'bounded fetch',
    endpoint: ENDPOINT,
    maxPayloadBytes: 256 * 1024,
    maxTextChars: MAX_TEXT_CHARS,
    parsesNumber: parseNumber,
    truncateWithHonesty: truncateWithHonesty,
    classifiesError: classifyNumberError,
    fetchesNumber: fetchNumber
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNumber = api;

  function truncateWithHonesty(text) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= MAX_TEXT_CHARS) return { text: text, truncated: false };
    return { text: text.slice(0, MAX_TEXT_CHARS), truncated: true };
  }

  function parseNumber(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('The number response was malformed.');
    }
    if (payload.found !== true) {
      throw new Error('The number response was malformed.');
    }
    const text = truncateWithHonesty(typeof payload.text === 'string' ? payload.text.trim() : '');
    if (!text.text) throw new Error('The number response was malformed.');
    const number = typeof payload.number === 'number' && Number.isFinite(payload.number)
      ? payload.number
      : (typeof payload.number === 'string' && payload.number.trim() ? Number(payload.number.trim()) : null);
    if (number === null || !Number.isFinite(number)) throw new Error('The number response was malformed.');
    return {
      number: number,
      text: text.text,
      truncated: text.truncated,
      type: typeof payload.type === 'string' ? payload.type.trim() : 'trivia'
    };
  }

  function classifyNumberError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The numbersapi.com endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That number trivia was not found at numbersapi.com. Try again.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The numbersapi.com endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The numbersapi.com endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The number response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The number response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The number trivia glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchNumber(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    let response = null;
    try {
      response = await fetch(api.endpoint, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The number request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The number response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The number response was too large to read safely. Try again later.',
        malformedMessage: 'The number response was malformed.',
        timeoutMessage: 'The number request timed out.',
        streamRequiredMessage: 'The number response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The number response was malformed.');
      }
      const record = parseNumber(payload);
      record.url = api.endpoint;
      return record;
    } catch (error) {
      const friendly = classifyNumberError(error);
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
