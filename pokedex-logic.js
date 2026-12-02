(function (root) {
  'use strict';

  // Keyless Pokedex species glance card for the Daymark web prototype, powered
  // by the public PokeAPI open API (https://pokeapi.co, no API key, no
  // account, no maintainer backend). Stateless like meal-logic.js: no DOM,
  // no storage, so it is directly unit-testable and safe to reuse. One tap
  // returns one random National-Dex species spotlight: display name, genus,
  // rarity badge and an official flavor text, fetched over HTTPS. The species
  // endpoint is used (not the pokemon endpoint) because it stays well under
  // the bounded-read limit for every species.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://pokeapi.co/api/v2/pokemon-species/',
    maxDexId: 1025,
    maxPayloadBytes: 256 * 1024,
    maxNameChars: 60,
    maxGenusChars: 120,
    maxFlavorChars: 400,
    buildsPokedexUrl: buildPokedexUrl,
    normalizesDexId: normalizeDexId,
    picksRandomDexId: pickRandomDexId,
    buildsRequestInit: buildRequestInit,
    parsesPokedex: parsePokedex,
    classifiesError: classifyPokedexError,
    fetchesPokedex: fetchPokedex
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkPokedex = api;

  function normalizeDexId(value) {
    if (typeof value === 'number' && isFinite(value) && Math.floor(value) === value) {
      if (value < 1 || value > api.maxDexId) return null;
      return value;
    }
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    for (let i = 0; i < trimmed.length; i += 1) {
      const code = trimmed.charCodeAt(i);
      if (code < 48 || code > 57) return null;
    }
    if (trimmed.length > 1 && trimmed.charAt(0) === '0') return null;
    const parsed = parseInt(trimmed, 10);
    if (!isFinite(parsed) || parsed < 1 || parsed > api.maxDexId) return null;
    return parsed;
  }

  function pickRandomDexId(rng) {
    const random = typeof rng === 'function' ? rng : Math.random;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const roll = random();
      if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) continue;
      const id = 1 + Math.floor(roll * api.maxDexId);
      if (id >= 1 && id <= api.maxDexId) return id;
    }
    return 25;
  }

  function buildPokedexUrl(dexId) {
    const id = normalizeDexId(dexId);
    if (id === null) throw new Error('The Pokedex number is out of range.');
    return api.endpointBase + String(id) + '/';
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

  // PokeAPI /pokemon-species/{id} answers with one species record. The
  // parser is fail-closed: a non-object payload, a missing or empty species
  // name, or a payload without any English flavor_text_entries is rejected.
  // The official flavor text embeds raw line breaks and form feeds, so those
  // are normalized to plain spaces instead of rejecting the whole record.
  // The English display name, genus and capture rate are optional and are
  // dropped silently when they arrive dirty, never shown half-parsed.
  function parsePokedex(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The Pokedex response was malformed.');
    }
    const rawName = payload.name;
    if (typeof rawName !== 'string' || !rawName.trim() || hasBadControlChars(rawName)) {
      throw new Error('The Pokedex response was malformed.');
    }
    const name = truncateText(rawName.trim(), api.maxNameChars);
    if (!name.text) {
      throw new Error('The Pokedex response was malformed.');
    }

    const rawId = payload.id;
    let dexId = null;
    if (rawId !== undefined && rawId !== null) {
      dexId = normalizeDexId(rawId);
      if (dexId === null) {
        throw new Error('The Pokedex response was malformed.');
      }
    }

    let displayName = { text: '', truncated: false };
    if (Array.isArray(payload.names)) {
      for (let i = 0; i < payload.names.length; i += 1) {
        const entry = payload.names[i];
        if (entry && typeof entry === 'object' && !Array.isArray(entry)
          && entry.language && typeof entry.language === 'object'
          && entry.language.name === 'en'
          && typeof entry.name === 'string' && entry.name.trim()
          && !hasBadControlChars(entry.name)) {
          displayName = truncateText(entry.name.trim(), api.maxNameChars);
          break;
        }
      }
    }

    let genus = { text: '', truncated: false };
    if (Array.isArray(payload.genera)) {
      for (let i = 0; i < payload.genera.length; i += 1) {
        const entry = payload.genera[i];
        if (entry && typeof entry === 'object' && !Array.isArray(entry)
          && entry.language && typeof entry.language === 'object'
          && entry.language.name === 'en'
          && typeof entry.genus === 'string' && entry.genus.trim()
          && !hasBadControlChars(entry.genus)) {
          genus = truncateText(entry.genus.trim(), api.maxGenusChars);
          break;
        }
      }
    }

    let flag = '';
    const legendary = payload.is_legendary;
    const mythical = payload.is_mythical;
    if (legendary !== undefined && legendary !== null && typeof legendary !== 'boolean') {
      throw new Error('The Pokedex response was malformed.');
    }
    if (mythical !== undefined && mythical !== null && typeof mythical !== 'boolean') {
      throw new Error('The Pokedex response was malformed.');
    }
    if (legendary === true) flag = 'Legendary';
    else if (mythical === true) flag = 'Mythical';

    let captureRate = null;
    const rawCapture = payload.capture_rate;
    if (rawCapture !== undefined && rawCapture !== null) {
      if (typeof rawCapture !== 'number' || !isFinite(rawCapture)
        || Math.floor(rawCapture) !== rawCapture || rawCapture < 1 || rawCapture > 255) {
        throw new Error('The Pokedex response was malformed.');
      }
      captureRate = rawCapture;
    }

    if (!Array.isArray(payload.flavor_text_entries)) {
      throw new Error('The Pokedex API returned no species entry. Try again in a moment.');
    }
    let rawFlavor = '';
    for (let i = 0; i < payload.flavor_text_entries.length; i += 1) {
      const entry = payload.flavor_text_entries[i];
      if (entry && typeof entry === 'object' && !Array.isArray(entry)
        && entry.language && typeof entry.language === 'object'
        && entry.language.name === 'en'
        && typeof entry.flavor_text === 'string' && entry.flavor_text.trim()) {
        rawFlavor = entry.flavor_text;
      }
    }
    if (!rawFlavor.trim()) {
      throw new Error('The Pokedex API returned no species entry. Try again in a moment.');
    }
    const normalizedFlavor = rawFlavor
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[\n\f\t]+/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim();
    const flavor = truncateText(normalizedFlavor, api.maxFlavorChars);
    if (!flavor.text) {
      throw new Error('The Pokedex response was malformed.');
    }

    return {
      name: name.text,
      nameTruncated: name.truncated,
      displayName: displayName.text,
      genus: genus.text,
      flag: flag,
      flavor: flavor.text,
      flavorTruncated: flavor.truncated,
      dexId: dexId,
      captureRate: captureRate
    };
  }

  function classifyPokedexError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public Pokedex API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The Pokedex endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Pokedex API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Pokedex API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Pokedex response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Pokedex response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Pokedex glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchPokedex(fetch, rng) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildPokedexUrl(pickRandomDexId(rng));
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The Pokedex request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Pokedex response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Pokedex response was too large to read safely. Try again later.',
        malformedMessage: 'The Pokedex response was malformed.',
        timeoutMessage: 'The Pokedex request timed out.',
        streamRequiredMessage: 'The Pokedex response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The Pokedex response was malformed.');
      }
      const parsed = parsePokedex(payload);
      parsed.url = url;
      return parsed;
    } catch (error) {
      const friendly = classifyPokedexError(error);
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
