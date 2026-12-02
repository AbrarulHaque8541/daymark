(function (root) {
  'use strict';

  // Keyless meal-idea glance card for the Daymark web prototype, powered by
  // the public TheMealDB open API (https://www.themealdb.com, no API key,
  // no account, no maintainer backend). Stateless like dad-joke-logic.js:
  // no DOM, no storage, so it is directly unit-testable and safe to reuse.
  // One tap returns one random meal idea: name, category, cuisine origin,
  // a short recipe excerpt, and a meal photo link served over HTTPS.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://www.themealdb.com/api/json/v1/1/random.php',
    maxPayloadBytes: 256 * 1024,
    maxNameChars: 120,
    maxCategoryChars: 60,
    maxAreaChars: 60,
    maxExcerptChars: 400,
    maxImageChars: 300,
    imagePrefix: 'https://www.themealdb.com/images/',
    buildsMealUrl: buildMealUrl,
    buildsRequestInit: buildRequestInit,
    parsesMeal: parseMeal,
    classifiesError: classifyMealError,
    fetchesMeal: fetchMeal
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMeal = api;

  function buildMealUrl() {
    return api.endpointBase;
  }

  function buildRequestInit() {
    return {
      cache: 'no-store'
    };
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function cleanOptionalText(value, maxChars) {
    if (value === null || value === undefined) return { text: '', truncated: false };
    if (typeof value !== 'string') return { text: '', truncated: false };
    const trimmed = value.trim();
    if (!trimmed) return { text: '', truncated: false };
    if (hasBadControlChars(trimmed)) return { text: '', truncated: false };
    return truncateText(trimmed, maxChars);
  }

  // TheMealDB /random.php answers with {"meals":[{...}]} — an array envelope
  // holding exactly one meal record. The parser is fail-closed: a non-object
  // payload, a missing or empty meals array, a non-object record, or a record
  // without a clean, human-readable strMeal string is rejected as malformed.
  // strCategory / strArea are optional and may be null in the API payload.
  // The photo link is only accepted when it is an HTTPS TheMealDB image URL.
  // Long text is shortened with honest truncation flags instead of being
  // hidden, and empty optional strings never reach the card.
  function parseMeal(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The meal response was malformed.');
    }
    if (!Array.isArray(payload.meals) || payload.meals.length === 0) {
      throw new Error('The meal API returned no meal. Try again in a moment.');
    }
    const record = payload.meals[0];
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('The meal response was malformed.');
    }
    const rawName = record.strMeal;
    if (typeof rawName !== 'string' || !rawName.trim()) {
      throw new Error('The meal response was malformed.');
    }
    if (hasBadControlChars(rawName)) {
      throw new Error('The meal response was malformed.');
    }
    const name = truncateText(rawName.trim(), api.maxNameChars);
    if (!name.text) {
      throw new Error('The meal response was malformed.');
    }

    const category = cleanOptionalText(record.strCategory, api.maxCategoryChars);
    const area = cleanOptionalText(record.strArea, api.maxAreaChars);

    const rawInstructions = typeof record.strInstructions === 'string' ? record.strInstructions : '';
    const normalizedInstructions = rawInstructions.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    let excerpt = { text: '', truncated: false };
    if (normalizedInstructions && !hasBadControlChars(normalizedInstructions)) {
      excerpt = truncateText(normalizedInstructions, api.maxExcerptChars);
    }

    let imageUrl = '';
    const rawImage = record.strMealThumb;
    if (typeof rawImage === 'string' && rawImage.indexOf(api.imagePrefix) === 0) {
      const image = truncateText(rawImage.trim(), api.maxImageChars);
      if (image.text && !hasBadControlChars(image.text)) imageUrl = image.text;
    }

    return {
      name: name.text,
      nameTruncated: name.truncated,
      category: category.text,
      area: area.text,
      excerpt: excerpt.text,
      excerptTruncated: excerpt.truncated,
      imageUrl: imageUrl
    };
  }

  function classifyMealError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public meal API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The meal endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The meal API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The meal API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The meal response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The meal response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The meal idea glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchMeal(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildMealUrl();
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The meal request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The meal response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The meal response was too large to read safely. Try again later.',
        malformedMessage: 'The meal response was malformed.',
        timeoutMessage: 'The meal request timed out.',
        streamRequiredMessage: 'The meal response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The meal response was malformed.');
      }
      const parsed = parseMeal(payload);
      parsed.url = url;
      return parsed;
    } catch (error) {
      const friendly = classifyMealError(error);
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
