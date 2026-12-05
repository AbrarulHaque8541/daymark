(function (root) {
  'use strict';

  // Keyless duck-break glance card for the Daymark web prototype, powered
  // by the free public random-d.uk API (no API key, no account, no
  // maintainer backend). Stateless like puppy-logic.js: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. One tap returns one
  // random duck photo for a quick de-stress break.
  //
  // random-d.uk documents its photo links over plain http, so the parser
  // accepts only links that already live on the random-d.uk host inside its
  // own /api/ photo path and upgrades them to https with an honest flag.
  // Nothing foreign-origin, nothing insecure, ever renders.
  var MAX_IMAGE_CHARS = 300;
  var API_BASE = 'https://random-d.uk';
  var SITE_URL = 'https://random-d.uk/';

  var api = {
    mechanism: 'bounded fetch',
    endpointBase: API_BASE,
    endpointUrl: API_BASE,
    siteUrl: SITE_URL,
    maxPayloadBytes: 256 * 1024,
    maxImageChars: MAX_IMAGE_CHARS,
    randomUrl: API_BASE + '/api/random',
    sanitizesDuckUrl: sanitizeDuckUrl,
    parsesImage: parseImage,
    truncatesWithHonesty: truncateWithHonesty,
    classifiesError: classifyDuckError,
    fetchesDuck: fetchDuck
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDuck = api;

  function truncateWithHonesty(text, maxChars) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars), truncated: true };
  }

  function isAllowedPathChar(code) {
    // lowercase + uppercase letters, digits, dot, dash, underscore
    if (code >= 97 && code <= 122) return true;
    if (code >= 65 && code <= 90) return true;
    if (code >= 48 && code <= 57) return true;
    if (code === 46 || code === 45 || code === 95) return true;
    return false;
  }

  // Only validated random-d.uk /api/ photo permalinks are surfaced; anything
  // else degrades to no image rather than a foreign-origin asset. Plain-http
  // links on the real host are upgraded to https and disclosed.
  function sanitizeDuckUrl(value) {
    if (typeof value !== 'string') return { text: '', truncated: false, upgradedToHttps: false };
    var trimmed = value.trim();
    var upgraded = false;
    var httpPrefix = 'http://random-d.uk/api/';
    var httpsPrefix = 'https://random-d.uk/api/';
    if (trimmed.indexOf(httpPrefix) === 0) {
      trimmed = httpsPrefix + trimmed.slice(httpPrefix.length);
      upgraded = true;
    }
    if (trimmed.indexOf(httpsPrefix) !== 0) {
      return { text: '', truncated: false, upgradedToHttps: false };
    }
    var path = trimmed.slice(httpsPrefix.length);
    if (path.length === 0) return { text: '', truncated: false, upgradedToHttps: false };
    for (var i = 0; i < path.length; i += 1) {
      if (!isAllowedPathChar(path.charCodeAt(i))) {
        return { text: '', truncated: false, upgradedToHttps: false };
      }
    }
    var safe = truncateWithHonesty(trimmed, MAX_IMAGE_CHARS);
    return { text: safe.text, truncated: safe.truncated, upgradedToHttps: upgraded };
  }

  function parseImage(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The duck photo response was malformed.');
    }
    if (typeof payload.url !== 'string') {
      throw new Error('The duck photo response was malformed.');
    }
    var image = sanitizeDuckUrl(payload.url);
    if (!image.text) throw new Error('The duck photo response was malformed.');
    return {
      image: image.text,
      imageTruncated: image.truncated,
      upgradedToHttps: image.upgradedToHttps,
      siteUrl: SITE_URL
    };
  }

  function classifyDuckError(error) {
    var message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The random-d.uk endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The duck photo endpoint could not be found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The random-d.uk endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The random-d.uk endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The duck photo response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The duck photo response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The duck-break glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchDuck(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    var url = api.randomUrl;
    var response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The duck photo request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      var responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      var readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The duck photo response could not be read.');
      var text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The duck photo response was too large to read safely. Try again later.',
        malformedMessage: 'The duck photo response was malformed.',
        timeoutMessage: 'The duck photo request timed out.',
        streamRequiredMessage: 'The duck photo response could not be read.'
      });
      var payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The duck photo response was malformed.');
      }
      var record = parseImage(payload);
      record.url = url;
      return record;
    } catch (error) {
      var friendly = classifyDuckError(error);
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
