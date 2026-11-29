(function (root) {
  'use strict';

  // Keyless Qibla direction glance card for the Daymark web prototype,
  // powered by the public Aladhan open API qibla endpoint
  // (api.aladhan.com/v1/qibla, no API key, no account, no maintainer
  // backend). Stateless like hijri-logic.js: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. One tap returns the Qibla
  // bearing for the selected city.
  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://api.aladhan.com/v1/qibla',
    maxPayloadBytes: 256 * 1024,
    maxDirectionChars: 32,
    normalizesCoords: normalizeCoords,
    resolvesCity: resolveCity,
    cities: cityList,
    compassPoint: compassPoint,
    buildsQiblaUrl: buildQiblaUrl,
    parsesQibla: parseQibla,
    classifiesError: classifyQiblaError,
    fetchesQibla: fetchQibla
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkQibla = api;

  // Small fixed offline table of reference cities (same default as the
  // prayer-times card: Kanyakumari). Nothing is fetched or saved for this;
  // it only selects which coordinates to ask the public API about.
  const CITIES = [
    { name: 'Kanyakumari', latitude: 8.0883, longitude: 77.5385 },
    { name: 'Chennai', latitude: 13.0827, longitude: 80.2707 },
    { name: 'Mumbai', latitude: 19.076, longitude: 72.8777 },
    { name: 'Delhi', latitude: 28.6139, longitude: 77.209 },
    { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
    { name: 'Hyderabad', latitude: 17.385, longitude: 78.4867 },
    { name: 'Kolkata', latitude: 22.5726, longitude: 88.3639 },
    { name: 'Lucknow', latitude: 26.8467, longitude: 80.9462 }
  ];

  function cityList() {
    return CITIES.map((city) => ({
      name: city.name,
      latitude: city.latitude,
      longitude: city.longitude
    }));
  }

  function resolveCity(name) {
    if (name === null || name === undefined) return CITIES[0];
    if (typeof name !== 'string') return null;
    if (!name.trim()) return CITIES[0];
    const wanted = name.trim().toLowerCase();
    for (let i = 0; i < CITIES.length; i += 1) {
      if (CITIES[i].name.toLowerCase() === wanted) {
        return { name: CITIES[i].name, latitude: CITIES[i].latitude, longitude: CITIES[i].longitude };
      }
    }
    return null;
  }

  function normalizeCoords(latitude, longitude) {
    if (typeof latitude !== 'number' || !Number.isFinite(latitude)) return null;
    if (typeof longitude !== 'number' || !Number.isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90) return null;
    if (longitude < -180 || longitude > 180) return null;
    return {
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000
    };
  }

  function compassPoint(degrees) {
    if (typeof degrees !== 'number' || !Number.isFinite(degrees) || degrees < 0 || degrees >= 360) {
      return null;
    }
    const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return points[Math.round(degrees / 45) % 8];
  }

  function buildQiblaUrl(latitude, longitude) {
    const coords = normalizeCoords(latitude, longitude);
    if (!coords) throw new Error('The location was not recognized.');
    return api.endpointBase + '/' + coords.latitude + '/' + coords.longitude;
  }

  function boundedText(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.length > api.maxDirectionChars) return null;
    for (let i = 0; i < trimmed.length; i += 1) {
      const code = trimmed.charCodeAt(i);
      const isDigit = code >= 48 && code <= 57;
      const isDot = code === 46;
      const isMinus = code === 45;
      if (!isDigit && !isDot && !isMinus) return null;
    }
    return trimmed;
  }

  function parseQibla(payload) {
    const data = payload && typeof payload === 'object' ? payload.data : null;
    if (!data || typeof data !== 'object') {
      throw new Error('The Qibla response was malformed.');
    }
    const directionRaw = boundedText(
      typeof data.direction === 'number' ? String(data.direction) : data.direction
    );
    if (directionRaw === null) {
      throw new Error('The Qibla response was malformed.');
    }
    const direction = Number(directionRaw);
    if (!Number.isFinite(direction) || direction < 0 || direction >= 360) {
      throw new Error('The Qibla response was malformed.');
    }
    const latitudeRaw = typeof data.latitude === 'number' && Number.isFinite(data.latitude)
      ? data.latitude : null;
    const longitudeRaw = typeof data.longitude === 'number' && Number.isFinite(data.longitude)
      ? data.longitude : null;
    const point = compassPoint(direction);
    if (point === null) {
      throw new Error('The Qibla response was malformed.');
    }
    return {
      direction: Math.round(direction * 10) / 10,
      directionText: directionRaw,
      compass: point,
      latitude: latitudeRaw,
      longitude: longitudeRaw
    };
  }

  function classifyQiblaError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public Aladhan API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The Qibla endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Aladhan API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Aladhan API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Qibla response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Qibla response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Qibla glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchQibla(fetch, latitude, longitude) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildQiblaUrl(latitude, longitude);
    let response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The Qibla request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Qibla response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Qibla response was too large to read safely. Try again later.',
        malformedMessage: 'The Qibla response was malformed.',
        timeoutMessage: 'The Qibla request timed out.',
        streamRequiredMessage: 'The Qibla response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The Qibla response was malformed.');
      }
      const record = parseQibla(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyQiblaError(error);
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
