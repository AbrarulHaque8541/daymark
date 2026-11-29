(function (root) {
  'use strict';

  // Keyless word-of-the-day glance card for the Daymark web prototype,
  // powered by the free public Free Dictionary API at dictionaryapi.dev
  // (no API key, no account, no maintainer backend). Stateless like
  // bored-logic.js: no DOM, no storage, so it is directly unit-testable
  // and safe to reuse. Leave the lookup empty to get the word of the day
  // from the built-in curated word list, or name any word to look it up.
  var MAX_DEFINITION_CHARS = 400;
  var MAX_EXAMPLE_CHARS = 200;
  var MAX_SPEECH_CHARS = 40;
  var MAX_PHONETIC_CHARS = 60;
  var MAX_AUDIO_CHARS = 300;
  var MAX_SOURCE_CHARS = 300;
  var MAX_WORD_CHARS = 40;
  var MIN_WORD_CHARS = 2;
  var API_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en';
  var SITE_URL = 'https://dictionaryapi.dev/';

  // Curated, neutral everyday words for the word-of-the-day rotation. The
  // pick is a pure function of the UTC date, so the whole day shares one
  // word without any storage on the device.
  var WORD_LIST = [
    'serendipity', 'resilience', 'curiosity', 'kindness', 'momentum',
    'clarity', 'patience', 'gratitude', 'courage', 'focus',
    'wonder', 'balance', 'purpose', 'calm', 'insight',
    'persistence', 'harmony', 'intention', 'laughter', 'trust',
    'warmth', 'spark', 'growth', 'stillness', 'brightness',
    'gentle', 'swift', 'vivid', 'quiet', 'steady',
    'gather', 'restore', 'wander', 'nourish', 'settle',
    'reflect', 'bloom', 'anchor', 'drift', 'measure',
    'lantern', 'meadow', 'compass', 'harbor', 'summit',
    'breeze', 'ripple', 'shadow', 'ember', 'thrive',
    'candor', 'poise', 'vigor', 'zenith', 'solace'
  ];

  var api = {
    mechanism: 'bounded fetch',
    endpointBase: API_BASE,
    siteUrl: SITE_URL,
    maxPayloadBytes: 256 * 1024,
    maxDefinitionChars: MAX_DEFINITION_CHARS,
    maxExampleChars: MAX_EXAMPLE_CHARS,
    maxSpeechChars: MAX_SPEECH_CHARS,
    maxPhoneticChars: MAX_PHONETIC_CHARS,
    maxAudioChars: MAX_AUDIO_CHARS,
    maxSourceChars: MAX_SOURCE_CHARS,
    maxWordChars: MAX_WORD_CHARS,
    wordList: WORD_LIST.slice(),
    normalizesLookupWord: normalizeLookupWord,
    picksWordForDate: pickWordForDate,
    buildsWordUrl: buildWordUrl,
    parsesEntry: parseEntry,
    truncatesWithHonesty: truncateWithHonesty,
    classifiesError: classifyWordError,
    fetchesWord: fetchWord
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkWord = api;

  function truncateWithHonesty(text, maxChars) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars), truncated: true };
  }

  // Only validated HTTPS permalinks are surfaced; anything else degrades to
  // no link rather than a foreign-origin anchor.
  function sanitizeLink(value, maxChars) {
    if (typeof value !== 'string') return { text: '', truncated: false };
    var trimmed = value.trim();
    if (trimmed.indexOf('https://') !== 0) return { text: '', truncated: false };
    return truncateWithHonesty(trimmed, maxChars);
  }

  // Empty or absent means "word of the day". A present value must be a
  // plain dictionary word of 2-40 letters (hyphens and apostrophes are
  // allowed inside); anything else fails closed with null.
  function normalizeLookupWord(value) {
    if (value === null || value === undefined) return '';
    var text = String(value).trim().toLowerCase();
    if (!text) return '';
    if (text.length < MIN_WORD_CHARS || text.length > MAX_WORD_CHARS) return null;
    for (var i = 0; i < text.length; i += 1) {
      var code = text.charCodeAt(i);
      var isLetter = (code >= 97 && code <= 122);
      var isInnerMark = i > 0 && i < text.length - 1 && (code === 45 || code === 39);
      if (!isLetter && !isInnerMark) return null;
    }
    return text;
  }

  // Deterministic pick from the curated list for a UTC calendar date.
  // Accepts an ISO date string (YYYY-MM-DD prefix is used) or a Date.
  function pickWordForDate(value) {
    var utcMidnight = null;
    if (value instanceof Date) {
      utcMidnight = Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
    } else if (typeof value === 'string' && value.length >= 10) {
      var year = Number(value.slice(0, 4));
      var month = Number(value.slice(5, 7));
      var day = Number(value.slice(8, 10));
      if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)
        && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        utcMidnight = Date.UTC(year, month - 1, day);
      }
    }
    if (utcMidnight === null) return null;
    var dayIndex = Math.floor(utcMidnight / 86400000);
    return WORD_LIST[dayIndex % WORD_LIST.length];
  }

  function wordOfDayForNow() {
    if (typeof Date !== 'function') return null;
    try { return pickWordForDate(new Date()); } catch (error) { return null; }
  }

  function buildWordUrl(value) {
    var normalized = normalizeLookupWord(value);
    if (normalized === null) throw new Error('The word was not recognized.');
    var word = normalized;
    if (!word) {
      word = wordOfDayForNow();
      if (!word) throw new Error('The word of the day could not be picked.');
    }
    return API_BASE + '/' + encodeURIComponent(word);
  }

  function parseEntry(payload) {
    if (!Array.isArray(payload) || payload.length < 1) {
      throw new Error('The dictionary response was malformed.');
    }
    var entry = payload[0];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('The dictionary response was malformed.');
    }
    var word = truncateWithHonesty(typeof entry.word === 'string' ? entry.word.trim() : '', MAX_WORD_CHARS);
    if (!word.text) throw new Error('The dictionary response was malformed.');

    var phonetic = sanitizeLink(entry.phonetic, MAX_PHONETIC_CHARS);
    var phoneticText = typeof entry.phonetic === 'string' ? entry.phonetic.trim() : '';
    if (phoneticText.indexOf('/') === 0 || phoneticText.indexOf('[') === 0) {
      phonetic = truncateWithHonesty(phoneticText, MAX_PHONETIC_CHARS);
    }

    var audio = { text: '', truncated: false };
    if (Array.isArray(entry.phonetics)) {
      for (var p = 0; p < entry.phonetics.length; p += 1) {
        var candidate = entry.phonetics[p];
        if (candidate && typeof candidate.audio === 'string' && candidate.audio.trim()) {
          var sanitized = sanitizeLink(candidate.audio, MAX_AUDIO_CHARS);
          if (sanitized.text) { audio = sanitized; break; }
        }
      }
    }

    var meanings = Array.isArray(entry.meanings) ? entry.meanings : [];
    var meaning = null;
    for (var m = 0; m < meanings.length; m += 1) {
      var candidateMeaning = meanings[m];
      if (candidateMeaning && Array.isArray(candidateMeaning.definitions)
        && candidateMeaning.definitions.length > 0
        && candidateMeaning.definitions[0]
        && typeof candidateMeaning.definitions[0].definition === 'string'
        && candidateMeaning.definitions[0].definition.trim()) {
        meaning = candidateMeaning;
        break;
      }
    }
    if (!meaning) throw new Error('The dictionary response was malformed.');

    var definition = truncateWithHonesty(meaning.definitions[0].definition.trim(), MAX_DEFINITION_CHARS);
    var exampleRaw = typeof meaning.definitions[0].example === 'string' ? meaning.definitions[0].example.trim() : '';
    var example = truncateWithHonesty(exampleRaw, MAX_EXAMPLE_CHARS);
    var speech = truncateWithHonesty(typeof meaning.partOfSpeech === 'string' ? meaning.partOfSpeech.trim() : '', MAX_SPEECH_CHARS);

    var source = { text: '', truncated: false };
    if (Array.isArray(entry.sourceUrls)) {
      for (var s = 0; s < entry.sourceUrls.length; s += 1) {
        var sanitizedSource = sanitizeLink(entry.sourceUrls[s], MAX_SOURCE_CHARS);
        if (sanitizedSource.text) { source = sanitizedSource; break; }
      }
    }

    return {
      word: word.text,
      wordTruncated: word.truncated,
      phonetic: phonetic.text,
      audio: audio.text,
      audioTruncated: audio.truncated,
      partOfSpeech: speech.text,
      definition: definition.text,
      definitionTruncated: definition.truncated,
      example: example.text,
      exampleTruncated: example.truncated,
      sourceUrl: source.text,
      sourceTruncated: source.truncated,
      siteUrl: SITE_URL
    };
  }

  function classifyWordError(error) {
    var message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That word is not in the free dictionary. Check the spelling and try again.';
    }
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The dictionaryapi.dev endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The dictionaryapi.dev endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The dictionaryapi.dev endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The dictionary response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The dictionary response was too large to read safely. Try again later.';
    }
    if (message.indexOf('word was not recognized') !== -1) {
      return 'Please enter a plain word of 2 to 40 letters, or leave it empty for the word of the day.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The word-of-the-day glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchWord(fetch, requestedWord) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    var url;
    try {
      url = buildWordUrl(requestedWord);
    } catch (error) {
      var friendlyOnBuild = classifyWordError(error);
      throw new Error(friendlyOnBuild === null
        ? (error && error.message ? String(error.message) : 'The word was not recognized.')
        : friendlyOnBuild);
    }
    var response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The dictionary request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      var responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      var readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The dictionary response could not be read.');
      var text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The dictionary response was too large to read safely. Try again later.',
        malformedMessage: 'The dictionary response was malformed.',
        timeoutMessage: 'The dictionary request timed out.',
        streamRequiredMessage: 'The dictionary response could not be read.'
      });
      var payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The dictionary response was malformed.');
      }
      var record = parseEntry(payload);
      record.requestedWord = normalizeLookupWord(requestedWord) || '';
      record.url = url;
      return record;
    } catch (error) {
      var friendly = classifyWordError(error);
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
