(function (root) {
  'use strict';

  // Keyless Rick and Morty multiverse character glance card for the Daymark
  // web prototype, powered by the public Rick and Morty API
  // (rickandmortyapi.com, no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. One lookup returns a single
  // character record; the random character id is drawn locally on this
  // device, so nothing about the pick is decided by the network.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://rickandmortyapi.com/api/character/',
    locationPrefix: 'https://rickandmortyapi.com/api/location/',
    episodePrefix: 'https://rickandmortyapi.com/api/episode/',
    imagePrefix: 'https://rickandmortyapi.com/api/character/avatar/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    minCharacterId: 1,
    maxCharacterId: 826,
    maxNameChars: 100,
    maxDetailChars: 60,
    maxTypeChars: 60,
    maxPlaceChars: 120,
    maxEpisodes: 80,
    buildsCharacterUrl: buildCharacterUrl,
    parsesCharacter: parseCharacter,
    picksRandomId: pickRandomId,
    classifiesError: classifyRnmError,
    fetchesCharacter: fetchCharacter
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkRnm = api;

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

  function isDigits(value, minLen, maxLen) {
    if (typeof value !== 'string' || value.length < minLen || value.length > maxLen) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    return true;
  }

  // Text fields must be clean strings, but an over-cap field is TRUNCATED
  // with an honest flag (never a malformed rejection): the raw bound is
  // deliberately wider than the display cap.
  function isCleanBounded(value, rawMax) {
    if (typeof value !== 'string') return false;
    if (hasBadControlChars(value)) return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > rawMax) return false;
    return true;
  }

  // A place (origin/location) is accepted only when its name is clean and
  // its url is pinned to the Rick and Morty API location host with a
  // numeric, slash-free tail. Anything else rejects the record: invented
  // places are worse than absent ones.
  function isPinnedLocation(place) {
    if (!place || typeof place !== 'object' || Array.isArray(place)) return false;
    if (!isCleanBounded(place.name, api.maxPlaceChars * 2)) return false;
    if (typeof place.url !== 'string' || place.url.length > api.maxPlaceChars * 2) return false;
    if (place.url.indexOf(api.locationPrefix) !== 0) return false;
    const tail = place.url.slice(api.locationPrefix.length);
    if (tail.indexOf('/') !== -1) return false;
    return isDigits(tail, 1, 4);
  }

  function isPinnedEpisodeUrl(value) {
    if (typeof value !== 'string' || value.length > api.maxPlaceChars * 2) return false;
    if (value.indexOf(api.episodePrefix) !== 0) return false;
    const tail = value.slice(api.episodePrefix.length);
    if (tail.indexOf('/') !== -1) return false;
    return isDigits(tail, 1, 4);
  }

  function isPinnedAvatarUrl(value) {
    if (typeof value !== 'string' || value.length > api.maxPlaceChars * 2) return false;
    if (value.indexOf(api.imagePrefix) !== 0) return false;
    const tail = value.slice(api.imagePrefix.length);
    // Pinned avatar shape: avatar/{id}.jpeg on the same host, no traversal.
    if (tail.length < 6 || tail.slice(-5) !== '.jpeg') return false;
    const digits = tail.slice(0, tail.length - 5);
    if (digits.indexOf('/') !== -1) return false;
    return isDigits(digits, 1, 4);
  }

  // The character id must be a whole number in the pinned 1..826 range,
  // verified against the live Rick and Morty API collection count (826).
  function normalizeCharacterId(value) {
    if (typeof value === 'number' && isFinite(value) && Math.floor(value) === value) {
      if (value < api.minCharacterId || value > api.maxCharacterId) return null;
      return value;
    }
    if (typeof value === 'string' && isDigits(value, 1, 3)) {
      const parsed = parseInt(value, 10);
      if (parsed >= api.minCharacterId && parsed <= api.maxCharacterId) return parsed;
    }
    return null;
  }

  function buildCharacterUrl(value) {
    const id = normalizeCharacterId(value);
    if (id === null) {
      throw new Error('The character number must be between 1 and 826.');
    }
    return api.endpoint + String(id);
  }

  // The Rick and Morty API answers with a single JSON object per character:
  // { id, name, status, species, type, gender, origin, location, image,
  //   episode, url }. The parser is fail-closed: a non-object payload, a url
  //   that does not match the requested id, a dirty name/status/species/
  //   gender, a dirty required avatar, a non-pinned episode link, or a
  //   place whose url leaves the pinned location host rejects the whole
  //   payload as malformed. Optional fields are null-tolerant: a dirty type
  //   or place is dropped, never invented.
  function parseCharacter(payload, requestedId) {
    const id = normalizeCharacterId(requestedId);
    if (id === null) {
      throw new Error('The character number must be between 1 and 826.');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The character record response was malformed.');
    }
    if (!isCleanBounded(payload.name, api.maxNameChars * 2)) {
      throw new Error('The character record response was malformed.');
    }
    const expectedUrl = api.endpoint + String(id);
    if (payload.url !== expectedUrl) {
      throw new Error('The character record response was malformed.');
    }
    if (!isCleanBounded(payload.status, api.maxDetailChars * 2)
      || !isCleanBounded(payload.species, api.maxDetailChars * 2)
      || !isCleanBounded(payload.gender, api.maxDetailChars * 2)) {
      throw new Error('The character record response was malformed.');
    }
    if (!isPinnedAvatarUrl(payload.image)) {
      throw new Error('The character record response was malformed.');
    }
    if (!Array.isArray(payload.episode) || payload.episode.length > api.maxEpisodes) {
      throw new Error('The character record response was malformed.');
    }
    for (let i = 0; i < payload.episode.length; i += 1) {
      if (!isPinnedEpisodeUrl(payload.episode[i])) {
        throw new Error('The character record response was malformed.');
      }
    }

    const shapedName = truncateText(payload.name.trim(), api.maxNameChars);
    const shapedStatus = truncateText(payload.status.trim(), api.maxDetailChars);
    const shapedSpecies = truncateText(payload.species.trim(), api.maxDetailChars);
    const shapedGender = truncateText(payload.gender.trim(), api.maxDetailChars);

    // The type field is optional on this API: an empty string is the honest
    // "no type", and a dirty type is dropped rather than rejected.
    let type = '';
    let typeTruncated = false;
    if (payload.type !== undefined && payload.type !== null && payload.type !== '') {
      if (typeof payload.type !== 'string' || hasBadControlChars(payload.type) || payload.type.trim().length > api.maxTypeChars * 2) {
        throw new Error('The character record response was malformed.');
      }
      const shapedType = truncateText(payload.type.trim(), api.maxTypeChars);
      type = shapedType.text;
      typeTruncated = shapedType.truncated;
    }

    let origin = null;
    if (payload.origin !== undefined && payload.origin !== null) {
      if (isPinnedLocation(payload.origin)) {
        const shapedOrigin = truncateText(payload.origin.name.trim(), api.maxPlaceChars);
        origin = { name: shapedOrigin.text, nameTruncated: shapedOrigin.truncated, url: payload.origin.url };
      }
    }
    let location = null;
    if (payload.location !== undefined && payload.location !== null) {
      if (isPinnedLocation(payload.location)) {
        const shapedLocation = truncateText(payload.location.name.trim(), api.maxPlaceChars);
        location = { name: shapedLocation.text, nameTruncated: shapedLocation.truncated, url: payload.location.url };
      }
    }

    return {
      id: id,
      name: shapedName.text,
      nameTruncated: shapedName.truncated,
      status: shapedStatus.text,
      statusTruncated: shapedStatus.truncated,
      species: shapedSpecies.text,
      speciesTruncated: shapedSpecies.truncated,
      gender: shapedGender.text,
      genderTruncated: shapedGender.truncated,
      type: type,
      typeTruncated: typeTruncated,
      origin: origin,
      location: location,
      image: payload.image,
      episodesCount: payload.episode.length,
      url: expectedUrl
    };
  }

  // Draws the spotlight character id locally. An injectable rng makes the
  // pick deterministic for tests; a non-function rng falls back to
  // Math.random (a legitimate fallback, not an error), but a function that
  // returns an out-of-range or non-finite value is refused.
  function pickRandomId(rng) {
    let roll;
    if (typeof rng === 'function') {
      roll = rng();
      if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) {
        throw new Error('The random draw was invalid.');
      }
    } else {
      roll = Math.random();
    }
    const span = api.maxCharacterId - api.minCharacterId + 1;
    let index = api.minCharacterId + Math.floor(roll * span);
    if (index > api.maxCharacterId) index = api.maxCharacterId;
    return index;
  }

  function classifyRnmError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Rick and Morty API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That character record was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Rick and Morty API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Rick and Morty API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The character record could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The character record was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The multiverse character glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchCharacter(fetch, requestedId) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildCharacterUrl(requestedId);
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
      response = await fetch(url, init);
      if (!response || typeof response !== 'object') {
        throw new Error('The character record request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The character record could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The character record was too large to read safely. Try again later.',
        malformedMessage: 'The character record response was malformed.',
        timeoutMessage: 'The character record request timed out.',
        streamRequiredMessage: 'The character record could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The character record response was malformed.');
      }
      return parseCharacter(payload, requestedId);
    } catch (error) {
      const friendly = classifyRnmError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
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
})(typeof globalThis !== 'undefined' ? globalThis : this);
