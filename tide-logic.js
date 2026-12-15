(function (root) {
  'use strict';

  // Keyless high/low tide glance card for the Daymark web prototype,
  // powered by the public NOAA CO-OPS Tides & Currents data API
  // (api.tidesandcurrents.noaa.gov, no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. The station is a
  // pinned whitelist; the user never types free text into the request.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter',
    docUrl: 'https://api.tidesandcurrents.noaa.gov/api/prod/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxRows: 60,
    maxShown: 12,
    maxStationIdChars: 7,
    stationChoices: [
      { id: '8723214', name: 'Virginia Key, Florida' },
      { id: '8534720', name: 'Atlantic City, New Jersey' },
      { id: '8443970', name: 'Boston, Massachusetts' },
      { id: '8771450', name: 'Galveston, Texas' },
      { id: '9414290', name: 'San Francisco, California' },
      { id: '9447130', name: 'Seattle, Washington' },
      { id: '1612340', name: 'Honolulu, Hawaii' },
      { id: '9455920', name: 'Anchorage, Alaska' }
    ],
    defaultStation: '8723214',
    buildsTideUrl: buildTideUrl,
    buildsDateStamp: buildDateStamp,
    parsesTides: parseTides,
    classifiesError: classifyTideError,
    fetchesTides: fetchTides
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkTide = api;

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

  // A strict numeric string: optional leading minus, digits, at most one
  // dot, no exponent, no separators. Returns the parsed finite number or
  // null; the caller applies the physical band.
  function parseNumericString(value) {
    if (typeof value !== 'string' || !value) return null;
    let body = value;
    let negative = false;
    if (body.charAt(0) === '-') {
      negative = true;
      body = body.slice(1);
    }
    if (!body || body.indexOf('.') !== body.lastIndexOf('.')) return null;
    const parts = body.split('.');
    for (let p = 0; p < parts.length; p += 1) {
      if (parts[p] !== '' && !isDigits(parts[p], 1, 24)) return null;
    }
    if (parts.length === 2 && parts[0] === '' && parts[1] === '') return null;
    const parsed = parseFloat(body);
    if (!isFinite(parsed)) return null;
    return negative ? -parsed : parsed;
  }

  // Half-away-from-zero rounding, disclosed to 2 decimal places (metres).
  function roundHalfAwayFromZero(value, decimals) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    const factor = Math.pow(10, decimals);
    const scaled = value * factor;
    const rounded = scaled >= 0 ? Math.round(scaled) : -Math.round(-scaled);
    return rounded / factor;
  }

  function formatFixed(value, decimals) {
    const rounded = roundHalfAwayFromZero(value, decimals);
    if (rounded === null) return '';
    let text = String(rounded);
    const dot = text.indexOf('.');
    if (dot === -1) {
      text = text + '.';
      for (let i = 0; i < decimals; i += 1) text = text + '0';
      return text;
    }
    let tail = text.length - dot - 1;
    while (tail < decimals) {
      text = text + '0';
      tail += 1;
    }
    return text;
  }

  // The requested station must be one of the pinned whitelist entries; no
  // user free text ever reaches the CO-OPS endpoint. With allowFallback,
  // an absent station resolves to the pinned default; a present-but-dirty
  // station always rejects.
  function normalizeStation(value, allowFallback) {
    if (value === undefined || value === null || value === '') {
      if (allowFallback) return normalizeStation(api.defaultStation, false);
      return null;
    }
    if (typeof value !== 'string') return null;
    for (let i = 0; i < api.stationChoices.length; i += 1) {
      if (api.stationChoices[i].id === value) return value;
    }
    return null;
  }

  // The local date stamp must be the pinned YYYYMMDD shape (8 digits), the
  // only date form the CO-OPS API accepts for begin_date/end_date.
  function normalizeDateStamp(value) {
    if (typeof value !== 'string' || !isDigits(value, 8, 8)) return null;
    const year = parseInt(value.slice(0, 4), 10);
    const month = parseInt(value.slice(4, 6), 10);
    const day = parseInt(value.slice(6, 8), 10);
    if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
    return value;
  }

  // Builds today's YYYYMMDD stamp from a Date, using the viewer's local
  // calendar day (the CO-OPS local-station-time predictions are requested
  // for one calendar day).
  function buildDateStamp(date) {
    if (!date || typeof date.getTime !== 'function' || !isFinite(date.getTime())) {
      throw new Error('The tide date could not be determined on this device.');
    }
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return String(year)
      + (month < 10 ? '0' + String(month) : String(month))
      + (day < 10 ? '0' + String(day) : String(day));
  }

  function buildTideUrl(station, dateStamp) {
    const chosenStation = normalizeStation(station, false);
    if (!chosenStation) {
      throw new Error('The tide station must be one of the pinned NOAA stations.');
    }
    const chosenDate = normalizeDateStamp(dateStamp);
    if (!chosenDate) {
      throw new Error('The tide date must be a YYYYMMDD calendar day.');
    }
    return api.endpoint
      + '?product=predictions&application=daymark'
      + '&begin_date=' + chosenDate
      + '&end_date=' + chosenDate
      + '&station=' + chosenStation
      + '&datum=MLLW&time_zone=lst_ldt&units=metric&interval=hilo&format=json';
  }

  function stationName(stationId) {
    for (let i = 0; i < api.stationChoices.length; i += 1) {
      if (api.stationChoices[i].id === stationId) return api.stationChoices[i].name;
    }
    return '';
  }

  // The prediction timestamp must be the pinned "YYYY-MM-DD HH:MM" shape
  // the CO-OPS API documents (for example 2026-12-12 04:33), checked with
  // plain character code loops, never a loose string match.
  function parseTimeTag(value) {
    if (typeof value !== 'string' || value.length !== 16) return null;
    if (!isDigits(value.slice(0, 4), 4, 4)) return null;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return null;
    if (value.charAt(10) !== ' ' || value.charAt(13) !== ':') return null;
    if (!isDigits(value.slice(5, 7), 2, 2) || !isDigits(value.slice(8, 10), 2, 2)) return null;
    if (!isDigits(value.slice(11, 13), 2, 2) || !isDigits(value.slice(14, 16), 2, 2)) return null;
    const month = parseInt(value.slice(5, 7), 10);
    const day = parseInt(value.slice(8, 10), 10);
    const hour = parseInt(value.slice(11, 13), 10);
    const minute = parseInt(value.slice(14, 16), 10);
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
    return value;
  }

  // One prediction record must have the pinned t/v/type fields. The level
  // is a strict numeric string in the physical band -5..15 metres (MLLW,
  // metric units; a few stations legitimately dip below datum) and the
  // type is exactly H (high) or L (low). Any dirty value rejects the row.
  function parseRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('The tide response was malformed.');
    }
    const timeTag = parseTimeTag(record.t);
    if (timeTag === null) {
      throw new Error('The tide response was malformed.');
    }
    const level = parseNumericString(record.v);
    if (level === null || level < -5 || level > 15) {
      throw new Error('The tide response was malformed.');
    }
    if (record.type !== 'H' && record.type !== 'L') {
      throw new Error('The tide response was malformed.');
    }
    if (hasBadControlChars(record.t)) {
      throw new Error('The tide response was malformed.');
    }
    return {
      timeTag: timeTag,
      clock: timeTag.slice(11, 16),
      high: record.type === 'H',
      levelM: level,
      levelText: formatFixed(level, 2)
    };
  }

  // The CO-OPS API answers { predictions: [ { t, v, type }, ... ] } for a
  // healthy query and { error: { message } } when the station or day has
  // no data. The parser is fail-closed: a non-object payload, a missing or
  // over-long predictions array, or any dirty record rejects the payload,
  // while an empty array is the honest "no predictions that day" result.
  function parseTides(payload, requestedStation) {
    const station = normalizeStation(requestedStation, true);
    if (!station) {
      throw new Error('The tide station must be one of the pinned NOAA stations.');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The tide response was malformed.');
    }
    if (payload.error && typeof payload.error === 'object') {
      throw new Error('The tide service reported no usable data for this station and day.');
    }
    if (!Array.isArray(payload.predictions) || payload.predictions.length > api.maxRows) {
      throw new Error('The tide response was malformed.');
    }
    const records = [];
    for (let r = 0; r < payload.predictions.length; r += 1) {
      records.push(parseRecord(payload.predictions[r]));
    }
    records.sort(function (a, b) {
      if (a.timeTag < b.timeTag) return -1;
      if (a.timeTag > b.timeTag) return 1;
      return 0;
    });
    return {
      station: station,
      stationName: stationName(station),
      total: records.length,
      shown: Math.min(records.length, api.maxShown),
      records: records.slice(0, api.maxShown)
    };
  }

  function classifyTideError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public NOAA tide API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That tide query was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The NOAA tide API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The NOAA tide API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('reported no usable data') !== -1) {
      return 'No high/low tide predictions were published for this station and day.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The tide data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The tide data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The tide glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchTides(fetch, requestedStation, dateStamp) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const station = normalizeStation(requestedStation, false);
    const chosenDate = normalizeDateStamp(dateStamp) || null;
    if (!station) {
      throw new Error('The tide station must be one of the pinned NOAA stations.');
    }
    if (!chosenDate) {
      throw new Error('The tide date must be a YYYYMMDD calendar day.');
    }
    const url = buildTideUrl(station, chosenDate);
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
        throw new Error('The tide request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The tide data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The tide data was too large to read safely. Try again later.',
        malformedMessage: 'The tide response was malformed.',
        timeoutMessage: 'The tide request timed out.',
        streamRequiredMessage: 'The tide data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The tide response was malformed.');
      }
      return parseTides(payload, station);
    } catch (error) {
      const friendly = classifyTideError(error);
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
