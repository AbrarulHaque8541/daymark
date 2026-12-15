(function (root) {
  'use strict';

  // Keyless puppy-break glance card for the Daymark web prototype, powered
  // by the free public Dog CEO API at dog.ceo (no API key, no account, no
  // maintainer backend). Stateless like bored-logic.js: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. One tap returns one
  // random dog photo for a quick de-stress break.
  var MAX_IMAGE_CHARS = 300;
  var API_BASE = 'https://dog.ceo/api';
  var SITE_URL = 'https://dog.ceo/dog-api/';

  var api = {
    mechanism: 'bounded fetch',
    endpointBase: API_BASE,
    siteUrl: SITE_URL,
    maxPayloadBytes: 256 * 1024,
    maxImageChars: MAX_IMAGE_CHARS,
    randomUrl: API_BASE + '/breeds/image/random',
    sanitizesImageUrl: sanitizeImageUrl,
    parsesImage: parseImage,
    truncatesWithHonesty: truncateWithHonesty,
    classifiesError: classifyPuppyError,
    fetchesPuppy: fetchPuppy
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkPuppy = api;

  function truncateWithHonesty(text, maxChars) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars), truncated: true };
  }

  // Only validated HTTPS images.dog.ceo permalinks are surfaced; anything
  // else degrades to no image rather than a foreign-origin asset.
  function sanitizeImageUrl(value) {
    if (typeof value !== 'string') return { text: '', truncated: false };
    var trimmed = value.trim();
    if (trimmed.indexOf('https://images.dog.ceo/') !== 0) return { text: '', truncated: false };
    return truncateWithHonesty(trimmed, MAX_IMAGE_CHARS);
  }

  function parseImage(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The dog photo response was malformed.');
    }
    if (payload.status === 'error' || typeof payload.message !== 'string') {
      throw new Error('The dog photo response was malformed.');
    }
    var image = sanitizeImageUrl(payload.message);
    if (!image.text) throw new Error('The dog photo response was malformed.');
    return {
      image: image.text,
      imageTruncated: image.truncated,
      siteUrl: SITE_URL
    };
  }

  function classifyPuppyError(error) {
    var message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The dog.ceo endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The dog photo endpoint could not be found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The dog.ceo endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The dog.ceo endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The dog photo response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The dog photo response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The puppy-break glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchPuppy(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    var url = api.randomUrl;
    var response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The dog photo request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      var responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      var readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The dog photo response could not be read.');
      var text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The dog photo response was too large to read safely. Try again later.',
        malformedMessage: 'The dog photo response was malformed.',
        timeoutMessage: 'The dog photo request timed out.',
        streamRequiredMessage: 'The dog photo response could not be read.'
      });
      var payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The dog photo response was malformed.');
      }
      var record = parseImage(payload);
      record.url = url;
      return record;
    } catch (error) {
      var friendly = classifyPuppyError(error);
      if (friendly === null) throw error;
      var typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (response && response.body && typeof response.body.cancel === 'function') {
        try {
          var cancellation = response.body.cancel();
          if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
        } catch (error) {
          // the caller already has its answer; the stream cleanup is best-effort
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
