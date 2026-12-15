(function (root) {
  'use strict';

  // Keyless means-like word explorer glance card for the Daymark web
  // prototype, powered by the public Datamuse API (api.datamuse.com, no API
  // key, no account, no maintainer backend). Stateless like every other
  // glance card: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. The word is typed on this device and the related-word
  // list is fetched on demand over HTTPS; nothing about the lookup is saved
  // anywhere.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.datamuse.com/words',
    maxResultsParam: 50,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxWordInputChars: 40,
    maxWordRawChars: 120,
    maxWordChars: 60,
    maxMeansLikeEntries: 200,
    maxWordsShown: 10,
    maxScore: 10000000,
    maxTagsPerEntry: 8,
    maxTagRawChars: 40,
    normalizesWord: normalizeWord,
    buildsMeansLikeUrl: buildMeansLikeUrl,
    parsesMeansLike: parseMeansLike,
    classifiesError: classifyMeansLikeError,
    fetchesMeansLike: fetchMeansLike
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMeansLike = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32) return true;
    }
    return false;
  }

  function isLowerCaseLetter(code) {
    return code >= 97 && code <= 122;
  }

  // The word explorer takes exactly one word: trimmed, lowercased, letters
  // only, up to 40 characters. Anything else (digits, punctuation, multiple
  // words, control characters) is refused BEFORE any fetch is attempted.
  function normalizeWord(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim().toLowerCase();
    if (!trimmed || trimmed.length > api.maxWordInputChars) return null;
    for (let i = 0; i < trimmed.length; i += 1) {
      if (!isLowerCaseLetter(trimmed.charCodeAt(i))) return null;
    }
    return trimmed;
  }

  function buildMeansLikeUrl(value) {
    const word = normalizeWord(value);
    if (word === null) {
      throw new Error('Enter a single word made of letters (up to 40 characters).');
    }
    return api.endpoint + '?ml=' + word + '&max=' + String(api.maxResultsParam);
  }

  // The Datamuse answers with a JSON array of means-like entries:
  // [{ word, score, tags: ["syn", "adj", ...] }]. The parser is fail-closed:
  // a non-array payload, an over-long list, a non-object entry, a dirty or
  // over-cap word, or a non-integer score rejects the whole payload as
  // malformed. An EMPTY array is a valid honest answer (no matches found).
  // The optional tags field is dirty-tolerant: a non-array tags field or a
  // dirty tag string is dropped, never invented.
  function truncateWord(text) {
    if (text.length <= api.maxWordChars) return { text: text, truncated: false };
    return { text: text.slice(0, api.maxWordChars) + '...', truncated: true };
  }

  function isIntegerInRange(value, min, max) {
    return typeof value === 'number' && isFinite(value)
      && Math.floor(value) === value && value >= min && value <= max;
  }

  function isCleanTag(value) {
    if (typeof value !== 'string') return false;
    if (!value || value.length > api.maxTagRawChars) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const isDigit = code >= 48 && code <= 57;
      const isLower = code >= 97 && code <= 122;
      if (!isDigit && !isLower && code !== 45 && code !== 58 && code !== 95) return false;
    }
    return true;
  }

  function parseTags(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    const tags = [];
    for (let i = 0; i < rawTags.length && tags.length < api.maxTagsPerEntry; i += 1) {
      const candidate = rawTags[i];
      if (!isCleanTag(candidate)) continue;
      tags.push(candidate);
    }
    return tags;
  }

  function parseMeansLike(payload, requestedWord) {
    const word = normalizeWord(requestedWord);
    if (word === null) {
      throw new Error('The means-like lookup request was malformed.');
    }
    if (!Array.isArray(payload)) {
      throw new Error('The means-like list response was malformed.');
    }
    if (payload.length > api.maxMeansLikeEntries) {
      throw new Error('The means-like list response was malformed.');
    }
    const words = [];
    let anyWordTruncated = false;
    for (let i = 0; i < payload.length; i += 1) {
      const item = payload[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('The means-like list response was malformed.');
      }
      if (typeof item.word !== 'string' || hasBadControlChars(item.word) || !item.word.trim()) {
        throw new Error('The means-like list response was malformed.');
      }
      const trimmedWord = item.word.trim();
      if (trimmedWord.length > api.maxWordRawChars) {
        throw new Error('The means-like list response was malformed.');
      }
      if (!isIntegerInRange(item.score, 0, api.maxScore)) {
        throw new Error('The means-like list response was malformed.');
      }
      const shaped = truncateWord(trimmedWord);
      if (shaped.truncated) anyWordTruncated = true;
      words.push({ word: shaped.text, score: item.score, tags: parseTags(item.tags) });
    }
    return {
      word: word,
      words: words,
      count: words.length,
      shown: Math.min(words.length, api.maxWordsShown),
      anyWordTruncated: anyWordTruncated
    };
  }

  function classifyMeansLikeError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public word API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The word API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The word API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The means-like list could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The means-like list was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The word explorer glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchMeansLike(fetch, requestedWord) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildMeansLikeUrl(requestedWord);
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
        throw new Error('The means-like list request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The means-like list could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The means-like list was too large to read safely. Try again later.',
        malformedMessage: 'The means-like list response was malformed.',
        timeoutMessage: 'The means-like list request timed out.',
        streamRequiredMessage: 'The means-like list could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The means-like list response was malformed.');
      }
      return parseMeansLike(payload, requestedWord);
    } catch (error) {
      const friendly = classifyMeansLikeError(error);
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
