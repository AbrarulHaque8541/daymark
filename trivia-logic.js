(function (root) {
  'use strict';

  // Keyless trivia glance card for the Daymark web prototype, powered by the
  // public Open Trivia DB open API (opentdb.com/api.php, no API key, no
  // account, no maintainer backend). Stateless like qibla-logic.js: no DOM,
  // no storage, so it is directly unit-testable and safe to reuse. One tap
  // returns a single trivia question with its answer. Questions are decoded
  // from the API's base64 encoding (encode=base64) with our own pure-JS
  // decoder, so no atob/text-decoder dependency is needed anywhere.
  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://opentdb.com/api.php',
    maxPayloadBytes: 256 * 1024,
    maxQuestionChars: 400,
    maxAnswerChars: 200,
    maxWrongAnswers: 4,
    maxWrongListChars: 300,
    decodesBase64: decodeBase64,
    normalizesCategory: normalizeCategory,
    normalizesDifficulty: normalizeDifficulty,
    categories: categoryList,
    buildsTriviaUrl: buildTriviaUrl,
    parsesTrivia: parseTrivia,
    classifiesError: classifyTriviaError,
    fetchesTrivia: fetchTrivia
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkTrivia = api;

  // Small fixed offline category table (Open Trivia DB category ids).
  // Nothing is fetched or saved for this; it only selects which category id
  // to ask the public API about. General Knowledge is the default (id 9).
  const CATEGORIES = [
    { id: 9, name: 'General Knowledge' },
    { id: 18, name: 'Computers' },
    { id: 19, name: 'Mathematics' },
    { id: 17, name: 'Science and Nature' },
    { id: 22, name: 'Geography' },
    { id: 23, name: 'History' },
    { id: 21, name: 'Sports' },
    { id: 25, name: 'Art' },
    { id: 27, name: 'Animals' },
    { id: 11, name: 'Film' },
    { id: 12, name: 'Music' },
    { id: 20, name: 'Mythology' }
  ];

  const DIFFICULTIES = ['easy', 'medium', 'hard'];

  function categoryList() {
    return CATEGORIES.map((category) => ({ id: category.id, name: category.name }));
  }

  function normalizeCategory(value) {
    if (value === null || value === undefined) return CATEGORIES[0];
    if (typeof value === 'number' && Number.isFinite(value)) {
      for (let i = 0; i < CATEGORIES.length; i += 1) {
        if (CATEGORIES[i].id === value) return { id: CATEGORIES[i].id, name: CATEGORIES[i].name };
      }
      return null;
    }
    if (typeof value !== 'string') return null;
    if (!value.trim()) return CATEGORIES[0];
    const wanted = value.trim().toLowerCase();
    for (let i = 0; i < CATEGORIES.length; i += 1) {
      if (CATEGORIES[i].name.toLowerCase() === wanted) {
        return { id: CATEGORIES[i].id, name: CATEGORIES[i].name };
      }
      if (String(CATEGORIES[i].id) === wanted) {
        return { id: CATEGORIES[i].id, name: CATEGORIES[i].name };
      }
    }
    return null;
  }

  function normalizeDifficulty(value) {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') return null;
    const wanted = value.trim().toLowerCase();
    if (!wanted || wanted === 'any' || wanted === 'mixed') return null;
    for (let i = 0; i < DIFFICULTIES.length; i += 1) {
      if (DIFFICULTIES[i] === wanted) return DIFFICULTIES[i];
    }
    return null;
  }

  function decodeBase64(text) {
    if (typeof text !== 'string') return null;
    const trimmed = text.trim();
    if (!trimmed || trimmed.length % 4 !== 0) return null;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const lookup = {};
    for (let i = 0; i < alphabet.length; i += 1) lookup[alphabet.charAt(i)] = i;
    const bytes = [];
    let buffer = 0;
    let bits = 0;
    for (let i = 0; i < trimmed.length; i += 1) {
      const character = trimmed.charAt(i);
      if (character === '=') {
        // padding is only allowed in the final two positions
        if (i < trimmed.length - 2) return null;
        continue;
      }
      const code = lookup[character];
      if (code === undefined) return null;
      buffer = (buffer << 6) | code;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes.push((buffer >> bits) & 0xff);
        buffer &= (1 << bits) - 1;
      }
    }
    // Decode the bytes as UTF-8, fail-closed on invalid sequences.
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) {
      const first = bytes[i];
      if (first < 0x80) {
        out += String.fromCharCode(first);
      } else if ((first & 0xe0) === 0xc0 && i + 1 < bytes.length && (bytes[i + 1] & 0xc0) === 0x80) {
        out += String.fromCharCode(((first & 0x1f) << 6) | (bytes[i + 1] & 0x3f));
        i += 1;
      } else if ((first & 0xf0) === 0xe0 && i + 2 < bytes.length
        && (bytes[i + 1] & 0xc0) === 0x80 && (bytes[i + 2] & 0xc0) === 0x80) {
        out += String.fromCharCode(
          ((first & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f)
        );
        i += 2;
      } else {
        return null;
      }
    }
    return out;
  }

  function boundedDecoded(value) {
    if (typeof value !== 'string' || !value) return null;
    const decoded = decodeBase64(value);
    if (decoded === null) return null;
    for (let i = 0; i < decoded.length; i += 1) {
      const code = decoded.charCodeAt(i);
      if (code < 32 && code !== 9) return null;
    }
    return decoded;
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  function buildTriviaUrl(category, difficulty) {
    const resolved = normalizeCategory(category);
    if (!resolved) throw new Error('That category is not in the list.');
    const level = normalizeDifficulty(difficulty);
    if (level === null && typeof difficulty === 'string' && difficulty.trim()
      && difficulty.trim().toLowerCase() !== 'any' && difficulty.trim().toLowerCase() !== 'mixed') {
      throw new Error('That difficulty is not recognized.');
    }
    let url = api.endpointBase + '?amount=1&encode=base64&category=' + resolved.id;
    if (level !== null) url += '&difficulty=' + level;
    return url;
  }

  function parseTrivia(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The trivia response was malformed.');
    }
    if (!Array.isArray(payload.results)) {
      throw new Error('The trivia response was malformed.');
    }
    if (payload.response_code !== 0 || payload.results.length < 1) {
      throw new Error('The trivia API returned no question for this selection.');
    }
    const first = payload.results[0];
    if (!first || typeof first !== 'object' || Array.isArray(first)) {
      throw new Error('The trivia response was malformed.');
    }
    const question = boundedDecoded(first.question);
    if (question === null) throw new Error('The trivia response was malformed.');
    const correct = boundedDecoded(first.correct_answer);
    if (correct === null) throw new Error('The trivia response was malformed.');
    const category = boundedDecoded(first.category);
    if (category === null) throw new Error('The trivia response was malformed.');
    const difficulty = boundedDecoded(first.difficulty);
    if (difficulty === null || DIFFICULTIES.indexOf(difficulty) === -1) {
      throw new Error('The trivia response was malformed.');
    }
    const wrongRaw = Array.isArray(first.incorrect_answers) ? first.incorrect_answers : [];
    if (wrongRaw.length > api.maxWrongAnswers) {
      throw new Error('The trivia response was malformed.');
    }
    const wrong = [];
    for (let i = 0; i < wrongRaw.length; i += 1) {
      const decoded = boundedDecoded(wrongRaw[i]);
      if (decoded === null) throw new Error('The trivia response was malformed.');
      wrong.push(decoded);
    }
    let type = '';
    if (typeof first.type === 'string' && first.type) {
      const decodedType = boundedDecoded(first.type);
      if (decodedType === null) throw new Error('The trivia response was malformed.');
      type = decodedType;
    }
    const questionShaped = truncateText(question, api.maxQuestionChars);
    const correctShaped = truncateText(correct, api.maxAnswerChars);
    const categoryShaped = truncateText(category, api.maxAnswerChars);
    const wrongShaped = wrong.map((item) => truncateText(item, api.maxAnswerChars));
    return {
      category: categoryShaped.text,
      difficulty: difficulty,
      type: type,
      question: questionShaped.text,
      questionTruncated: questionShaped.truncated,
      answer: correctShaped.text,
      answerTruncated: correctShaped.truncated,
      wrongAnswers: wrongShaped.map((item) => item.text),
      wrongTruncated: wrongShaped.some((item) => item.truncated)
    };
  }

  function classifyTriviaError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public Open Trivia DB limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The trivia endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Open Trivia DB rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Open Trivia DB had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The trivia response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The trivia response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The trivia glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchTrivia(fetch, category, difficulty) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildTriviaUrl(category, difficulty);
    let response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The trivia request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The trivia response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The trivia response was too large to read safely. Try again later.',
        malformedMessage: 'The trivia response was malformed.',
        timeoutMessage: 'The trivia request timed out.',
        streamRequiredMessage: 'The trivia response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The trivia response was malformed.');
      }
      const record = parseTrivia(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyTriviaError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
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
})(typeof globalThis !== 'undefined' ? globalThis : this);
