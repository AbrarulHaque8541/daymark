(function (root) {
  'use strict';

  // Keyless Hogwarts character codex spotlight glance card for the
  // Daymark web prototype, powered by the free public HP-API
  // (hp-api.onrender.com: no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no
  // storage, so it is directly unit-testable and safe to reuse. There
  // is NO user text input at all: the request URL is a single pinned
  // constant that loads the full character roster, so nothing
  // user-supplied can ever reach the endpoint. The parser is
  // fail-closed: a clean bounded name is the required core of every
  // entry, and every other field degrades honestly to null instead of
  // being trusted. The card is deliberately text-only: the API serves
  // portraits from a third-party CDN (imagekit.io), so no portrait URL
  // is ever produced or rendered. Dirty entries are dropped with an
  // honest count; a payload with zero clean entries is refused.
  // Nothing is ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://hp-api.onrender.com/api/characters',
    sourcePageUrl: 'https://hp-api.onrender.com',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxNameChars: 120,
    maxEntries: 500,
    houses: [
      'Gryffindor',
      'Slytherin',
      'Ravenclaw',
      'Hufflepuff'
    ],
    rng: null,
    parsesHouse: parsesHouse,
    parsesCharacter: parsesCharacter,
    parsesCharacters: parsesCharacters,
    picksCharacter: picksCharacter,
    classifiesError: classifyError,
    fetchesHogwarts: fetchHogwarts
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkHogwarts = api;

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

  // The house must echo one of the pinned whitelist entries exactly.
  // Anything else (including the empty string the API serves for
  // characters outside the four houses) degrades to null.
  function parsesHouse(value) {
    const house = cleanBounded(value, 20);
    if (house === null) return null;
    for (let i = 0; i < api.houses.length; i += 1) {
      if (api.houses[i] === house) return house;
    }
    return null;
  }

  function parsesYear(value) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    if (Math.floor(value) !== value) return null;
    if (value < 1000 || value > 2100) return null;
    return value;
  }

  function parsesCharacter(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const name = cleanBounded(raw.name, api.maxNameChars);
    if (name === null) return null;
    const wand = raw.wand && typeof raw.wand === 'object' && !Array.isArray(raw.wand) ? raw.wand : null;
    return {
      name: name,
      house: parsesHouse(raw.house),
      species: cleanBounded(raw.species, 40),
      ancestry: cleanBounded(raw.ancestry, 40),
      actor: cleanBounded(raw.actor, 80),
      patronus: cleanBounded(raw.patronus, 80),
      wizard: typeof raw.wizard === 'boolean' ? raw.wizard : null,
      yearOfBirth: parsesYear(raw.yearOfBirth),
      wandWood: wand === null ? null : cleanBounded(wand.wood, 60),
      wandCore: wand === null ? null : cleanBounded(wand.core, 60)
    };
  }

  function parsesCharacters(payload) {
    if (!Array.isArray(payload)) {
      throw new Error('The Hogwarts API response was malformed.');
    }
    if (payload.length < 1 || payload.length > api.maxEntries) {
      throw new Error('The Hogwarts API response was malformed.');
    }
    const survivors = [];
    let dropped = 0;
    for (let i = 0; i < payload.length; i += 1) {
      const entry = parsesCharacter(payload[i]);
      if (entry === null) dropped += 1;
      else survivors.push(entry);
    }
    if (survivors.length < 1) {
      throw new Error('The Hogwarts API response had no readable characters.');
    }
    return { characters: survivors, dropped: dropped };
  }

  // Deterministic local pick via an injectable rng (never Math.random
  // inside tests); falls back to Math.random only when no rng is set.
  function picksCharacter(characters, rng) {
    if (!Array.isArray(characters) || characters.length < 1) {
      throw new Error('The Hogwarts API response was malformed.');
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
      return 'The public Hogwarts API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Hogwarts API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Hogwarts API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Hogwarts data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('no readable characters') !== -1) {
      return 'The Hogwarts data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Hogwarts codex is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The Hogwarts data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The Hogwarts data was too large to read safely. Try again later.',
      malformedMessage: 'The Hogwarts API response was malformed.',
      timeoutMessage: 'The Hogwarts request timed out.',
      streamRequiredMessage: 'The Hogwarts data could not be read.'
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
      throw new Error('The Hogwarts request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The Hogwarts API response was malformed.');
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

  async function fetchHogwarts(fetchImpl, rng) {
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
      if (url.lastIndexOf('https://hp-api.onrender.com/', 0) !== 0) {
        throw new Error('The Hogwarts API response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      const parsed = parsesCharacters(result.payload);
      const picked = picksCharacter(parsed.characters, typeof rng === 'function' ? rng : (typeof api.rng === 'function' ? api.rng : null));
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
