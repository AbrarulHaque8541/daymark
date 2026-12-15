(function (root) {
  'use strict';

  // Keyless Star Wars codex glance card for the Daymark web prototype,
  // powered by the public SWAPI (swapi.dev, no API key, no account, no
  // maintainer backend). Stateless like every other glance card: no DOM,
  // no storage, so it is directly unit-testable and safe to reuse. One
  // lookup returns a single character record; the random character id is
  // drawn locally on this device, so nothing about the pick is decided by
  // the network.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://swapi.dev/api/people/',
    homeworldPrefix: 'https://swapi.dev/api/planets/',
    filmUrlPrefix: 'https://swapi.dev/api/films/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    minPeopleId: 1,
    maxPeopleId: 82,
    maxNameChars: 100,
    maxDetailChars: 40,
    maxColorChars: 60,
    maxHomeworldChars: 120,
    maxFilms: 20,
    buildsPeopleUrl: buildPeopleUrl,
    parsesPerson: parsePerson,
    picksRandomId: pickRandomId,
    classifiesError: classifySwapiError,
    fetchesPerson: fetchPerson
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkSwapi = api;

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

  // Height/mass on SWAPI are free-ish strings: '172', 'unknown', or a
  // grouped number like '1,358'. Accept digits with optional single
  // separators, or the honest 'unknown'; anything else is malformed.
  function isMeasure(value) {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (trimmed === 'unknown') return true;
    if (trimmed.length < 1 || trimmed.length > 12) return false;
    let previousWasSeparator = true; // a leading separator is invalid
    for (let i = 0; i < trimmed.length; i += 1) {
      const code = trimmed.charCodeAt(i);
      const isDigit = code >= 48 && code <= 57;
      const isSeparator = code === 44 || code === 46; // ',' or '.'
      if (isDigit) { previousWasSeparator = false; continue; }
      if (isSeparator && !previousWasSeparator) { previousWasSeparator = true; continue; }
      return false;
    }
    return !previousWasSeparator;
  }

  // Birth years on SWAPI are '19BBY', '112BBY', 'unknown'. Accept only
  // digits plus the BBY/ABY unit, or the honest 'unknown'.
  function isBirthYear(value) {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (trimmed === 'unknown') return true;
    if (trimmed.length < 4 || trimmed.length > 6) return false;
    const unit = trimmed.slice(-3);
    if (unit !== 'BBY' && unit !== 'ABY') return false;
    return isDigits(trimmed.slice(0, trimmed.length - 3), 1, 3);
  }

  // The character id must be a whole number in the pinned 1..82 range,
  // verified against the live SWAPI people collection count (82).
  function normalizePeopleId(value) {
    if (typeof value === 'number' && isFinite(value) && Math.floor(value) === value) {
      if (value < api.minPeopleId || value > api.maxPeopleId) return null;
      return value;
    }
    if (typeof value === 'string' && isDigits(value, 1, 3)) {
      const parsed = parseInt(value, 10);
      if (parsed >= api.minPeopleId && parsed <= api.maxPeopleId) return parsed;
    }
    return null;
  }

  function buildPeopleUrl(value) {
    const id = normalizePeopleId(value);
    if (id === null) {
      throw new Error('The character number must be between 1 and 82.');
    }
    return api.endpoint + String(id) + '/';
  }

  // The SWAPI answers with a single JSON object per character:
  // { name, height, mass, hair_color, skin_color, eye_color, birth_year,
  //   gender, homeworld, films, url }. The parser is fail-closed: a
  //   non-object payload, a url that does not match the requested id, a
  //   dirty name or trait, a birth year outside the pinned shapes, a
  //   non-SWAPI homeworld prefix, or a films entry that is not a pinned
  //   SWAPI film link rejects the whole payload as malformed. Optional
  //   fields are null-tolerant: a dirty homeworld is dropped, never
  //   invented.
  function parsePerson(payload, requestedId) {
    const id = normalizePeopleId(requestedId);
    if (id === null) {
      throw new Error('The character number must be between 1 and 82.');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The character record response was malformed.');
    }
    if (!isCleanBounded(payload.name, api.maxNameChars * 2)) {
      throw new Error('The character record response was malformed.');
    }
    const expectedUrl = api.endpoint + String(id) + '/';
    if (payload.url !== expectedUrl) {
      throw new Error('The character record response was malformed.');
    }
    if (!isMeasure(payload.height) || !isMeasure(payload.mass)) {
      throw new Error('The character record response was malformed.');
    }
    if (!isBirthYear(payload.birth_year)) {
      throw new Error('The character record response was malformed.');
    }
    if (!isCleanBounded(payload.gender, api.maxDetailChars * 2)) {
      throw new Error('The character record response was malformed.');
    }
    if (!isCleanBounded(payload.hair_color, api.maxColorChars * 2)
      || !isCleanBounded(payload.skin_color, api.maxColorChars * 2)
      || !isCleanBounded(payload.eye_color, api.maxColorChars * 2)) {
      throw new Error('The character record response was malformed.');
    }
    if (!Array.isArray(payload.films) || payload.films.length > api.maxFilms) {
      throw new Error('The character record response was malformed.');
    }
    for (let i = 0; i < payload.films.length; i += 1) {
      const film = payload.films[i];
      if (typeof film !== 'string' || film.indexOf(api.filmUrlPrefix) !== 0) {
        throw new Error('The character record response was malformed.');
      }
      const tail = film.slice(api.filmUrlPrefix.length);
      const slash = tail.indexOf('/');
      if (slash === -1 || slash !== tail.length - 1 || !isDigits(tail.slice(0, slash), 1, 3)) {
        throw new Error('The character record response was malformed.');
      }
    }
    let homeworld = null;
    if (payload.homeworld !== undefined && payload.homeworld !== null) {
      if (typeof payload.homeworld === 'string'
        && payload.homeworld.indexOf(api.homeworldPrefix) === 0
        && !hasBadControlChars(payload.homeworld)
        && payload.homeworld.length <= api.maxHomeworldChars) {
        const homeTail = payload.homeworld.slice(api.homeworldPrefix.length);
        const homeSlash = homeTail.indexOf('/');
        if (homeSlash !== -1 && homeSlash === homeTail.length - 1
          && isDigits(homeTail.slice(0, homeSlash), 1, 3)) {
          homeworld = payload.homeworld;
        }
      }
    }

    const shapedName = truncateText(payload.name.trim(), api.maxNameChars);
    return {
      id: id,
      name: shapedName.text,
      nameTruncated: shapedName.truncated,
      height: payload.height.trim(),
      mass: payload.mass.trim(),
      birthYear: payload.birth_year.trim(),
      gender: payload.gender.trim(),
      hairColor: payload.hair_color.trim(),
      skinColor: payload.skin_color.trim(),
      eyeColor: payload.eye_color.trim(),
      filmsCount: payload.films.length,
      homeworld: homeworld,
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
    const span = api.maxPeopleId - api.minPeopleId + 1;
    let index = api.minPeopleId + Math.floor(roll * span);
    if (index > api.maxPeopleId) index = api.maxPeopleId;
    return index;
  }

  function classifySwapiError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Star Wars API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That character record was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Star Wars API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Star Wars API had a server problem. Try again in a moment.';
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
      return 'The Star Wars codex glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchPerson(fetch, requestedId) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildPeopleUrl(requestedId);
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
      return parsePerson(payload, requestedId);
    } catch (error) {
      const friendly = classifySwapiError(error);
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
