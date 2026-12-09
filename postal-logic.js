(function (root) {
  'use strict';

  // Keyless postal-place glance card for the web prototype, powered by the
  // public Zippopotam.us API (api.zippopotam.us, no API key, no account, no
  // maintainer backend). Mirrors country-logic.js: pure functions, no DOM, no
  // storage. The request is HTTPS-only, timeout-guarded and read through the
  // shared bounded response reader. Nothing is saved on this device and there
  // is no polling: the card only asks the network when the user taps Check.

  const responseBodyApi = root.DaymarkResponseBody
    || (typeof require === 'function' ? require('./response-body-logic.js') : null);

  const POSTAL_ENDPOINT = 'https://api.zippopotam.us/';
  const DEFAULT_COUNTRY = 'in';
  const SUPPORTED_COUNTRIES = [
    { code: 'in', label: 'India' },
    { code: 'us', label: 'United States' },
    { code: 'gb', label: 'United Kingdom' },
    { code: 'de', label: 'Germany' },
    { code: 'fr', label: 'France' },
    { code: 'ca', label: 'Canada' },
    { code: 'au', label: 'Australia' },
    { code: 'br', label: 'Brazil' }
  ];
  const DEFAULT_TIMEOUT_MS = 10000;
  const MAX_JSON_BYTES = 256 * 1024;
  const MAX_JSON_CHARS = MAX_JSON_BYTES;
  const MAX_PLACES = 5;
  const MAX_PLACE_RECORDS = 200;
  const MIN_POSTAL_CHARS = 2;
  const MAX_POSTAL_CHARS = 10;
  const MAX_PLACE_NAME_CHARS = 120;
  const MAX_STATE_CHARS = 60;
  const MAX_COUNTRY_CHARS = 80;

  function hasControlCharacter(value) {
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code < 32 || code === 127) return true;
    }
    return false;
  }

  function normalizeCountryCode(value) {
    if (typeof value !== 'string') return null;
    if (hasControlCharacter(value)) return null;
    const trimmed = value.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(trimmed)) return null;
    return trimmed.toLowerCase();
  }

  function normalizePostalCode(value) {
    if (typeof value !== 'string') return null;
    if (hasControlCharacter(value)) return null;
    const trimmed = value.trim().toUpperCase().replace(/\s+/g, ' ');
    if (trimmed.length < MIN_POSTAL_CHARS || trimmed.length > MAX_POSTAL_CHARS) return null;
    if (!/^[A-Z0-9][A-Z0-9 ]*$/.test(trimmed)) return null;
    if (!/[A-Z0-9]/.test(trimmed)) return null;
    return trimmed;
  }

  function normalizeCountryOrDefault(value) {
    const parsed = normalizeCountryCode(typeof value === 'string' ? value : '');
    return parsed === null ? DEFAULT_COUNTRY : parsed;
  }

  function describeCountryCode(code) {
    const entry = SUPPORTED_COUNTRIES.filter((item) => item.code === code)[0];
    return entry ? entry.label : code.toUpperCase();
  }

  function buildPostalUrl(countryInput, postalInput) {
    const country = normalizeCountryCode(typeof countryInput === 'string' ? countryInput : '');
    if (!country) {
      throw new Error('Pick a supported two-letter country code.');
    }
    const postal = normalizePostalCode(typeof postalInput === 'string' ? postalInput : '');
    if (!postal) {
      throw new Error('Enter a postal or PIN code between 2 and 10 characters.');
    }
    return POSTAL_ENDPOINT + country + '/' + postal;
  }

  function capText(value, cap) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || hasControlCharacter(trimmed)) return null;
    if (trimmed.length <= cap) return { text: trimmed, truncated: false };
    return { text: trimmed.slice(0, cap), truncated: true };
  }

  function readField(value, cap) {
    const capped = capText(value, cap);
    return capped ? capped.text : '';
  }

  // Half-away-from-zero rounding to `digits` decimal places: -12.25 at 1dp
  // becomes -12.3, never -12.2, and non-finite values are refused.
  function roundTo(value, digits) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const scale = Math.pow(10, digits);
    const sign = value < 0 ? -1 : 1;
    return sign * Math.round(Math.abs(value) * scale) / scale;
  }

  function parseCoordinate(value, min, max) {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (!text || text.length > 24 || !/^-?\d+(\.\d+)?$/.test(text)) return null;
    const parsed = Number(text);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
    return parsed;
  }

  function parsePostal(payload, expectedPostal, expectedCountry) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The postal response is malformed.');
    }
    const returnedCode = typeof payload['post code'] === 'string' ? payload['post code'].trim().toUpperCase() : '';
    if (returnedCode !== expectedPostal) {
      throw new Error('The postal response is malformed.');
    }
    const countryAbbr = typeof payload['country abbreviation'] === 'string'
      && /^[A-Za-z]{2}$/.test(payload['country abbreviation'])
      ? payload['country abbreviation'].toUpperCase() : null;
    if (!countryAbbr || countryAbbr.toLowerCase() !== expectedCountry) {
      throw new Error('The postal response is malformed.');
    }
    const countryCapped = capText(payload.country, MAX_COUNTRY_CHARS);
    if (!countryCapped) {
      throw new Error('The postal response is malformed.');
    }
    if (!Array.isArray(payload.places) || payload.places.length === 0) {
      throw new Error('No place found for that code in the public list.');
    }
    if (payload.places.length > MAX_PLACE_RECORDS) {
      throw new Error('The postal response is malformed.');
    }
    const places = [];
    let truncatedFields = 0;
    for (let index = 0; index < payload.places.length && places.length < MAX_PLACES; index += 1) {
      const item = payload.places[index];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('The postal response is malformed.');
      }
      const name = capText(item['place name'], MAX_PLACE_NAME_CHARS);
      if (!name) {
        throw new Error('The postal response is malformed.');
      }
      if (name.truncated) truncatedFields += 1;
      const latitude = parseCoordinate(item.latitude, -90, 90);
      const longitude = parseCoordinate(item.longitude, -180, 180);
      if (latitude === null || longitude === null) {
        throw new Error('The postal response is malformed.');
      }
      const stateCapped = capText(item.state, MAX_STATE_CHARS);
      if (stateCapped && stateCapped.truncated) truncatedFields += 1;
      places.push({
        name: name.text,
        state: stateCapped ? stateCapped.text : '',
        stateAbbr: readField(item['state abbreviation'], 8),
        latitude: roundTo(latitude, 4),
        longitude: roundTo(longitude, 4)
      });
    }
    return {
      country: countryCapped.text,
      countryAbbreviation: countryAbbr,
      postalCode: expectedPostal,
      places: places,
      placesOmitted: Math.max(0, payload.places.length - places.length),
      truncatedFields: truncatedFields
    };
  }

  function classifyPostalError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 404') !== -1) {
      return 'No place found for that code in the public list. Check the country and code.';
    }
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public postal service limited this request. Wait a few minutes and try again.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The postal service rejected the request (' + message + '). Try a different code.';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The postal service had a server problem (' + message + '). Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The postal response was too large to read safely. Try a more specific code.';
    }
    return null;
  }

  function timersUsable() {
    try {
      if (typeof root.setTimeout !== 'function') return false;
      const id = root.setTimeout(() => {}, 1);
      if (typeof root.clearTimeout === 'function') root.clearTimeout(id);
      return true;
    } catch (error) {
      return false;
    }
  }

  async function fetchJson(url, fetchImpl, timeoutMs) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable');
    const duration = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
    const usableTimers = timersUsable();
    let timedOut = false;
    let activeReader = null;
    const controller = typeof root.AbortController === 'function' ? new root.AbortController() : null;
    let timer = null;
    let timeout = null;
    if (usableTimers && typeof root.clearTimeout === 'function') {
      timeout = new Promise((resolve, reject) => {
        timer = root.setTimeout(() => {
          timedOut = true;
          if (controller) controller.abort();
          if (activeReader && typeof activeReader.cancel === 'function') {
            try {
              const cancellation = activeReader.cancel();
              if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(() => {});
            } catch (error) { /* cancellation is best-effort */ }
          }
          reject(new Error('The postal request timed out.'));
        }, duration);
      });
    }
    const request = (async () => {
      const response = await fetchImpl(url, {
        signal: controller ? controller.signal : undefined,
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        headers: { 'Accept': 'application/json' }
      });
      if (!response || !response.ok) throw new Error('HTTP ' + (response ? response.status : 'unknown'));
      if (!responseBodyApi || typeof responseBodyApi.readBoundedText !== 'function') {
        throw new Error('The bounded response reader is unavailable.');
      }
      const text = await responseBodyApi.readBoundedText(response, {
        maxBytes: MAX_JSON_BYTES,
        maxChars: MAX_JSON_CHARS,
        tooLargeMessage: 'The postal response was too large to read safely.',
        malformedMessage: 'The postal response was malformed.',
        streamRequiredMessage: 'This browser cannot read postal responses with the required size limit.',
        timeoutMessage: 'The postal request timed out.',
        controller: controller,
        isTimedOut: () => timedOut,
        onReader: (reader) => { activeReader = reader; }
      });
      if (timedOut) throw new Error('The postal request timed out.');
      try {
        return JSON.parse(text);
      } catch (error) {
        throw new Error('The postal response was malformed.');
      }
    })();
    try {
      return timeout ? await Promise.race([request, timeout]) : await request;
    } finally {
      if (timer !== null && typeof root.clearTimeout === 'function') root.clearTimeout(timer);
    }
  }

  async function fetchPostal(countryInput, postalInput, fetchImpl, options) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable');
    const opts = options || {};
    const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : DEFAULT_TIMEOUT_MS;
    const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
    const country = normalizeCountryCode(typeof countryInput === 'string' ? countryInput : '');
    if (!country) {
      throw new Error('Pick a supported two-letter country code.');
    }
    const postal = normalizePostalCode(typeof postalInput === 'string' ? postalInput : '');
    if (!postal) {
      throw new Error('Enter a postal or PIN code between 2 and 10 characters.');
    }
    const payload = await fetchJson(buildPostalUrl(country, postal), fetchImpl, timeoutMs);
    const parsed = parsePostal(payload, postal, country);
    return {
      version: 1,
      country: parsed.country,
      countryAbbreviation: parsed.countryAbbreviation,
      postalCode: parsed.postalCode,
      places: parsed.places,
      placesOmitted: parsed.placesOmitted,
      truncatedFields: parsed.truncatedFields,
      fetchedAt: now()
    };
  }

  const api = {
    normalizeCountryCode, normalizePostalCode, normalizeCountryOrDefault, describeCountryCode,
    buildPostalUrl, capText, roundTo, parseCoordinate, parsePostal, classifyPostalError,
    fetchJson, fetchPostal,
    POSTAL_ENDPOINT, DEFAULT_COUNTRY, SUPPORTED_COUNTRIES, MAX_PLACES, MAX_PLACE_RECORDS,
    MIN_POSTAL_CHARS, MAX_POSTAL_CHARS, MAX_PLACE_NAME_CHARS, MAX_STATE_CHARS, MAX_COUNTRY_CHARS,
    MAX_JSON_BYTES, MAX_JSON_CHARS, DEFAULT_TIMEOUT_MS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkPostal = api;
})(globalThis);
