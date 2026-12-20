(function (root) {
  'use strict';

  // Keyless fruit-nutrition glance card for the Daymark web prototype,
  // powered by the free public Fruityvice API at fruityvice.com (no API
  // key, no account, no maintainer backend). Stateless like every other
  // glance card: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. There is NO user text input at all: the request URL is
  // built from a pinned host plus a locally drawn name validated against
  // the pinned fruit whitelist, so nothing user-supplied can ever reach
  // the endpoint. A missing fruit name (HTTP 404) triggers an honest
  // local redraw, up to four attempts, and the parser is fail-closed on
  // the fruit core (name echo against the whitelist, id) while dirty
  // optional fields degrade to null instead of rejecting the draw.
  // Nothing is ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://www.fruityvice.com',
    fruitPathPrefix: '/api/fruit/',
    fruitPagePrefix: 'https://www.fruityvice.com/api/fruit/',
    fruits: [
      'apple', 'banana', 'orange', 'strawberry', 'mango', 'cherry',
      'watermelon', 'pineapple', 'grape', 'kiwi', 'peach', 'pear',
      'lemon', 'plum', 'papaya', 'raspberry', 'blueberry', 'blackberry',
      'apricot', 'fig', 'guava', 'lychee', 'pomegranate', 'tangerine',
      'lime', 'avocado', 'cranberry', 'tomato', 'melon'
    ],
    maxDrawAttempts: 4,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxNutrition: 2000,
    buildsFruitUrl: buildsFruitUrl,
    drawsFruitName: drawsFruitName,
    parsesFruit: parsesFruit,
    classifiesError: classifyFruitError,
    fetchesFruit: fetchFruit
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkFruit = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    return value;
  }

  function isIntegerInRange(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= min && value <= max;
  }

  function isWhitelistedName(name) {
    return api.fruits.indexOf(name) !== -1;
  }

  function buildsFruitUrl(name) {
    if (typeof name !== 'string' || !isWhitelistedName(name)) {
      throw new Error('The fruit name is outside the pinned whitelist.');
    }
    return api.endpoint + api.fruitPathPrefix + name;
  }

  function drawsFruitName(rng) {
    const roll = typeof rng === 'function' ? rng : function () { return Math.random(); };
    const raw = roll() * api.fruits.length;
    if (typeof raw !== 'number' || !isFinite(raw)) {
      throw new Error('The fruit draw produced an invalid roll.');
    }
    let index = Math.floor(raw);
    if (index < 0) index = 0;
    if (index > api.fruits.length - 1) index = api.fruits.length - 1;
    return api.fruits[index];
  }

  // A nutrition number is only kept when it is a finite number inside the
  // pinned range; a dirty or missing value degrades to null (rendered as
  // "not reported"), it never rejects the fruit.
  function cleanNutritionValue(value) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    if (value < 0 || value > api.maxNutrition) return null;
    return value;
  }

  // Parse one fruit. REQUIRED core: the name must be a clean bounded
  // string that matches the requested whitelist entry case-insensitively
  // and the id must be a small positive integer. Optional fields (family,
  // order, genus, per-nutrient numbers) degrade to null instead of
  // dropping the draw.
  function parsesFruit(payload, requestedName) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The fruit response was malformed.');
    }
    if (typeof requestedName !== 'string' || !isWhitelistedName(requestedName)) {
      throw new Error('The fruit name is outside the pinned whitelist.');
    }
    const name = cleanBounded(payload.name, 60);
    if (name === null || name.toLowerCase() !== requestedName.toLowerCase()) {
      throw new Error('The fruit response was malformed.');
    }
    if (!isIntegerInRange(payload.id, 1, 1000)) {
      throw new Error('The fruit response was malformed.');
    }
    let family = cleanBounded(payload.family, 80);
    let order = cleanBounded(payload.order, 80);
    let genus = cleanBounded(payload.genus, 80);
    let nutritions = null;
    if (payload.nutritions && typeof payload.nutritions === 'object' && !Array.isArray(payload.nutritions)) {
      nutritions = {
        calories: cleanNutritionValue(payload.nutritions.calories),
        fat: cleanNutritionValue(payload.nutritions.fat),
        sugar: cleanNutritionValue(payload.nutritions.sugar),
        carbohydrates: cleanNutritionValue(payload.nutritions.carbohydrates),
        protein: cleanNutritionValue(payload.nutritions.protein)
      };
    }
    return {
      requestedName: requestedName,
      id: payload.id,
      sourceUrl: api.endpoint + api.fruitPathPrefix + requestedName,
      name: name,
      family: family,
      order: order,
      genus: genus,
      nutritions: nutritions
    };
  }

  function classifyFruitError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public fruit service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The fruit service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The fruit data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The fruit data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The fruit spotlight is unavailable in this environment.';
    }
    return null;
  }

  async function readFruitPayload(fetch, url, controller, timer) {
    const init = {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { 'Accept': 'application/json' }
    };
    if (controller) init.signal = controller.signal;
    const response = await fetch(url, init);
    if (!response || typeof response !== 'object') {
      throw new Error('The fruit request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const responseBodyModule = (typeof require === 'function')
      ? require('./response-body-logic.js')
      : (root.DaymarkResponseBody || null);
    const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
      ? responseBodyModule.readBoundedText
      : null;
    if (!readBoundedText) throw new Error('The fruit data could not be read.');
    const text = await readBoundedText(response, api.maxPayloadBytes, {
      timeoutMessage: 'The fruit request timed out.',
      streamRequiredMessage: 'The fruit data could not be read.'
    });
    let payload;
    try { payload = JSON.parse(text); } catch (error) {
      throw new Error('The fruit response was malformed.');
    }
    return payload;
  }

  // Draw a random fruit: a local roll over the pinned whitelist, up to
  // maxDrawAttempts attempts so a missing name (HTTP 404) is redrawn
  // honestly instead of failing the draw.
  async function fetchFruit(fetch, rng) {
    if (typeof fetch !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    let lastMissing = null;
    for (let attempt = 1; attempt <= api.maxDrawAttempts; attempt += 1) {
      const name = drawsFruitName(rng);
      const url = buildsFruitUrl(name);
      let controller = null;
      if (typeof root.AbortController === 'function') {
        controller = new root.AbortController();
        var timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
      }
      try {
        const payload = await readFruitPayload(fetch, url, controller, timer);
        return parsesFruit(payload, name);
      } catch (error) {
        const message = error && error.message ? String(error.message) : '';
        if (message === 'HTTP 404') {
          lastMissing = name;
          continue;
        }
        const friendly = classifyFruitError(error);
        if (friendly === null) throw error;
        const typed = new Error(friendly);
        typed.originalMessage = error && error.message ? String(error.message) : '';
        throw typed;
      } finally {
        if (controller && typeof root.clearTimeout === 'function') {
          try { root.clearTimeout(timer); } catch (cleanupError) { /* best effort */ }
        }
      }
    }
    throw new Error('The fruit spotlight could not find an available fruit after '
      + api.maxDrawAttempts + ' draws (last missing name ' + String(lastMissing) + '). Try again in a moment.');
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
