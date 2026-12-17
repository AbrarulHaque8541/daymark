(function (root) {
  'use strict';

  // Keyless cat picture glance card for the Daymark web prototype, powered
  // by the free public TheCatAPI service at api.thecatapi.com (no API key,
  // no account, no maintainer backend). Stateless like every other glance
  // card: no DOM, no storage, so it is directly unit-testable and safe to
  // reuse. There is NO user text input at all: the request URL is a pinned
  // constant, so nothing the user types can ever reach the endpoint. One
  // tap returns one random cat photo for a quick de-stress break, fetched
  // on demand over HTTPS, and nothing about the lookup is saved anywhere.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.thecatapi.com/v1/images/search',
    imagePrefix: 'https://cdn2.thecatapi.com/images/',
    sourcePageUrl: 'https://thecatapi.com/',
    allowedExtensions: ['jpg', 'png', 'gif'],
    maxIdChars: 20,
    maxImageLinkChars: 300,
    maxDimension: 10000,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    buildsPictureUrl: buildsPictureUrl,
    parsesCatPic: parsesCatPic,
    classifiesError: classifyCatPicError,
    fetchesCatPicture: fetchCatPicture
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCatPic = api;

  function isAcceptableId(value) {
    if (typeof value !== 'string') return false;
    if (value.length < 1 || value.length > api.maxIdChars) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const isLower = code >= 97 && code <= 122;
      const isUpper = code >= 65 && code <= 90;
      const isDigit = code >= 48 && code <= 57;
      const isSafePunct = code === 45 || code === 95;
      if (!isLower && !isUpper && !isDigit && !isSafePunct) return false;
    }
    return value;
  }

  function isAcceptableExtension(value) {
    if (typeof value !== 'string') return false;
    for (let i = 0; i < api.allowedExtensions.length; i += 1) {
      if (api.allowedExtensions[i] === value) return value;
    }
    return false;
  }

  // Optional display-only dimension: present but dirty values are DROPPED
  // (rendered as unknown), never rendered and never used to reject the
  // whole payload.
  function isAcceptableDimension(value) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    if (Math.floor(value) !== value || value < 1 || value > api.maxDimension) return null;
    return value;
  }

  // The request URL is a pinned constant: no user text is ever part of it.
  function buildsPictureUrl() {
    return api.endpoint;
  }

  // TheCatAPI answers with a JSON array containing exactly one entry of the
  // shape { id, url, width, height }. The parser is fail-closed: any shape
  // drift (not an array, not exactly one entry, a dirty or over-long id,
  // an image URL that is not pinned to the TheCatAPI CDN, or a URL that
  // does not spell the same id plus an allowed image extension) rejects
  // the whole payload as malformed. Dirty OPTIONAL width/height values are
  // dropped instead of rejecting the payload.
  function parsesCatPic(payload) {
    if (!Array.isArray(payload) || payload.length !== 1) {
      throw new Error('The cat picture response was malformed.');
    }
    const entry = payload[0];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('The cat picture response was malformed.');
    }
    const id = isAcceptableId(entry.id);
    if (id === false) {
      throw new Error('The cat picture response was malformed.');
    }
    const url = entry.url;
    if (typeof url !== 'string' || url.indexOf(api.imagePrefix) !== 0
      || url.length > api.maxImageLinkChars) {
      throw new Error('The cat picture response was malformed.');
    }
    const tail = url.slice(api.imagePrefix.length);
    if (tail.indexOf(id + '.') !== 0) {
      throw new Error('The cat picture response was malformed.');
    }
    const extension = isAcceptableExtension(tail.slice(id.length + 1));
    if (extension === false) {
      throw new Error('The cat picture response was malformed.');
    }
    let width = null;
    if (entry.width !== undefined && entry.width !== null) {
      width = isAcceptableDimension(entry.width);
    }
    let height = null;
    if (entry.height !== undefined && entry.height !== null) {
      height = isAcceptableDimension(entry.height);
    }
    return {
      id: id,
      extension: extension,
      imageUrl: url,
      width: width,
      height: height,
      hasDimensions: width !== null && height !== null
    };
  }

  function classifyCatPicError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public cat picture service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The cat picture service rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The cat picture service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The cat picture data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The cat picture data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The cat picture glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchCatPicture(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildsPictureUrl();
    let controller = null;
    if (typeof root.AbortController === 'function') {
      controller = new root.AbortController();
      var timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
    }
    let response = null;
    try {
      const init = {
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        headers: { 'Accept': 'application/json' }
      };
      if (controller) init.signal = controller.signal;
      response = await fetch(url, init);
      if (!response || typeof response !== 'object') {
        throw new Error('The cat picture request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The cat picture data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The cat picture data was too large to read safely. Try again later.',
        malformedMessage: 'The cat picture response was malformed.',
        timeoutMessage: 'The cat picture request timed out.',
        streamRequiredMessage: 'The cat picture data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The cat picture response was malformed.');
      }
      return parsesCatPic(payload);
    } catch (error) {
      const friendly = classifyCatPicError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (controller && typeof root.clearTimeout === 'function') {
        try { root.clearTimeout(timer); } catch (cleanupError) { /* best effort */ }
      }
      if (response && response.body && typeof response.body.cancel === 'function') {
        try {
          const cancellation = response.body.cancel();
          if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
        } catch (error) {
          // the caller already has its answer; the stream cleanup is best-effort
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
