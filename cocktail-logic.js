(function (root) {
  'use strict';

  // Keyless cocktail spotlight glance card for the Daymark web prototype,
  // powered by the free public TheCocktailDB API (thecocktaildb.com: no
  // API key, no account, no maintainer backend). Stateless like every
  // other glance card: no DOM, no storage, so it is directly unit-testable
  // and safe to reuse. There is NO user text input at all: the request URL
  // is a single pinned constant, so nothing user-supplied can ever reach
  // the endpoint. The parser is fail-closed on the required core (clean
  // numeric drink id and clean bounded drink name inside a single-entry
  // drinks array) while dirty optional fields (category, alcohol class,
  // glass, IBA badge, instructions, thumbnail, ingredient pairs) degrade
  // to null instead of rejecting the drink. Nothing is ever persisted on
  // the device, and no third-party image hosts are rendered: the only
  // image prefix ever accepted lives on the same pinned API host.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://www.thecocktaildb.com/api/json/v1/1/random.php',
    imagePrefix: 'https://www.thecocktaildb.com/images/media/drink/',
    sourcePageUrl: 'https://www.thecocktaildb.com',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxNameChars: 80,
    maxSmallChars: 80,
    maxInstructionChars: 2000,
    maxIngredientChars: 60,
    maxMeasureChars: 30,
    maxIngredientPairs: 15,
    parsesCocktail: parsesCocktail,
    classifiesError: classifyError,
    fetchesRandomCocktail: fetchRandomCocktail
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCocktail = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  // Same as cleanBounded but tolerant of leading/trailing spaces, which
  // the public API routinely pads onto measure strings. The trimmed value
  // must itself stay clean and bounded.
  function cleanBoundedTrimmed(value, maxRaw) {
    if (typeof value !== 'string') return null;
    const trimmed = value.replace(/^ +| +$/g, '');
    return cleanBounded(trimmed, maxRaw);
  }

  function isIntInRange(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= min && value <= max;
  }

  // Clean numeric drink id: bounded digits, parsed without parseInt.
  function parsesDrinkId(value) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > 10) return null;
    let parsed = 0;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return null;
      parsed = parsed * 10 + (code - 48);
      if (parsed > 1000000000) return null;
    }
    if (parsed < 1) return null;
    return parsed;
  }

  // Thumbnail pinned onto the same host as the API, bounded, no doubled
  // slash, jpg/png/gif only. Dirty or foreign URLs degrade to null.
  function parsesThumb(value) {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') return null;
    if (value.lastIndexOf(api.imagePrefix, 0) !== 0) return null;
    const suffix = value.slice(api.imagePrefix.length);
    if (suffix.length < 5 || suffix.length > 120) return null;
    if (value.indexOf('//', api.imagePrefix.length - 1) !== -1) return null;
    const dot = suffix.lastIndexOf('.');
    if (dot < 1) return null;
    const ext = suffix.slice(dot + 1).toLowerCase();
    if (ext !== 'jpg' && ext !== 'png' && ext !== 'gif') return null;
    for (let i = 0; i < suffix.length; i += 1) {
      const code = suffix.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const upper = code >= 65 && code <= 90;
      const lower = code >= 97 && code <= 122;
      if (!digit && !upper && !lower && code !== 47 && code !== 45 && code !== 95 && code !== 46) return null;
    }
    return value;
  }

  // One ingredient/measurement pair. The ingredient name is required per
  // pair (empty slots end the list); a dirty measure degrades the measure
  // to null without dropping the ingredient.
  function parsesIngredientPairs(value, maxPairs) {
    const pairs = [];
    if (!value || typeof value !== 'object' || Array.isArray(value)) return pairs;
    for (let i = 1; i <= maxPairs; i += 1) {
      const name = cleanBounded(value['strIngredient' + i], api.maxIngredientChars);
      if (name === null) break;
      const measure = cleanBoundedTrimmed(value['strMeasure' + i], api.maxMeasureChars);
      pairs.push({ name: name, measure: measure === null ? null : measure });
    }
    return pairs;
  }

  function parsesCocktail(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The cocktail response was malformed.');
    }
    const drinks = payload.drinks;
    if (!Array.isArray(drinks) || drinks.length !== 1) {
      throw new Error('The cocktail response was malformed.');
    }
    const raw = drinks[0];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('The cocktail response was malformed.');
    }
    const id = parsesDrinkId(raw.idDrink);
    if (id === null) throw new Error('The cocktail response was malformed.');
    const name = cleanBounded(raw.strDrink, api.maxNameChars);
    if (name === null) throw new Error('The cocktail response was malformed.');
    return {
      id: id,
      name: name,
      category: cleanBounded(raw.strCategory, api.maxSmallChars),
      alcoholClass: cleanBounded(raw.strAlcoholic, api.maxSmallChars),
      glass: cleanBounded(raw.strGlass, api.maxSmallChars),
      ibaBadge: cleanBounded(raw.strIBA, api.maxSmallChars),
      instructions: cleanBounded(raw.strInstructions, api.maxInstructionChars),
      thumbUrl: parsesThumb(raw.strDrinkThumb),
      ingredients: parsesIngredientPairs(raw, api.maxIngredientPairs)
    };
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public cocktail API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The cocktail API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The cocktail API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The cocktail data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The cocktail data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The cocktail card is unavailable in this environment.';
    }
    return null;
  }

  function readResponseBounded(response) {
    const responseBodyModule = (typeof require === 'function')
      ? require('./response-body-logic.js')
      : (root.DaymarkResponseBody || null);
    const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
      ? responseBodyModule.readBoundedText
      : null;
    if (!readBoundedText) throw new Error('The cocktail data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The cocktail data was too large to read safely. Try again later.',
      malformedMessage: 'The cocktail response was malformed.',
      timeoutMessage: 'The cocktail request timed out.',
      streamRequiredMessage: 'The cocktail data could not be read.'
    });
  }

  async function fetchJson(url, fetchImpl, controller) {
    const init = {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { 'Accept': 'application/json' }
    };
    if (controller) init.signal = controller.signal;
    const response = await fetchImpl(url, init);
    if (!response || typeof response !== 'object') {
      throw new Error('The cocktail request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The cocktail response was malformed.');
    }
  }

  function cancelResponse(response) {
    if (response && response.body && typeof response.body.cancel === 'function') {
      try {
        const cancellation = response.body.cancel();
        if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
      } catch (error) {
        // the caller already has its answer; the stream cleanup is best-effort
      }
    }
  }

  async function fetchRandomCocktail(fetchImpl) {
    if (typeof fetchImpl !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    let controller = null;
    let timer = null;
    if (typeof root.AbortController === 'function') {
      controller = new root.AbortController();
      timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
    }
    try {
      const url = api.endpoint;
      if (url !== api.endpoint || url.lastIndexOf('https://', 0) !== 0) {
        throw new Error('The cocktail response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      return parsesCocktail(result.payload);
    } catch (error) {
      const friendly = classifyError(error);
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
})(typeof globalThis !== 'undefined' ? globalThis : this);
