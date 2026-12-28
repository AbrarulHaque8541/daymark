(function (root) {
  'use strict';

  // Keyless marine wave-forecast glance card for the Daymark web prototype,
  // powered by the free public Open-Meteo Marine API (marine-api.open-meteo.com,
  // no API key, no account, no maintainer backend). Stateless like
  // weather-logic.js: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. The spot is chosen locally from a pinned whitelist of
  // coastal locations before any fetch, the forecast is fetched on demand
  // over HTTPS, and nothing about the lookup is saved anywhere.
  const MAX_HOURS_SCAN = 48;
  const MAX_WAVE_HEIGHT_M = 30;
  const MAX_WAVE_DIRECTION_DEG = 360;
  const MAX_WAVE_PERIOD_S = 60;

  // Every spot below is a pinned constant owned by this module: coordinates
  // never come from user input, so the request URL is built from validated
  // whitelist numbers only.
  const SPOTS = [
    { id: 'santander', name: 'Santander', country: 'ES', latitude: 43.46, longitude: -3.81 },
    { id: 'lisbon', name: 'Lisbon', country: 'PT', latitude: 38.7, longitude: -9.14 },
    { id: 'nice', name: 'Nice', country: 'FR', latitude: 43.7, longitude: 7.27 },
    { id: 'cornwall', name: 'Cornwall', country: 'GB', latitude: 50.42, longitude: -5.1 },
    { id: 'malibu', name: 'Malibu', country: 'US', latitude: 34.03, longitude: -118.68 },
    { id: 'honolulu', name: 'Honolulu', country: 'US', latitude: 21.28, longitude: -157.83 },
    { id: 'bondi', name: 'Bondi Beach', country: 'AU', latitude: -33.89, longitude: 151.28 },
    { id: 'capetown', name: 'Cape Town', country: 'ZA', latitude: -33.9, longitude: 18.42 }
  ];

  const ENDPOINT_PREFIX = 'https://marine-api.open-meteo.com/v1/marine';
  const SITE_URL = 'https://open-meteo.com/';

  const api = {
    mechanism: 'bounded fetch',
    endpointPrefix: ENDPOINT_PREFIX,
    endpoint: ENDPOINT_PREFIX,
    siteUrl: SITE_URL,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxHoursScan: MAX_HOURS_SCAN,
    maxWaveHeightM: MAX_WAVE_HEIGHT_M,
    spots: SPOTS,
    listsSpots: listSpots,
    findsSpot: findSpot,
    buildsForecastUrl: buildForecastUrl,
    parsesHourStamp: parseHourStamp,
    parsesNumber: parseBoundedNumber,
    parsesHourly: parseHourly,
    picksUpcomingHour: pickUpcomingHour,
    parsesForecast: parseForecast,
    describesCompass: describeCompass,
    classifiesError: classifyMarineError,
    fetchesForecast: fetchMarine
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMarine = api;

  function listSpots() {
    return SPOTS.map(function (spot, index) {
      return { index: index, id: spot.id, name: spot.name, country: spot.country };
    });
  }

  function findSpot(value) {
    if (typeof value !== 'string') return null;
    const id = value.trim();
    for (let i = 0; i < SPOTS.length; i += 1) {
      if (SPOTS[i].id === id) return SPOTS[i];
    }
    return null;
  }

  function buildForecastUrl(value) {
    const spot = findSpot(value);
    if (!spot) throw new Error('The marine spot was not recognized.');
    return ENDPOINT_PREFIX
      + '?latitude=' + String(spot.latitude)
      + '&longitude=' + String(spot.longitude)
      + '&hourly=wave_height,wave_direction,wave_period'
      + '&timezone=UTC&forecast_days=1';
  }

  function isDigits(text) {
    if (typeof text !== 'string' || text.length === 0) return false;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    return true;
  }

  function daysInMonth(year, month) {
    const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month === 2 && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)) return 29;
    return lengths[month - 1];
  }

  // Strict calendar-checked "YYYY-MM-DDTHH" validator (no regex, charCode
  // digits only), rejecting fake dates like 2026-02-30 or 2027-02-29.
  function parseHourStamp(value) {
    if (typeof value !== 'string' || value.length !== 16) return null;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-' || value.charAt(10) !== 'T'
      || value.charAt(13) !== ':') return null;
    const yearText = value.slice(0, 4);
    const monthText = value.slice(5, 7);
    const dayText = value.slice(8, 10);
    const hourText = value.slice(11, 13);
    const minuteText = value.slice(14, 16);
    if (!isDigits(yearText) || !isDigits(monthText) || !isDigits(dayText)
      || !isDigits(hourText) || !isDigits(minuteText)) return null;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const hour = Number(hourText);
    const minute = Number(minuteText);
    if (year < 2000 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > daysInMonth(year, month)) return null;
    if (hour > 23 || minute > 59) return null;
    return {
      stamp: value,
      minutesOfDay: hour * 60 + minute,
      dayNumber: year * 10000 + month * 100 + day
    };
  }

  // Finite numbers only, bounded to sane physical ranges; anything else
  // fails closed with null so the caller degrades that field honestly.
  function parseBoundedNumber(value, min, max) {
    const number = typeof value === 'number' && Number.isFinite(value) ? value : NaN;
    if (Number.isNaN(number)) return null;
    if (number < min || number > max) return null;
    return Math.round(number * 100) / 100;
  }

  function parseHourly(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The marine forecast response was malformed.');
    }
    const hourly = payload.hourly;
    if (!hourly || typeof hourly !== 'object' || Array.isArray(hourly)) {
      throw new Error('The marine forecast response was malformed.');
    }
    const times = hourly.time;
    if (!Array.isArray(times) || times.length === 0 || times.length > MAX_HOURS_SCAN) {
      throw new Error('The marine forecast response was malformed.');
    }
    const heights = Array.isArray(hourly.wave_height) ? hourly.wave_height : [];
    const directions = Array.isArray(hourly.wave_direction) ? hourly.wave_direction : [];
    const periods = Array.isArray(hourly.wave_period) ? hourly.wave_period : [];

    const dropped = { count: 0 };
    const hours = [];
    for (let i = 0; i < times.length; i += 1) {
      const parsedStamp = parseHourStamp(times[i]);
      if (!parsedStamp) { dropped.count += 1; continue; }
      const height = parseBoundedNumber(heights[i], 0, MAX_WAVE_HEIGHT_M);
      if (height === null) { dropped.count += 1; continue; }
      const direction = parseBoundedNumber(directions[i], 0, MAX_WAVE_DIRECTION_DEG);
      const period = parseBoundedNumber(periods[i], 0, MAX_WAVE_PERIOD_S);
      hours.push({
        time: parsedStamp.stamp,
        minutesOfDay: parsedStamp.minutesOfDay,
        dayNumber: parsedStamp.dayNumber,
        height: height,
        direction: direction,
        period: period
      });
    }
    return { hours: hours, dropped: dropped.count };
  }

  function pickUpcomingHour(hours, now) {
    if (!Array.isArray(hours) || hours.length === 0) return null;
    const nowStamp = typeof now === 'string' ? now : '';
    const parsedNow = parseHourStamp(nowStamp.slice(0, 16));
    if (!parsedNow) return hours[0];
    for (let i = 0; i < hours.length; i += 1) {
      const hour = hours[i];
      if (hour.dayNumber > parsedNow.dayNumber
        || (hour.dayNumber === parsedNow.dayNumber && hour.minutesOfDay >= parsedNow.minutesOfDay)) {
        return hour;
      }
    }
    return hours[hours.length - 1];
  }

  function describeCompass(direction) {
    if (direction === null || direction === undefined) return null;
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const index = Math.round(direction / 45) % 8;
    return names[index];
  }

  function parseForecast(payload, now) {
    const parsed = parseHourly(payload);
    if (parsed.hours.length === 0) {
      throw new Error('The marine forecast response had no readable wave hours.');
    }
    const hour = pickUpcomingHour(parsed.hours, now);
    if (!hour) throw new Error('The marine forecast response was malformed.');
    return {
      time: hour.time,
      height: hour.height,
      heightTruncated: false,
      direction: hour.direction,
      period: hour.period,
      compass: describeCompass(hour.direction),
      droppedHours: parsed.dropped,
      readableHours: parsed.hours.length
    };
  }

  function classifyMarineError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The marine endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The marine endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The marine endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The marine forecast could not be read. Try again in a moment.';
    }
    if (message.indexOf('no readable wave hours') !== -1) {
      return 'No readable wave hours in this forecast. Try another spot or later.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The marine forecast was too large to read safely. Try again later.';
    }
    if (message.indexOf('spot was not recognized') !== -1) {
      return 'Pick one of the pinned coastal spots on the card.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The marine glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchMarine(fetch, spotId, now) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    let url;
    try {
      url = buildForecastUrl(spotId);
    } catch (error) {
      const friendly = classifyMarineError(error);
      throw new Error(friendly === null
        ? (error && error.message ? String(error.message) : 'The marine spot was not recognized.')
        : friendly);
    }
    let response = null;
    let timer = null;
    try {
      const controller = typeof root.AbortController === 'function' ? new root.AbortController() : null;
      const options = { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        redirect: 'error', headers: { 'Accept': 'application/json' } };
      if (controller) {
        options.signal = controller.signal;
        timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
      }
      response = await fetch(url, options);
      if (!response || typeof response !== 'object') {
        throw new Error('The marine request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The marine forecast could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The marine forecast was too large to read safely. Try again later.',
        malformedMessage: 'The marine forecast response was malformed.',
        timeoutMessage: 'The marine request timed out.',
        streamRequiredMessage: 'The marine forecast response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The marine forecast response was malformed.');
      }
      const record = parseForecast(payload, typeof now === 'string' ? now : '');
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyMarineError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (timer !== null) root.clearTimeout(timer);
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
