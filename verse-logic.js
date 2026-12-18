(function (root) {
  'use strict';

  // Keyless daily verse glance card for the Daymark web prototype, powered
  // by the free public bible-api.com JSON API (no API key, no account, no
  // maintainer backend; public-domain translations only). Stateless like
  // every other glance card: no DOM, no storage, so it is directly
  // unit-testable and safe to reuse. The only user input is the passage
  // reference (e.g. "John 3:16") and a translation picked from a pinned
  // whitelist of live-probed public-domain translations. The reference is
  // sanitized on-device BEFORE the request and percent-encoded, so the
  // request URL can only ever be the pinned host plus that encoded text
  // and a whitelisted translation id. Unknown passages are answered by
  // the API with HTTP 404, which is classified honestly, never retried.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://bible-api.com',
    pathPrefix: '/',
    translationTail: '?translation=',
    sourcePageUrl: 'https://bible-api.com/',
    translations: [
      { id: 'web', name: 'World English Bible' },
      { id: 'kjv', name: 'King James Version' },
      { id: 'bbe', name: 'Bible in Basic English' }
    ],
    maxQueryChars: 60,
    maxReferenceRawChars: 120,
    maxVerses: 20,
    maxBookIdChars: 8,
    maxBookNameRawChars: 80,
    maxTextRawChars: 1500,
    maxTranslationChars: 40,
    maxNoteChars: 120,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    sanitizesQuery: sanitizesQuery,
    buildsVerseUrl: buildsVerseUrl,
    parsesPassage: parsesPassage,
    classifiesError: classifyVerseError,
    fetchesPassage: fetchPassage
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkVerse = api;

  function hasControlChar(value) {
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return true;
    }
    return false;
  }

  function isAllowedQueryChar(code) {
    const isLower = code >= 97 && code <= 122;
    const isUpper = code >= 65 && code <= 90;
    const isDigit = code >= 48 && code <= 57;
    const isSpace = code === 32;
    const isSafePunct = (code >= 33 && code <= 47) || (code >= 58 && code <= 64)
      || (code >= 91 && code <= 96) || (code >= 123 && code <= 126);
    return isLower || isUpper || isDigit || isSpace || isSafePunct;
  }

  // On-device sanitize BEFORE any fetch. A control character is refused
  // outright (never collapsed); the remaining text is collapsed to single
  // spaces and must be 1..60 chars of letters, digits, spaces and basic
  // punctuation. Anything else is refused, never silently rewritten.
  function sanitizesQuery(value) {
    if (typeof value !== 'string') return null;
    if (hasControlChar(value)) return null;
    const collapsed = value.replace(/\s+/g, ' ').replace(/^ +| +$/g, '');
    if (collapsed.length < 1 || collapsed.length > api.maxQueryChars) return null;
    for (let i = 0; i < collapsed.length; i += 1) {
      if (!isAllowedQueryChar(collapsed.charCodeAt(i))) return null;
    }
    return collapsed;
  }

  function isWhitelistedTranslation(translationId) {
    if (typeof translationId !== 'string') return null;
    for (let i = 0; i < api.translations.length; i += 1) {
      if (api.translations[i].id === translationId) return api.translations[i];
    }
    return null;
  }

  function buildsVerseUrl(sanitizedQuery, translationId) {
    if (sanitizedQuery !== sanitizesQuery(sanitizedQuery)) {
      throw new Error('The verse reference was not sanitized.');
    }
    if (!isWhitelistedTranslation(translationId)) {
      throw new Error('The verse translation was not recognized.');
    }
    return api.endpoint + api.pathPrefix + encodeURIComponent(sanitizedQuery)
      + api.translationTail + translationId;
  }

  function isAcceptableInt(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value || value < min || value > max) return false;
    return true;
  }

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    return value;
  }

  function isAcceptableBookId(value) {
    if (typeof value !== 'string') return false;
    if (value.length < 1 || value.length > api.maxBookIdChars) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const isUpper = code >= 65 && code <= 90;
      const isDigit = code >= 48 && code <= 57;
      if (!isUpper && !isDigit) return false;
    }
    return true;
  }

  // The bible-api.com API answers with
  // { reference, verses[], text, translation_id, translation_name,
  //   translation_note }. The parser is fail-closed on the envelope: the
  // reference must be a clean bounded string and verses must be a
  // non-empty array capped at 20 with every entry fully valid (integer
  // chapter and verse, clean book id/name/text). A dirty optional
  // translation note is degraded to null, never rejected.
  function parsesPassage(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The verse response was malformed.');
    }
    const reference = cleanBounded(payload.reference, api.maxReferenceRawChars);
    if (reference === null) {
      throw new Error('The verse response was malformed.');
    }
    if (!Array.isArray(payload.verses) || payload.verses.length < 1
      || payload.verses.length > api.maxVerses) {
      throw new Error('The verse response was malformed.');
    }
    const verses = [];
    for (let i = 0; i < payload.verses.length; i += 1) {
      verses.push(parseVerseEntry(payload.verses[i]));
    }
    const translationId = cleanBounded(payload.translation_id, api.maxTranslationChars);
    if (translationId === null) {
      throw new Error('The verse response was malformed.');
    }
    const translationName = cleanBounded(payload.translation_name, api.maxTranslationChars * 2);
    if (translationName === null) {
      throw new Error('The verse response was malformed.');
    }
    let note = null;
    if (payload.translation_note !== undefined && payload.translation_note !== null) {
      note = cleanBounded(payload.translation_note, api.maxNoteChars);
    }
    return {
      reference: reference,
      verses: verses,
      translationId: translationId,
      translationName: translationName,
      translationNote: note
    };
  }

  function parseVerseEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('The verse response was malformed.');
    }
    if (!isAcceptableBookId(entry.book_id)) {
      throw new Error('The verse response was malformed.');
    }
    const bookName = cleanBounded(entry.book_name, api.maxBookNameRawChars);
    if (bookName === null) {
      throw new Error('The verse response was malformed.');
    }
    if (!isAcceptableInt(entry.chapter, 1, 500)) {
      throw new Error('The verse response was malformed.');
    }
    if (!isAcceptableInt(entry.verse, 1, 500)) {
      throw new Error('The verse response was malformed.');
    }
    const text = cleanBounded(entry.text, api.maxTextRawChars);
    if (text === null) {
      throw new Error('The verse response was malformed.');
    }
    return {
      bookId: entry.book_id,
      bookName: bookName,
      chapter: entry.chapter,
      verse: entry.verse,
      text: text
    };
  }

  function classifyVerseError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That passage could not be found. Check the reference, e.g. John 3:16.';
    }
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public verse service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The verse service rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The verse service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The verse data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The verse data was too large to read safely. Try again later.';
    }
    if (message.indexOf('not sanitized') !== -1) {
      return 'The reference could not be used safely. Use letters, numbers, spaces and : or - only.';
    }
    if (message.indexOf('not recognized') !== -1) {
      return 'Pick one of the listed translations.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The daily verse glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchPassage(fetch, rawQuery, translationId) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const sanitized = sanitizesQuery(rawQuery);
    if (sanitized === null) {
      throw new Error('The reference must be 1-60 letters, numbers, spaces or basic punctuation.');
    }
    const url = buildsVerseUrl(sanitized, translationId);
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
        throw new Error('The verse request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The verse data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The verse data was too large to read safely. Try again later.',
        malformedMessage: 'The verse response was malformed.',
        timeoutMessage: 'The verse request timed out.',
        streamRequiredMessage: 'The verse data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The verse response was malformed.');
      }
      return parsesPassage(payload);
    } catch (error) {
      const friendly = classifyVerseError(error);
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
