(function (root) {
  'use strict';

  // Keyless Final Space character spotlight glance card for the Daymark web
  // prototype, powered by the free public Final Space API
  // (finalspaceapi.com: no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. There is NO user text input
  // at all: the request URL is a single pinned constant, so nothing
  // user-supplied can ever reach the endpoint. The parser is fail-closed
  // on the required core of every character entry (clean numeric id, clean
  // bounded name, clean status and species inside a bounded array) while
  // dirty optional fields (gender, hair, origin, alias list, abilities
  // list, avatar) degrade to null or to an empty list instead of rejecting
  // the entry. Dirty entries are dropped with an honest count; a payload
  // with zero clean entries is refused. Nothing is ever persisted on the
  // device, and no third-party image hosts are rendered: the only image
  // prefix ever accepted lives on the same pinned API host.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://finalspaceapi.com/api/v0/character/',
    imagePrefix: 'https://finalspaceapi.com/api/character/avatar/',
    sourcePageUrl: 'https://finalspaceapi.com',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxNameChars: 80,
    maxSmallChars: 80,
    maxListChars: 80,
    maxListEntries: 10,
    maxCharacters: 100,
    rng: null,
    parsesCharacter: parsesCharacter,
    parsesAvatar: parsesAvatar,
    parsesCharacters: parsesCharacters,
    picksCharacter: picksCharacter,
    classifiesError: classifyError,
    fetchesCharacter: fetchCharacter
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkFinalSpace = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    if (value.charAt(0) === ' ' || value.charAt(value.length - 1) === ' ') return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  function isIntInRange(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= min && value <= max;
  }

  // Clean numeric character id: bounded digits, parsed without parseInt.
  function parsesId(value) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > 10) return null;
    let parsed = 0;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return null;
      parsed = parsed * 10 + (code - 48);
      if (parsed > 1000000) return null;
    }
    if (parsed < 1) return null;
    return parsed;
  }

  // Avatar pinned onto the same host as the API, bounded, no doubled
  // slash, png/jpg/jpeg/gif only. Dirty or foreign URLs degrade to null.
  function parsesAvatar(value) {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') return null;
    if (value.lastIndexOf(api.imagePrefix, 0) !== 0) return null;
    const suffix = value.slice(api.imagePrefix.length);
    if (suffix.length < 5 || suffix.length > 120) return null;
    if (value.indexOf('//', api.imagePrefix.length - 1) !== -1) return null;
    const dot = suffix.lastIndexOf('.');
    if (dot < 1) return null;
    const ext = suffix.slice(dot + 1).toLowerCase();
    if (ext !== 'jpg' && ext !== 'jpeg' && ext !== 'png' && ext !== 'gif') return null;
    for (let i = 0; i < suffix.length; i += 1) {
      const code = suffix.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const upper = code >= 65 && code <= 90;
      const lower = code >= 97 && code <= 122;
      if (!digit && !upper && !lower && code !== 47 && code !== 45 && code !== 95 && code !== 46) return null;
    }
    return value;
  }

  // A clean list of short strings (alias / abilities). Dirty entries are
  // skipped; the list degrades to null when nothing clean survives.
  function parsesList(value) {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value)) return null;
    const entries = [];
    for (let i = 0; i < value.length && entries.length < api.maxListEntries; i += 1) {
      const entry = cleanBounded(value[i], api.maxListChars);
      if (entry !== null) entries.push(entry);
    }
    return entries.length > 0 ? entries : null;
  }

  function parsesCharacter(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const id = parsesId(raw.id);
    if (id === null) return null;
    const name = cleanBounded(raw.name, api.maxNameChars);
    if (name === null) return null;
    const status = cleanBounded(raw.status, api.maxSmallChars);
    if (status === null) return null;
    const species = cleanBounded(raw.species, api.maxSmallChars);
    if (species === null) return null;
    return {
      id: id,
      name: name,
      status: status,
      species: species,
      gender: cleanBounded(raw.gender, api.maxSmallChars),
      hair: cleanBounded(raw.hair, api.maxSmallChars),
      origin: cleanBounded(raw.origin, api.maxSmallChars),
      alias: parsesList(raw.alias),
      abilities: parsesList(raw.abilities),
      avatarUrl: parsesAvatar(raw.img_url)
    };
  }

  function parsesCharacters(payload) {
    if (!Array.isArray(payload)) {
      throw new Error('The Final Space response was malformed.');
    }
    if (payload.length < 1 || payload.length > api.maxCharacters) {
      throw new Error('The Final Space response was malformed.');
    }
    const survivors = [];
    let dropped = 0;
    for (let i = 0; i < payload.length; i += 1) {
      const character = parsesCharacter(payload[i]);
      if (character === null) dropped += 1;
      else survivors.push(character);
    }
    if (survivors.length < 1) {
      throw new Error('The Final Space response had no readable characters.');
    }
    return { characters: survivors, dropped: dropped };
  }

  // Deterministic local pick via an injectable rng (never Math.random
  // inside tests); falls back to Math.random only when no rng is set.
  function picksCharacter(characters, rng) {
    if (!Array.isArray(characters) || characters.length < 1) {
      throw new Error('The Final Space response was malformed.');
    }
    const draw = typeof rng === 'function'
      ? rng()
      : (typeof root.Math === 'object' && root.Math && typeof root.Math.random === 'function'
        ? root.Math.random()
        : 0);
    const value = isFinite(draw) ? draw : 0;
    const bounded = value >= 0 && value < 1 ? value : 0;
    const index = Math.floor(bounded * characters.length);
    return characters[index >= 0 && index < characters.length ? index : 0];
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Final Space API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Final Space API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Final Space API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Final Space data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('no readable characters') !== -1) {
      return 'The Final Space data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Final Space card is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The Final Space data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The Final Space data was too large to read safely. Try again later.',
      malformedMessage: 'The Final Space response was malformed.',
      timeoutMessage: 'The Final Space request timed out.',
      streamRequiredMessage: 'The Final Space data could not be read.'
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
      throw new Error('The Final Space request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The Final Space response was malformed.');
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

  async function fetchCharacter(fetchImpl) {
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
        throw new Error('The Final Space response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      const parsed = parsesCharacters(result.payload);
      const picked = picksCharacter(parsed.characters, typeof api.rng === 'function' ? api.rng : null);
      picked.dropped = parsed.dropped;
      picked.total = parsed.characters.length;
      return picked;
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
