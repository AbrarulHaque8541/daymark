(function (root) {
  'use strict';

  // Keyless Westeros codex (A Song of Ice and Fire) glance card for the
  // Daymark web prototype, powered by the free public An API of Ice and
  // Fire at anapioficeandfire.com (no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. There is NO user
  // text input at all: the request URL is built from a pinned host plus a
  // locally drawn integer id validated into the pinned 1..2135 range, so
  // nothing user-supplied can ever reach the endpoint. Sparse missing ids
  // (HTTP 404) trigger an honest local redraw, up to four attempts, and
  // the parser is fail-closed on the character core (url echo, name) and
  // degrades dirty optional fields to null instead of rejecting the draw.
  // Nothing is ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://anapioficeandfire.com',
    characterPathPrefix: '/api/characters/',
    characterPagePrefix: 'https://anapioficeandfire.com/api/characters/',
    minCharacterId: 1,
    maxCharacterId: 2135,
    maxDrawAttempts: 4,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxListItems: 8,
    maxShownListItems: 3,
    maxShownAliases: 2,
    buildsCharacterUrl: buildsCharacterUrl,
    drawsCharacterId: drawsCharacterId,
    parsesCharacter: parsesCharacter,
    classifiesError: classifyCharacterError,
    fetchesCharacter: fetchCharacter
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkWesteros = api;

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

  function buildsCharacterUrl(id) {
    if (!isIntegerInRange(id, api.minCharacterId, api.maxCharacterId)) {
      throw new Error('The character id is outside the pinned codex range.');
    }
    return api.endpoint + api.characterPathPrefix + String(id);
  }

  function drawsCharacterId(rng) {
    const roll = typeof rng === 'function' ? rng : function () { return Math.random(); };
    const raw = roll() * (api.maxCharacterId - api.minCharacterId + 1);
    if (typeof raw !== 'number' || !isFinite(raw)) {
      throw new Error('The character draw produced an invalid roll.');
    }
    let id = Math.floor(raw) + api.minCharacterId;
    if (id < api.minCharacterId) id = api.minCharacterId;
    if (id > api.maxCharacterId) id = api.maxCharacterId;
    return id;
  }

  // A list field is only kept when every entry is a clean bounded string.
  // A dirty list degrades to null (rendered as "not reported"), it never
  // rejects the character.
  function cleanList(value, maxItems, maxRaw) {
    if (value === undefined || value === null) return null;
    if (!Array.isArray(value)) return null;
    if (value.length < 1 || value.length > maxItems) return null;
    const out = [];
    for (let i = 0; i < value.length; i += 1) {
      const entry = cleanBounded(value[i], maxRaw);
      if (entry === null) return null;
      out.push(entry);
    }
    return out;
  }

  // Parse one character. REQUIRED core: the url echo must equal the
  // pinned endpoint plus the requested id (no trailing slash) and the
  // name must be a clean bounded string. Optional fields degrade to null
  // instead of dropping the draw. Empty-string optional fields (the API
  // uses '' for unknown) are honest "not reported" values.
  function parsesCharacter(payload, requestedId) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The codex response was malformed.');
    }
    if (!isIntegerInRange(requestedId, api.minCharacterId, api.maxCharacterId)) {
      throw new Error('The character id is outside the pinned codex range.');
    }
    const expectedUrl = api.endpoint + api.characterPathPrefix + String(requestedId);
    // Exact echo required: a trailing slash, a different id, a
    // protocol-relative url or a foreign host is refused outright.
    if (typeof payload.url !== 'string' || payload.url !== expectedUrl) {
      throw new Error('The codex response was malformed.');
    }
    const name = cleanBounded(payload.name, 200);
    if (name === null) {
      throw new Error('The codex response was malformed.');
    }
    let gender = cleanBounded(payload.gender, 40);
    let culture = cleanBounded(payload.culture, 80);
    let born = cleanBounded(payload.born, 100);
    let died = cleanBounded(payload.died, 100);
    const titles = cleanList(payload.titles, api.maxListItems, 120);
    const aliases = cleanList(payload.aliases, api.maxListItems, 120);
    const tvSeries = cleanList(payload.tvSeries, api.maxListItems, 60);
    const playedBy = cleanList(payload.playedBy, api.maxListItems, 80);
    return {
      id: requestedId,
      sourceUrl: expectedUrl,
      name: name,
      gender: gender,
      culture: culture,
      born: born,
      died: died,
      titles: titles,
      aliases: aliases,
      tvSeries: tvSeries,
      playedBy: playedBy
    };
  }

  function classifyCharacterError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public codex service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The codex service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The codex data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The codex data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Westeros codex is unavailable in this environment.';
    }
    return null;
  }

  async function readCharacterPayload(fetch, url, controller, timer) {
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
      throw new Error('The codex request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const responseBodyModule = (typeof require === 'function')
      ? require('./response-body-logic.js')
      : (root.DaymarkResponseBody || null);
    const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
      ? responseBodyModule.readBoundedText
      : null;
    if (!readBoundedText) throw new Error('The codex data could not be read.');
    const text = await readBoundedText(response, api.maxPayloadBytes, {
      timeoutMessage: 'The codex request timed out.',
      streamRequiredMessage: 'The codex data could not be read.'
    });
    let payload;
    try { payload = JSON.parse(text); } catch (error) {
      throw new Error('The codex response was malformed.');
    }
    return payload;
  }

  // Draw a random character: a local integer roll in the pinned range,
  // up to maxDrawAttempts attempts so sparse missing ids (HTTP 404) are
  // redrawn honestly instead of failing the draw.
  async function fetchCharacter(fetch, rng) {
    if (typeof fetch !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    let lastMissing = null;
    for (let attempt = 1; attempt <= api.maxDrawAttempts; attempt += 1) {
      const id = drawsCharacterId(rng);
      const url = buildsCharacterUrl(id);
      let controller = null;
      if (typeof root.AbortController === 'function') {
        controller = new root.AbortController();
        var timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
      }
      try {
        const payload = await readCharacterPayload(fetch, url, controller, timer);
        return parsesCharacter(payload, id);
      } catch (error) {
        const message = error && error.message ? String(error.message) : '';
        if (message === 'HTTP 404') {
          lastMissing = id;
          continue;
        }
        const friendly = classifyCharacterError(error);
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
    throw new Error('The Westeros codex could not find an available character after '
      + api.maxDrawAttempts + ' draws (last missing id ' + String(lastMissing) + '). Try again in a moment.');
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
