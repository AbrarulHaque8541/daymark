(function (root) {
  'use strict';

  // Keyless elevation glance card for the Daymark web prototype, powered by
  // the free public Open-Meteo Elevation API at api.open-meteo.com (no API
  // key, no account, no maintainer backend). Stateless like launch-logic.js:
  // pure functions, no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. One tap reports the terrain elevation of a chosen place,
  // from a small fixed offline city table, for a quick sense of place.
  //
  // The parser is fail-closed: only an {"elevation":[<number>]} payload with
  // exactly one finite reading inside the physically plausible -450..9000
  // meter band is accepted. API error envelopes are never rendered.
  var MAX_URL_CHARS = 300;
  var API_BASE = 'https://api.open-meteo.com';

  // Fixed offline city table, Kanyakumari default. Coordinates are plain
  // decimal degrees; they are re-validated by normalizeCoords before use.
  var CITIES = {
    kanyakumari: { label: 'Kanyakumari', latitude: 8.0883, longitude: 77.5385 },
    chennai: { label: 'Chennai', latitude: 13.0827, longitude: 80.2707 },
    bengaluru: { label: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
    hyderabad: { label: 'Hyderabad', latitude: 17.3850, longitude: 78.4867 },
    mumbai: { label: 'Mumbai', latitude: 19.0760, longitude: 72.8777 },
    delhi: { label: 'Delhi', latitude: 28.6139, longitude: 77.2090 },
    kolkata: { label: 'Kolkata', latitude: 22.5726, longitude: 88.3639 },
    dubai: { label: 'Dubai', latitude: 25.2048, longitude: 55.2708 }
  };
  var DEFAULT_CITY = 'kanyakumari';

  // Physically plausible terrain band on Earth, in meters: below the open
  // ocean floor trenches used by models (-450) is junk, above Everest (8849,
  // rounded to 9000) is junk.
  var MIN_ELEVATION = -450;
  var MAX_ELEVATION = 9000;

  var api = {
    mechanism: 'bounded fetch',
    endpointBase: API_BASE,
    endpointUrl: API_BASE,
    maxPayloadBytes: 256 * 1024,
    maxUrlChars: MAX_URL_CHARS,
    minElevation: MIN_ELEVATION,
    maxElevation: MAX_ELEVATION,
    cities: CITIES,
    defaultCity: DEFAULT_CITY,
    resolveCity: resolveCity,
    normalizesCoords: normalizeCoords,
    buildsElevationUrl: buildElevationUrl,
    describesElevation: describeElevation,
    parsesElevation: parseElevation,
    classifiesError: classifyElevationError,
    fetchesElevation: fetchElevation
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkElevation = api;

  function resolveCity(key) {
    if (key === null || key === undefined) return CITIES[DEFAULT_CITY];
    if (typeof key !== 'string') return null;
    var clean = key.trim().toLowerCase();
    if (clean === '') return CITIES[DEFAULT_CITY];
    return Object.prototype.hasOwnProperty.call(CITIES, clean) ? CITIES[clean] : null;
  }

  function normalizeCoords(latitude, longitude) {
    if (typeof latitude !== 'number' || !isFinite(latitude)) return null;
    if (typeof longitude !== 'number' || !isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90) return null;
    if (longitude < -180 || longitude > 180) return null;
    return {
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000
    };
  }

  function buildElevationUrl(latitude, longitude) {
    var coords = normalizeCoords(latitude, longitude);
    if (!coords) throw new Error('Coordinates must be latitude -90..90 and longitude -180..180.');
    var url = API_BASE + '/v1/elevation?latitude=' + coords.latitude + '&longitude=' + coords.longitude;
    if (url.length > MAX_URL_CHARS) throw new Error('Coordinates must be latitude -90..90 and longitude -180..180.');
    return url;
  }

  function describeElevation(meters) {
    if (typeof meters !== 'number' || !isFinite(meters)) return null;
    var scaled = meters * 10;
    // Round half away from zero so -12.25 is -12.3, not -12.2.
    var rounded = (scaled < 0 ? -1 : 1) * Math.round(Math.abs(scaled)) / 10;
    return String(rounded) + ' m above sea level';
  }

  function parseElevation(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The elevation response was malformed.');
    }
    if (payload.error === true) {
      throw new Error('The elevation endpoint rejected the request.');
    }
    if (!Array.isArray(payload.elevation) || payload.elevation.length !== 1) {
      throw new Error('The elevation response was malformed.');
    }
    var reading = payload.elevation[0];
    if (typeof reading !== 'number' || !isFinite(reading)) {
      throw new Error('The elevation response was malformed.');
    }
    if (reading < MIN_ELEVATION || reading > MAX_ELEVATION) {
      throw new Error('The elevation response was malformed.');
    }
    return {
      elevation: reading,
      text: describeElevation(reading)
    };
  }

  function classifyElevationError(error) {
    var message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The elevation endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The elevation endpoint could not be found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The elevation endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The elevation endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The elevation response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The elevation response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The elevation glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchElevation(fetch, cityKey) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    var city = resolveCity(cityKey);
    if (!city) throw new Error('The elevation glance does not know that place. Pick a listed city.');
    var url = buildElevationUrl(city.latitude, city.longitude);
    var response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The elevation request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      var responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      var readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The elevation response could not be read.');
      var text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The elevation response was too large to read safely. Try again later.',
        malformedMessage: 'The elevation response was malformed.',
        timeoutMessage: 'The elevation request timed out.',
        streamRequiredMessage: 'The elevation response could not be read.'
      });
      var payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The elevation response was malformed.');
      }
      var record = parseElevation(payload);
      record.city = city.label;
      record.url = url;
      return record;
    } catch (error) {
      var friendly = classifyElevationError(error);
      if (friendly === null) throw error;
      var typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (response && response.body && typeof response.body.cancel === 'function') {
        try {
          var cancellation = response.body.cancel();
          if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
        } catch (error) {
          // the caller already has its answer; the stream cleanup is best-effort
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
