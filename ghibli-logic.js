(function (root) {
  'use strict';

  // Keyless Studio Ghibli film spotlight glance card for the Daymark web
  // prototype, powered by the public Ghibli API (ghibliapi.vercel.app, no
  // API key, no account, no maintainer backend). Stateless like every other
  // glance card: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. One lookup returns the full film catalog and the card
  // picks a random spotlight film locally, so nothing about the draw is
  // decided by the network.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://ghibliapi.vercel.app/films',
    filmUrlBase: 'https://ghibliapi.vercel.app/films/',
    imagePrefix: 'https://image.tmdb.org/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxFilms: 60,
    maxTitleChars: 200,
    maxNameChars: 120,
    maxDescriptionChars: 400,
    maxLinkChars: 300,
    maxImageChars: 300,
    parsesFilms: parseFilms,
    picksRandomFilm: pickRandomFilm,
    classifiesError: classifyGhibliError,
    fetchesFilms: fetchFilms
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkGhibli = api;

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

  function isHexCode(code) {
    return (code >= 48 && code <= 57) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);
  }

  // The API answers with RFC 4122 UUID film ids such as
  // 2baf70d1-42bb-4437-b551-e5fed5a87abe. Validate the exact 8-4-4-4-12 hex
  // shape so a dirty id can never reach a link.
  function isUuid(value) {
    if (typeof value !== 'string' || value.length !== 36) return false;
    const groups = [8, 4, 4, 4, 12];
    let index = 0;
    for (let g = 0; g < groups.length; g += 1) {
      if (g > 0) {
        if (value.charCodeAt(index) !== 45) return false; // '-'
        index += 1;
      }
      for (let k = 0; k < groups[g]; k += 1) {
        if (!isHexCode(value.charCodeAt(index))) return false;
        index += 1;
      }
    }
    return index === 36;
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

  // The Ghibli API answers with a JSON ARRAY of film records:
  // [{ id, title, original_title_romanised, director, producer, release_date,
  //    running_time, rt_score, description, image, url }, ...].
  // The parser is fail-closed: a non-array payload, an empty or over-cap
  // list, or ANY dirty film record (bad UUID, dirty title/director, a
  // release year outside 1900..2100, a score outside 0..100, a non-positive
  // runtime, a non-TMDB image prefix, or a url that does not match the
  // record id) rejects the whole payload as malformed. Optional fields are
  // null-tolerant: a dirty original title or image is dropped, never
  // invented.
  function parseFilms(payload) {
    if (!Array.isArray(payload) || payload.length < 1 || payload.length > api.maxFilms) {
      throw new Error('The film catalog response was malformed.');
    }
    const films = [];
    for (let i = 0; i < payload.length; i += 1) {
      const entry = payload[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error('The film catalog response was malformed.');
      }
      if (!isUuid(entry.id)) {
        throw new Error('The film catalog response was malformed.');
      }
      if (!isCleanBounded(entry.title, api.maxTitleChars * 2) || !isCleanBounded(entry.director, api.maxNameChars * 2)) {
        throw new Error('The film catalog response was malformed.');
      }
      if (!isDigits(entry.release_date, 4, 4)) {
        throw new Error('The film catalog response was malformed.');
      }
      const year = parseInt(entry.release_date, 10);
      if (!(year >= 1900 && year <= 2100)) {
        throw new Error('The film catalog response was malformed.');
      }
      if (!isDigits(entry.rt_score, 1, 3)) {
        throw new Error('The film catalog response was malformed.');
      }
      const score = parseInt(entry.rt_score, 10);
      if (score < 0 || score > 100) {
        throw new Error('The film catalog response was malformed.');
      }
      if (!isDigits(entry.running_time, 1, 3)) {
        throw new Error('The film catalog response was malformed.');
      }
      const minutes = parseInt(entry.running_time, 10);
      if (minutes < 1 || minutes > 500) {
        throw new Error('The film catalog response was malformed.');
      }
      if (entry.description !== undefined && entry.description !== null) {
        if (!isCleanBounded(entry.description, 1000)) {
          throw new Error('The film catalog response was malformed.');
        }
      }
      if (entry.image !== undefined && entry.image !== null) {
        if (typeof entry.image !== 'string' || entry.image.indexOf(api.imagePrefix) !== 0
          || hasBadControlChars(entry.image) || entry.image.length > api.maxImageChars) {
          throw new Error('The film catalog response was malformed.');
        }
      }
      const expectedUrl = api.filmUrlBase + entry.id;
      if (entry.url !== expectedUrl) {
        throw new Error('The film catalog response was malformed.');
      }

      const romanised = (typeof entry.original_title_romanised === 'string'
        && isCleanBounded(entry.original_title_romanised, api.maxNameChars * 2))
        ? entry.original_title_romanised.trim()
        : null;
      const shapedTitle = truncateText(entry.title.trim(), api.maxTitleChars);
      const shapedDirector = truncateText(entry.director.trim(), api.maxNameChars);
      const rawDescription = (entry.description === undefined || entry.description === null)
        ? '' : entry.description;
      const shapedDescription = truncateText(rawDescription.trim(), api.maxDescriptionChars);

      films.push({
        id: entry.id,
        title: shapedTitle.text,
        titleTruncated: shapedTitle.truncated,
        romanisedTitle: romanised,
        director: shapedDirector.text,
        directorTruncated: shapedDirector.truncated,
        releaseYear: year,
        rtScore: score,
        runningMinutes: minutes,
        description: shapedDescription.text,
        descriptionTruncated: shapedDescription.truncated,
        image: entry.image || null,
        url: expectedUrl
      });
    }
    return films;
  }

  // Picks the spotlight film locally. An injectable rng makes the pick
  // deterministic for tests; a non-function rng falls back to Math.random
  // (this is a legitimate fallback, not an error), but a function that
  // returns an out-of-range or non-finite value is refused.
  function pickRandomFilm(films, rng) {
    if (!Array.isArray(films) || films.length < 1) {
      throw new Error('The film catalog response was malformed.');
    }
    let roll;
    if (typeof rng === 'function') {
      roll = rng();
      if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) {
        throw new Error('The random draw was invalid.');
      }
    } else {
      roll = Math.random();
    }
    const index = Math.floor(roll * films.length);
    const bounded = (index >= 0 && index < films.length) ? index : films.length - 1;
    return films[bounded];
  }

  function classifyGhibliError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Ghibli API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The film catalog endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Ghibli API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Ghibli API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The film catalog response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The film catalog response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Ghibli film glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchFilms(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = api.endpoint;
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
        throw new Error('The film catalog request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The film catalog response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The film catalog response was too large to read safely. Try again later.',
        malformedMessage: 'The film catalog response was malformed.',
        timeoutMessage: 'The film catalog request timed out.',
        streamRequiredMessage: 'The film catalog response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The film catalog response was malformed.');
      }
      return parseFilms(payload);
    } catch (error) {
      const friendly = classifyGhibliError(error);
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
