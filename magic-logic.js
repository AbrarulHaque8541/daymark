(function (root) {
  'use strict';

  // Keyless Magic: The Gathering card spotlight glance card for the Daymark
  // web prototype, powered by the free public Scryfall API at
  // api.scryfall.com (no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. There is NO user text input
  // at all: the request URL is a pinned constant
  // (https://api.scryfall.com/cards/random), so nothing user-supplied can
  // ever reach the endpoint. The parser is fail-closed on the card core
  // (name, scryfall page URI) and degrades dirty optional fields to null
  // instead of rejecting the whole draw. The random draw happens on
  // Scryfall's side; this card never persists anything on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.scryfall.com',
    randomCardPath: '/cards/random',
    cardPagePrefix: 'https://scryfall.com/card/',
    imageUriPrefix: 'https://cards.scryfall.io/',
    sourcePageUrl: 'https://scryfall.com/random',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxOracleChars: 1200,
    maxShownOracleChars: 400,
    buildsCardUrl: buildsCardUrl,
    parsesCard: parsesCard,
    classifiesError: classifyCardError,
    fetchesCard: fetchCard
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMagic = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    return value;
  }

  function isStrictDate(value) {
    if (typeof value !== 'string' || value.length !== 10) return false;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return false;
    for (let i = 0; i < value.length; i += 1) {
      if (i === 4 || i === 7) continue;
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    const month = parseInt(value.slice(5, 7), 10);
    const day = parseInt(value.slice(8, 10), 10);
    if (month < 1 || month > 12) return false;
    if (day < 1 || day > 31) return false;
    if ((month === 4 || month === 6 || month === 9 || month === 11) && day > 30) return false;
    if (month === 2 && day > 29) return false;
    return true;
  }

  function isCleanId(value) {
    if (typeof value !== 'string' || value.length < 8 || value.length > 64) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const isDigit = code >= 48 && code <= 57;
      const isLowerHex = code >= 97 && code <= 102;
      const isUpperHex = code >= 65 && code <= 70;
      const isDash = code === 45;
      if (!isDigit && !isLowerHex && !isUpperHex && !isDash) return false;
    }
    return true;
  }

  function buildsCardUrl() {
    return api.endpoint + api.randomCardPath;
  }

  // A URI is only rendered when it is a single pinned-host page URL. A
  // protocol-relative '//scryfall.com/...' or any other host is refused.
  function pinnedUri(value, prefix, maxRaw) {
    const clean = cleanBounded(value, maxRaw);
    if (clean === null) return null;
    if (clean.indexOf(prefix) !== 0) return null;
    return clean;
  }

  function firstImageUri(card) {
    if (card.image_uris && !Array.isArray(card.image_uris) && typeof card.image_uris === 'object') {
      const normal = pinnedUri(card.image_uris.normal, api.imageUriPrefix, 400);
      if (normal !== null) return normal;
    }
    if (Array.isArray(card.card_faces) && card.card_faces.length >= 1) {
      const face = card.card_faces[0];
      if (face && typeof face === 'object' && !Array.isArray(face)
        && face.image_uris && !Array.isArray(face.image_uris)
        && typeof face.image_uris === 'object') {
        const faceNormal = pinnedUri(face.image_uris.normal, api.imageUriPrefix, 400);
        if (faceNormal !== null) return faceNormal;
      }
    }
    return null;
  }

  // Parse one card. REQUIRED core: object flag, id, name, scryfall_uri.
  // Optional fields degrade to null instead of dropping the card.
  function parsesCard(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The card response was malformed.');
    }
    if (payload.object !== 'card') {
      throw new Error('The card response was malformed.');
    }
    if (!isCleanId(payload.id)) {
      throw new Error('The card response was malformed.');
    }
    const name = cleanBounded(payload.name, 200);
    if (name === null) {
      throw new Error('The card response was malformed.');
    }
    const pageUri = pinnedUri(payload.scryfall_uri, api.cardPagePrefix, 300);
    if (pageUri === null) {
      throw new Error('The card response was malformed.');
    }
    const maxOracle = api.maxOracleChars;
    let oracleText = cleanBounded(payload.oracle_text, maxOracle);
    if (oracleText === null && Array.isArray(payload.card_faces)) {
      for (let i = 0; i < payload.card_faces.length; i += 1) {
        const face = payload.card_faces[i];
        if (!face || typeof face !== 'object' || Array.isArray(face)) continue;
        if (typeof face.oracle_text !== 'string') continue;
        oracleText = cleanBounded(face.oracle_text, maxOracle);
        if (oracleText !== null) break;
      }
    }
    let oracleDisplay = null;
    let oracleTruncated = false;
    if (oracleText !== null) {
      oracleTruncated = oracleText.length > api.maxShownOracleChars;
      oracleDisplay = oracleTruncated
        ? oracleText.slice(0, api.maxShownOracleChars) + '...'
        : oracleText;
    }
    let releasedAt = null;
    if (payload.released_at !== undefined && payload.released_at !== null) {
      releasedAt = isStrictDate(payload.released_at) ? payload.released_at : null;
    }
    let artist = cleanBounded(payload.artist, 100);
    if (payload.artist !== undefined && payload.artist !== null && artist === null) artist = null;
    return {
      id: payload.id,
      name: name,
      pageUri: pageUri,
      imageUri: firstImageUri(payload),
      set: cleanBounded(payload.set, 8),
      setName: cleanBounded(payload.set_name, 100),
      typeLine: cleanBounded(payload.type_line, 120),
      manaCost: cleanBounded(payload.mana_cost, 60),
      releasedAt: releasedAt,
      artist: artist,
      oracleText: oracleText,
      oracleDisplay: oracleDisplay,
      oracleTruncated: oracleTruncated
    };
  }

  function classifyCardError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public card service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The card service rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The card service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The card data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The card data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Magic card spotlight is unavailable in this environment.';
    }
    return null;
  }

  async function fetchCard(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildsCardUrl();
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
        throw new Error('The card request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The card data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The card data was too large to read safely. Try again later.',
        malformedMessage: 'The card response was malformed.',
        timeoutMessage: 'The card request timed out.',
        streamRequiredMessage: 'The card data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The card response was malformed.');
      }
      return parsesCard(payload);
    } catch (error) {
      const friendly = classifyCardError(error);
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
