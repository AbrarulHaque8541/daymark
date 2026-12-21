(function (root) {
  'use strict';

  // Keyless NASA EPIC Earth-spotlight glance card for the Daymark web
  // prototype, powered by the free public NASA EPIC API at
  // epic.gsfc.nasa.gov (no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. There is NO user text input
  // at all: the metadata request URL is a pinned constant and the image
  // URL is rebuilt locally from the validated identifier, so nothing
  // user-supplied can ever reach the endpoint. The parser is fail-closed
  // on the observation core (identifier, image name, observation date)
  // while dirty optional fields (caption, version, camera coordinates)
  // degrade to null instead of rejecting the whole draw. Nothing is ever
  // persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://epic.gsfc.nasa.gov/api/natural',
    archivePrefix: 'https://epic.gsfc.nasa.gov/archive/natural/',
    imagePrefix: 'https://epic.gsfc.nasa.gov/archive/natural/',
    sourcePageUrl: 'https://epic.gsfc.nasa.gov/',
    imageExtension: 'jpg',
    identifierDigits: 14,
    maxEntries: 24,
    maxCaptionChars: 500,
    maxImageLinkChars: 300,
    maxVersionChars: 10,
    minYear: 2015,
    maxYear: 2100,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    buildsArchiveUrl: buildsArchiveUrl,
    parsesEpic: parsesEpic,
    classifiesError: classifyEpicError,
    fetchesEpic: fetchEpic
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkEpic = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    return value;
  }

  function isDigitsOnly(value, exactLength) {
    if (typeof value !== 'string' || value.length !== exactLength) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    return true;
  }

  function daysInMonth(year, month) {
    if (month === 2) {
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      return leap ? 29 : 28;
    }
    if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
    return 31;
  }

  // An EPIC identifier is exactly 14 digits: YYYYMMDDHHMMSS. The calendar
  // parts are validated honestly (real months, real days, leap years) so
  // the derived archive path can only ever point at a real observation.
  function parsesIdentifier(identifier) {
    if (!isDigitsOnly(identifier, api.identifierDigits)) return null;
    const year = Number(identifier.slice(0, 4));
    const month = Number(identifier.slice(4, 6));
    const day = Number(identifier.slice(6, 8));
    const hour = Number(identifier.slice(8, 10));
    const minute = Number(identifier.slice(10, 12));
    const second = Number(identifier.slice(12, 14));
    if (year < api.minYear || year > api.maxYear) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > daysInMonth(year, month)) return null;
    if (hour > 23 || minute > 59 || second > 59) return null;
    return { year: year, month: month, day: day };
  }

  // The image URL is rebuilt locally from the validated identifier using
  // the pinned NASA EPIC archive schema: archive/natural/YEAR/MONTH/DAY.
  // It is never taken from the response payload.
  function buildsArchiveUrl(identifier) {
    const parts = parsesIdentifier(identifier);
    if (!parts) {
      throw new Error('The EPIC observation identifier is outside the pinned format.');
    }
    const mm = identifier.slice(4, 6);
    const dd = identifier.slice(6, 8);
    return api.archivePrefix + parts.year + '/' + mm + '/' + dd + '/'
      + api.imageExtension + '/' + 'epic_1b_' + identifier + '.' + api.imageExtension;
  }

  // The observation date string is only kept when it is strictly shaped
  // and calendar-honest AND its day matches the identifier's day.
  function cleanObservationDate(value, identifier) {
    const raw = cleanBounded(value, 30);
    if (raw === null) return null;
    const shaped = /^([0-9]{4})-([0-9]{2})-([0-9]{2}) ([0-9]{2}):([0-9]{2}):([0-9]{2})$/.exec(raw);
    if (!shaped) return null;
    const year = Number(shaped[1]);
    const month = Number(shaped[2]);
    const day = Number(shaped[3]);
    const hour = Number(shaped[4]);
    const minute = Number(shaped[5]);
    const second = Number(shaped[6]);
    if (year < 1970 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > daysInMonth(year, month)) return null;
    if (hour > 23 || minute > 59 || second > 59) return null;
    const identifierDay = parsesIdentifier(identifier);
    if (!identifierDay || identifierDay.year !== year || identifierDay.month !== month
      || identifierDay.day !== day) return null;
    return raw;
  }

  function cleanCoordinate(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    if (value < min || value > max) return null;
    return value;
  }

  // Parse the metadata envelope: a JSON array of 1..24 observations. The
  // first fully clean observation wins; a single dirty entry is skipped
  // rather than rejected. REQUIRED core per entry: the 14-digit
  // identifier, the image name spelled exactly as epic_1b_ plus the
  // identifier, and the strict observation date. OPTIONAL caption,
  // version and camera coordinates degrade to null.
  function parsesEpic(payload) {
    if (!Array.isArray(payload) || payload.length < 1 || payload.length > api.maxEntries) {
      throw new Error('The EPIC response was malformed.');
    }
    for (let i = 0; i < payload.length; i += 1) {
      const entry = payload[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const identifier = cleanBounded(entry.identifier, api.identifierDigits);
      if (identifier === null || !isDigitsOnly(identifier, api.identifierDigits)) continue;
      const expectedImage = 'epic_1b_' + identifier;
      const image = cleanBounded(entry.image, 40);
      if (image !== expectedImage) continue;
      const takenAt = cleanObservationDate(entry.date, identifier);
      if (takenAt === null) continue;
      const parsed = parsesIdentifier(identifier);
      if (!parsed) continue;
      const imageUrl = buildsArchiveUrl(identifier);
      if (typeof imageUrl !== 'string' || imageUrl.indexOf(api.imagePrefix) !== 0
        || imageUrl.length > api.maxImageLinkChars) continue;
      let caption = null;
      if (entry.caption !== undefined && entry.caption !== null) {
        caption = cleanBounded(entry.caption, api.maxCaptionChars);
      }
      let version = null;
      if (entry.version !== undefined && entry.version !== null) {
        version = cleanBounded(entry.version, api.maxVersionChars);
      }
      let centroidLat = null;
      let centroidLon = null;
      if (entry.centroid_coordinates && typeof entry.centroid_coordinates === 'object'
        && !Array.isArray(entry.centroid_coordinates)) {
        centroidLat = cleanCoordinate(entry.centroid_coordinates.lat, -90, 90);
        centroidLon = cleanCoordinate(entry.centroid_coordinates.lon, -180, 180);
      }
      return {
        identifier: identifier,
        image: image,
        imageUrl: imageUrl,
        takenAt: takenAt,
        dateDisplay: takenAt.slice(0, 16),
        caption: caption,
        version: version,
        centroidLat: centroidLat,
        centroidLon: centroidLon,
        sourceUrl: api.sourcePageUrl
      };
    }
    throw new Error('The EPIC response was malformed.');
  }

  function classifyEpicError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public NASA EPIC service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The NASA EPIC service rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The NASA EPIC service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The NASA EPIC data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The NASA EPIC data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Earth spotlight is unavailable in this environment.';
    }
    return null;
  }

  async function fetchEpic(fetch) {
    if (typeof fetch !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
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
        throw new Error('The NASA EPIC request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The NASA EPIC data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The NASA EPIC data was too large to read safely. Try again later.',
        malformedMessage: 'The NASA EPIC response was malformed.',
        timeoutMessage: 'The NASA EPIC request timed out.',
        streamRequiredMessage: 'The NASA EPIC data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The NASA EPIC response was malformed.');
      }
      return parsesEpic(payload);
    } catch (error) {
      const friendly = classifyEpicError(error);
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
          if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
        } catch (error) {
          // the caller already has its answer; the stream cleanup is best-effort
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
