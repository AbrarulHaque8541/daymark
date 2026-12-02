(function (root) {
  'use strict';

  // Keyless number-fact glance card for the Daymark web prototype, powered by
  // the public numbersapi.com open API (no API key, no account, no maintainer
  // backend). Stateless: one tap returns one random trivia fact about a
  // number. JSON is requested via the ?json query flag.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://numbersapi.com/random/trivia',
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
    return api.endpointBase + '?json';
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

  // numbersapi.com ?json returns {"text","number","found","type"}.
  // Fail-closed: reject non-object, found!==true, missing/empty/dirty text,
  // or bad control chars. Oversized text is truncated with an honest flag.
  function parseNumberFact(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The number fact response was malformed.');
    }
    if (payload.found !== true) {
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
    const number = typeof payload.number === 'number' && isFinite(payload.number) ? payload.number : null;
    return {
      fact: shaped.text,
      factTruncated: shaped.truncated,
      number: number
    };
  }

  function classifyNumberFactError(error, status) {
    if (status === 403) return 'The number fact service declined the request.';
    if (status === 404) return 'The number fact service could not be found.';
    if (status && status >= 400 && status < 500) return 'The number fact service rejected the request.';
    if (status && status >= 500) return 'The number fact service is temporarily unavailable.';
    const message = error && error.message ? String(error.message) : '';
    if (/timeout|aborted|AbortError/i.test(message)) return 'The number fact request timed out.';
    if (/too large|payload/i.test(message)) return 'The number fact response was too large.';
    if (/malformed|no fact/i.test(message)) return message;
    return 'The number fact service is unavailable. Check your connection and try again.';
  }

  async function fetchNumberFact(fetchImpl, readBoundedText) {
    const url = buildNumberFactUrl();
    const init = buildRequestInit();
    const response = await fetchImpl(url, init);
    if (!response || !response.ok) {
      const status = response && response.status;
      throw new Error(classifyNumberFactError(null, status));
    }
    const text = await readBoundedText(response, api.maxPayloadBytes);
    let payload;
    try {
      payload = JSON.parse(text);
    } catch (e) {
      throw new Error('The number fact response was malformed.');
    }
    return parseNumberFact(payload);
  }

  api.buildsNumberFactUrl = buildNumberFactUrl;
  api.buildsRequestInit = buildRequestInit;
  api.parsesNumberFact = parseNumberFact;
  api.classifiesError = classifyNumberFactError;
  api.fetchesNumberFact = fetchNumberFact;
})(typeof self !== 'undefined' ? self : this);
