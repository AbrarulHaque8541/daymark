(function (root) {
  'use strict';

  // Keyless quick-translator glance card for the Daymark web prototype,
  // powered by the public MyMemory translation memory API
  // (api.mymemory.translated.net, no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. The language pair
  // comes from a curated, fixed table and the source phrase is validated
  // fail-closed BEFORE any fetch; nothing but the encoded phrase and the
  // pinned pair code ever reach the endpoint.

  const LANG_PAIRS = [
    { label: 'English to Spanish', code: 'en|es' },
    { label: 'English to French', code: 'en|fr' },
    { label: 'English to German', code: 'en|de' },
    { label: 'English to Italian', code: 'en|it' },
    { label: 'English to Portuguese', code: 'en|pt' },
    { label: 'English to Hindi', code: 'en|hi' },
    { label: 'English to Arabic', code: 'en|ar' },
    { label: 'English to Chinese (Simplified)', code: 'en|zh-CN' },
    { label: 'English to Japanese', code: 'en|ja' },
    { label: 'English to Russian', code: 'en|ru' },
    { label: 'Spanish to English', code: 'es|en' },
    { label: 'French to English', code: 'fr|en' },
    { label: 'German to English', code: 'de|en' },
    { label: 'Hindi to English', code: 'hi|en' }
  ];

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.mymemory.translated.net/get',
    docUrl: 'https://mymemory.translated.net/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    langPairs: LANG_PAIRS,
    maxSourceChars: 300,
    maxTranslationChars: 2000,
    maxTranslationDisplay: 1000,
    validatesSource: validateSource,
    buildsQueryUrl: buildQueryUrl,
    parsesTranslation: parseTranslation,
    classifiesError: classifyTranslateError,
    fetchesTranslation: fetchTranslation
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkTranslate = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9) return true;
    }
    return false;
  }

  function parseCleanText(value, maxChars) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (trimmed.length < 1 || trimmed.length > maxChars) return null;
    if (hasBadControlChars(trimmed)) return null;
    return trimmed;
  }

  function truncate(text, cap) {
    if (text.length <= cap) return { text: text, truncated: false };
    return { text: text.slice(0, cap), truncated: true };
  }

  function validatePairIndex(index) {
    if (typeof index !== 'number' || !isFinite(index) || Math.floor(index) !== index) return null;
    if (index < 0 || index >= LANG_PAIRS.length) return null;
    return index;
  }

  // The source phrase is validated fail-closed BEFORE any fetch: a clean,
  // bounded, control-char-free string, or a friendly refusal. The phrase
  // is the user's own input, so it is percent-encoded into the pinned
  // endpoint by the URL builder; nothing else is free text.
  function validateSource(sourceText) {
    const cleaned = parseCleanText(sourceText, api.maxSourceChars);
    if (cleaned === null) return null;
    return cleaned;
  }

  // The URL is fully pinned: the endpoint is fixed, the phrase is the
  // validated source text, and the pair code comes from the curated
  // table only. No other parameter exists.
  function buildQueryUrl(sourceText, pairIndex) {
    const safeSource = validateSource(sourceText);
    if (safeSource === null) {
      throw new Error('Please enter a phrase of 1 to 300 readable characters to translate.');
    }
    const safePair = validatePairIndex(pairIndex);
    if (safePair === null) {
      throw new Error('That language pair is outside the curated translation table.');
    }
    return api.endpoint
      + '?q=' + encodeURIComponent(safeSource)
      + '&langpair=' + encodeURIComponent(LANG_PAIRS[safePair].code);
  }

  // A healthy MyMemory answer is
  // { responseData: { translatedText, match }, quotaFinished: falsy,
  //   responseStatus: 200, responseDetails: '', matches: [...] }.
  // Any other envelope, a non-200 responseStatus, or a spent daily quota
  // is reported honestly instead of rendering a lie.
  function parseTranslation(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The translation response was malformed.');
    }
    if (payload.responseStatus !== 200) {
      if (typeof payload.responseStatus === 'number') {
        throw new Error('The translator could not translate that phrase (HTTP ' + String(payload.responseStatus) + '). Try a shorter or simpler phrase.');
      }
      throw new Error('The translation response was malformed.');
    }
    if (payload.quotaFinished) {
      throw new Error('The free daily translation quota for this network is used up. Try again later.');
    }
    const data = payload.responseData;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('The translation response was malformed.');
    }
    const translation = parseCleanText(data.translatedText, api.maxTranslationChars);
    if (translation === null) {
      throw new Error('The translation response was malformed.');
    }
    let match = null;
    if (typeof data.match === 'number' && isFinite(data.match) && data.match >= 0 && data.match <= 1) {
      match = data.match;
    }
    return {
      translation: translation,
      translationDisplay: truncate(translation, api.maxTranslationDisplay),
      match: match,
      matchPresent: match !== null
    };
  }

  function classifyTranslateError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('quota') !== -1) {
      return 'The free daily translation quota for this network is used up. Try again later.';
    }
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public translation API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That translation request was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The translation API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The translation API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The translation data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The translation data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The translator is unavailable in this environment.';
    }
    return null;
  }

  async function readTranslation(fetchImpl, url) {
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
      response = await fetchImpl(url, init);
      if (!response || typeof response !== 'object') {
        throw new Error('The translation request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The translation data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The translation data was too large to read safely. Try again later.',
        malformedMessage: 'The translation response was malformed.',
        timeoutMessage: 'The translation request timed out.',
        streamRequiredMessage: 'The translation data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The translation response was malformed.');
      }
      return payload;
    } finally {
      if (controller && typeof root.clearTimeout === 'function') {
        try { root.clearTimeout(timer); } catch (cleanupError) { /* best effort */ }
      }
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

  // One pinned, bounded request per translation: the validated phrase,
  // a curated pair code, and a strict fail-closed parse of the answer.
  async function fetchTranslation(fetchImpl, sourceText, pairIndex) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildQueryUrl(sourceText, pairIndex);
    const payload = await readTranslation(fetchImpl, url);
    return parseTranslation(payload);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
