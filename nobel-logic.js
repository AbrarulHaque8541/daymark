(function (root) {
  'use strict';

  // Keyless Nobel laureate spotlight glance card for the Daymark web
  // prototype, powered by the public Nobel Prize API (api.nobelprize.org,
  // no API key, no account, no maintainer backend). Stateless like every
  // other glance card: no DOM, no storage, so it is directly
  // unit-testable and safe to reuse. The year is drawn locally and the
  // request is fully pinned; no user free text ever reaches the endpoint.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.nobelprize.org/2.1/nobelPrizes',
    docUrl: 'https://www.nobelprize.org/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    minYear: 1901,
    maxYear: 2025,
    maxPrizes: 20,
    maxLaureates: 4,
    maxIdDigits: 6,
    maxNameChars: 120,
    maxNameDisplay: 80,
    maxCategoryChars: 80,
    maxMotivationChars: 600,
    maxMotivationDisplay: 300,
    maxAttempts: 4,
    buildsYearUrl: buildYearUrl,
    drawsYear: drawYear,
    parsesPrizes: parseNobelPrizes,
    choosesSpotlight: chooseSpotlight,
    classifiesError: classifyNobelError,
    fetchesSpotlight: fetchNobelSpotlight
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNobel = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9) return true;
    }
    return false;
  }

  function isDigits(value, minLen, maxLen) {
    if (typeof value !== 'string' || value.length < minLen || value.length > maxLen) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    return true;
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

  // A drawn year must be a plain integer inside the pinned Nobel history
  // window; 2026 onward has no awarded ceremony recorded yet.
  function validateYear(year) {
    if (typeof year !== 'number' || !isFinite(year)) return null;
    if (Math.floor(year) !== year) return null;
    if (year < api.minYear || year > api.maxYear) return null;
    return year;
  }

  // The URL is fully pinned: only a validated year reaches the endpoint.
  function buildYearUrl(year) {
    const safeYear = validateYear(year);
    if (safeYear === null) {
      throw new Error('That year is outside the recorded Nobel Prize range.');
    }
    return api.endpoint + '?nobelPrizeYear=' + String(safeYear) + '&format=json';
  }

  // The year draw happens locally with an injectable rng so the card is
  // deterministic under test. A non-function rng falls back to
  // Math.random; a malformed roll throws instead of silently degrading.
  function drawYear(rng) {
    const roll = typeof rng === 'function' ? rng() : Math.random();
    if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) {
      throw new Error('The Nobel spotlight draw was malformed.');
    }
    const span = api.maxYear - api.minYear + 1;
    const year = api.minYear + Math.floor(roll * span);
    return validateYear(Math.min(year, api.maxYear));
  }

  function drawIndex(length, rng) {
    const roll = typeof rng === 'function' ? rng() : Math.random();
    if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) {
      throw new Error('The Nobel spotlight draw was malformed.');
    }
    return Math.min(length - 1, Math.floor(roll * length));
  }

  // One laureate must carry a clean numeric id, a clean display name
  // (knownName.en first, fullName.en as the fallback) and, when present,
  // a clean motivation citation. A missing motivation degrades honestly;
  // a laureate without any clean name is rejected with its prize.
  function parseLaureate(laureate) {
    if (!laureate || typeof laureate !== 'object' || Array.isArray(laureate)) return null;
    if (!isDigits(laureate.id, 1, api.maxIdDigits)) return null;
    let name = null;
    if (laureate.knownName && typeof laureate.knownName === 'object') {
      name = parseCleanText(laureate.knownName.en, api.maxNameChars);
    }
    if (name === null && laureate.fullName && typeof laureate.fullName === 'object') {
      name = parseCleanText(laureate.fullName.en, api.maxNameChars);
    }
    if (name === null) return null;
    let motivation = null;
    if (laureate.motivation && typeof laureate.motivation === 'object') {
      motivation = parseCleanText(laureate.motivation.en, api.maxMotivationChars);
    }
    return {
      id: laureate.id,
      name: name,
      display: truncate(name, api.maxNameDisplay),
      motivation: motivation,
      motivationDisplay: motivation === null ? null : truncate(motivation, api.maxMotivationDisplay)
    };
  }

  // One prize row must match the requested year exactly and carry a
  // clean category plus at least one clean laureate; anything else
  // rejects the row (fail-closed) instead of rendering half-truths.
  function parsePrize(prize, requestedYear) {
    if (!prize || typeof prize !== 'object' || Array.isArray(prize)) return null;
    if (!isDigits(prize.awardYear, 4, 4) || prize.awardYear !== String(requestedYear)) return null;
    const category = prize.category && typeof prize.category === 'object'
      ? parseCleanText(prize.category.en, api.maxCategoryChars)
      : null;
    if (category === null) return null;
    if (!Array.isArray(prize.laureates) || prize.laureates.length < 1 || prize.laureates.length > api.maxLaureates) {
      return null;
    }
    const laureates = [];
    for (let i = 0; i < prize.laureates.length; i += 1) {
      const laureate = parseLaureate(prize.laureates[i]);
      if (laureate === null) return null;
      laureates.push(laureate);
    }
    return { category: category, laureates: laureates };
  }

  // The Nobel answer for a healthy year query is
  // { nobelPrizes: [ { awardYear, category: { en }, laureates: [ ... ] }, ... ] }.
  // An empty array is the honest "no prizes were recorded that year"
  // result (the wartime years are genuinely absent from the record).
  function parseNobelPrizes(payload, requestedYear) {
    const safeYear = validateYear(requestedYear);
    if (safeYear === null) {
      throw new Error('That year is outside the recorded Nobel Prize range.');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The Nobel Prize response was malformed.');
    }
    if (!Array.isArray(payload.nobelPrizes) || payload.nobelPrizes.length > api.maxPrizes) {
      throw new Error('The Nobel Prize response was malformed.');
    }
    if (payload.nobelPrizes.length === 0) {
      return { year: safeYear, prizes: [] };
    }
    const prizes = [];
    for (let i = 0; i < payload.nobelPrizes.length; i += 1) {
      const prize = parsePrize(payload.nobelPrizes[i], safeYear);
      if (prize === null) {
        throw new Error('The Nobel Prize response was malformed.');
      }
      prizes.push(prize);
    }
    return { year: safeYear, prizes: prizes };
  }

  function chooseSpotlight(yearResult, rng) {
    if (!yearResult || !Array.isArray(yearResult.prizes) || yearResult.prizes.length === 0) {
      return null;
    }
    const prize = yearResult.prizes[drawIndex(yearResult.prizes.length, rng)];
    const laureate = prize.laureates[drawIndex(prize.laureates.length, rng)];
    return {
      year: yearResult.year,
      category: prize.category,
      name: laureate.name,
      display: laureate.display,
      motivation: laureate.motivation,
      motivationDisplay: laureate.motivationDisplay,
      profileUrl: api.docUrl
    };
  }

  function classifyNobelError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('No Nobel Prize records') === 0) {
      return message;
    }
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Nobel Prize API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That Nobel Prize year was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Nobel Prize API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Nobel Prize API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Nobel Prize data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Nobel Prize data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Nobel spotlight is unavailable in this environment.';
    }
    return null;
  }

  async function readYear(fetchImpl, url) {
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
        throw new Error('The Nobel Prize request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Nobel Prize data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Nobel Prize data was too large to read safely. Try again later.',
        malformedMessage: 'The Nobel Prize response was malformed.',
        timeoutMessage: 'The Nobel Prize request timed out.',
        streamRequiredMessage: 'The Nobel Prize data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The Nobel Prize response was malformed.');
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

  // Draw up to maxAttempts years; empty years (e.g. the wartime gaps)
  // redraw instead of dead-ending the card, and an exhausted run is an
  // honest, friendly miss rather than a rendered lie.
  async function fetchNobelSpotlight(fetchImpl, rng) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch is unavailable in this environment.');
    for (let attempt = 0; attempt < api.maxAttempts; attempt += 1) {
      const year = drawYear(rng);
      const payload = await readYear(fetchImpl, buildYearUrl(year));
      const yearResult = parseNobelPrizes(payload, year);
      const spotlight = chooseSpotlight(yearResult, rng);
      if (spotlight !== null) return spotlight;
    }
    throw new Error('No Nobel Prize records were found for the drawn years. Try again in a moment.');
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
