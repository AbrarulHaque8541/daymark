(function (root) {
  'use strict';

  // Keyless synonym finder glance card for the Daymark web prototype, powered
  // by the public Datamuse API (api.datamuse.com, no API key, no account,
  // no maintainer backend). Stateless like every other glance card: no DOM,
  // no storage, so it is directly unit-testable and safe to reuse. The word
  // is typed on this device and the synonym list is fetched on demand over
  // HTTPS; nothing about the lookup is saved anywhere.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.datamuse.com/words',
    maxResultsParam: 50,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxWordInputChars: 40,
    maxWordRawChars: 120,
    maxWordChars: 60,
    maxSynonymsShown: 10,
    maxSynonymEntries: 200,
    maxScore: 10000000,
    normalizesWord: normalizeWord,
    buildsSynonymUrl: buildSynonymUrl,
    parsesSynonyms: parseSynonyms,
    classifiesError: classifySynonymError,
    fetchesSynonyms: fetchSynonyms
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkSynonym = api;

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

  // The synonym lookup takes exactly one word: trimmed, lowercased, letters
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

  function buildSynonymUrl(value) {
    const word = normalizeWord(value);
    if (word === null) {
      throw new Error('Enter a single word made of letters (up to 40 characters).');
    }
    return api.endpoint + '?rel_syn=' + word + '&max=' + String(api.maxResultsParam);
  }

  // The Datamuse answers with a JSON array of synonym entries:
  // [{ word, score, numSyllables }]. The parser is fail-closed: a non-array
  // payload, an over-long list, a non-object entry, a dirty or over-cap
  // word, or a non-integer score rejects the whole payload as malformed.
  // An EMPTY array is a valid honest answer (no synonyms found). The optional
  // numSyllables field is dirty-tolerant: a bad value is dropped, never
  // invented. Over-cap words are truncated with an honest flag.
  function truncateWord(text) {
    if (text.length <= api.maxWordChars) return { text: text, truncated: false };
    return { text: text.slice(0, api.maxWordChars) + '...', truncated: true };
  }

  function isIntegerInRange(value, min, max) {
    return typeof value === 'number' && isFinite(value)
      && Math.floor(value) === value && value >= min && value <= max;
  }

  function parseSynonyms(payload, requestedWord) {
    const word = normalizeWord(requestedWord);
    if (word === null) {
      throw new Error('The synonym lookup request was malformed.');
    }
    if (!Array.isArray(payload)) {
      throw new Error('The synonym list response was malformed.');
    }
    if (payload.length > api.maxSynonymEntries) {
      throw new Error('The synonym list response was malformed.');
    }
    const synonyms = [];
    let anyWordTruncated = false;
    for (let i = 0; i < payload.length; i += 1) {
      const item = payload[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('The synonym list response was malformed.');
      }
      if (typeof item.word !== 'string' || hasBadControlChars(item.word) || !item.word.trim()) {
        throw new Error('The synonym list response was malformed.');
      }
      const trimmedWord = item.word.trim();
      if (trimmedWord.length > api.maxWordRawChars) {
        throw new Error('The synonym list response was malformed.');
      }
      if (!isIntegerInRange(item.score, 0, api.maxScore)) {
        throw new Error('The synonym list response was malformed.');
      }
      let numSyllables = null;
      if (item.numSyllables !== undefined && item.numSyllables !== null) {
        if (isIntegerInRange(item.numSyllables, 1, 20)) numSyllables = item.numSyllables;
      }
      const shaped = truncateWord(trimmedWord);
      if (shaped.truncated) anyWordTruncated = true;
      synonyms.push({ word: shaped.text, score: item.score, numSyllables: numSyllables });
    }
    return {
      word: word,
      synonyms: synonyms,
      count: synonyms.length,
      shown: Math.min(synonyms.length, api.maxSynonymsShown),
      anyWordTruncated: anyWordTruncated
    };
  }

  function classifySynonymError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public synonym API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The synonym API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The synonym API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The synonym list could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The synonym list was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The synonym finder glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchSynonyms(fetch, requestedWord) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildSynonymUrl(requestedWord);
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
        throw new Error('The synonym list request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The synonym list could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The synonym list was too large to read safely. Try again later.',
        malformedMessage: 'The synonym list response was malformed.',
        timeoutMessage: 'The synonym list request timed out.',
        streamRequiredMessage: 'The synonym list could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The synonym list response was malformed.');
      }
      return parseSynonyms(payload, requestedWord);
    } catch (error) {
      const friendly = classifySynonymError(error);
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
