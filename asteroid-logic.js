(function (root) {
  'use strict';

  // Keyless asteroid close-approach glance card for the Daymark web
  // prototype, powered by the public NASA/JPL SBDB Close Approach Data API
  // (ssd-api.jpl.nasa.gov, no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. The max-distance filter is a
  // pinned whitelist; the user never types free text into the request.

  const FIELDS = ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f', 'h'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const KM_PER_AU = 149597870.7;

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://ssd-api.jpl.nasa.gov/cad.api',
    docUrl: 'https://ssd-api.jpl.nasa.gov/doc/cad.html',
    objectUrlPrefix: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxRows: 500,
    maxShown: 5,
    maxDesignationChars: 20,
    distanceChoices: ['0.05', '0.1', '0.2'],
    defaultDistanceChoice: '0.05',
    kmPerAu: KM_PER_AU,
    fields: FIELDS,
    buildsCloseApproachUrl: buildCloseApproachUrl,
    parsesCloseApproaches: parseCloseApproaches,
    classifiesError: classifyAsteroidError,
    fetchesCloseApproaches: fetchCloseApproaches
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkAsteroid = api;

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

  function isCleanBounded(value, rawMax) {
    if (typeof value !== 'string') return false;
    if (hasBadControlChars(value)) return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > rawMax) return false;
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

  function isNumberInBand(value, min, max) {
    const parsed = parseNumericString(value);
    if (parsed === null || parsed < min || parsed > max) return false;
    return true;
  }

  // The close-approach timestamp must be the pinned "YYYY-Mon-DD HH:MM"
  // shape the CAD API documents (for example 2026-Dec-01 16:35), checked
  // with plain character code loops, never a loose string match.
  function isTimeTag(value) {
    if (typeof value !== 'string' || value.length !== 17) return false;
    if (!isDigits(value.slice(0, 4), 4, 4)) return false;
    if (value.charAt(4) !== '-' || value.charAt(8) !== '-' || value.charAt(11) !== ' ') return false;
    const month = value.slice(5, 8);
    let monthOk = false;
    for (let m = 0; m < MONTHS.length; m += 1) {
      if (MONTHS[m] === month) { monthOk = true; break; }
    }
    if (!monthOk) return false;
    if (!isDigits(value.slice(9, 11), 2, 2)) return false;
    if (!isDigits(value.slice(12, 14), 2, 2)) return false;
    if (value.charAt(14) !== ':') return false;
    if (!isDigits(value.slice(15, 17), 2, 2)) return false;
    const day = parseInt(value.slice(9, 11), 10);
    const hour = parseInt(value.slice(12, 14), 10);
    const minute = parseInt(value.slice(15, 17), 10);
    if (day < 1 || day > 31 || hour > 23 || minute > 59) return false;
    return true;
  }

  // Half-away-from-zero rounding, disclosed to 1 decimal place (velocity)
  // or 4 decimal places (astronomical units).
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

  // The requested distance must be one of the pinned whitelist entries; no
  // user free text ever reaches the JPL endpoint.
  function normalizeDistanceChoice(value) {
    if (typeof value !== 'string') return null;
    for (let i = 0; i < api.distanceChoices.length; i += 1) {
      if (api.distanceChoices[i] === value) return value;
    }
    return null;
  }

  function buildCloseApproachUrl(value) {
    const choice = (value === undefined || value === null)
      ? api.defaultDistanceChoice
      : normalizeDistanceChoice(value);
    if (choice === null) {
      throw new Error('The distance window must be 0.05, 0.1 or 0.2 AU.');
    }
    return api.endpoint + '?dist-max=' + choice;
  }

  function buildObjectUrl(designation) {
    if (!isCleanBounded(designation, api.maxDesignationChars * 2)) return null;
    if (typeof root.encodeURIComponent !== 'function') return null;
    return api.objectUrlPrefix + root.encodeURIComponent(designation.trim());
  }

  // One CAD data row must have exactly the 11 pinned fields, in order:
  // des, orbit_id, jd, cd, dist, dist_min, dist_max, v_rel, v_inf,
  // t_sigma_f, h. Every numeric field is a strict numeric string inside a
  // physical band. The H magnitude is optional: an empty string is the
  // honest "unknown", a dirty value rejects the row.
  function parseRow(row) {
    if (!Array.isArray(row) || row.length !== FIELDS.length) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!isCleanBounded(row[0], api.maxDesignationChars * 2)) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!isDigits(row[1], 1, 4)) {
      throw new Error('The close-approach response was malformed.');
    }
    const jd = parseNumericString(row[2]);
    if (jd === null || jd < 2400000 || jd > 2600000) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!isTimeTag(row[3])) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!isNumberInBand(row[4], 0, 1) || !isNumberInBand(row[5], 0, 1) || !isNumberInBand(row[6], 0, 1)) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!isNumberInBand(row[7], 0, 200) || !isNumberInBand(row[8], 0, 200)) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!isCleanBounded(row[9], 40)) {
      throw new Error('The close-approach response was malformed.');
    }
    let magnitude = null;
    if (row[10] !== '') {
      const h = parseNumericString(row[10]);
      if (h === null || h < 0 || h > 40) {
        throw new Error('The close-approach response was malformed.');
      }
      magnitude = h;
    }

    const designationRaw = row[0].trim();
    const designation = truncateText(designationRaw, api.maxDesignationChars);
    const distanceAu = parseFloat(row[4]);
    const distanceKm = Math.round(distanceAu * KM_PER_AU);
    const velocity = roundHalfAwayFromZero(parseFloat(row[7]), 1);

    return {
      designation: designation.text,
      designationTruncated: designation.truncated,
      orbitId: row[1],
      julianDate: row[2],
      timeTag: row[3],
      distanceAu: distanceAu,
      distanceAuText: formatFixed(distanceAu, 4),
      distanceKm: distanceKm,
      minDistanceAu: parseFloat(row[5]),
      maxDistanceAu: parseFloat(row[6]),
      relativeVelocityKms: parseFloat(row[7]),
      relativeVelocityText: formatFixed(parseFloat(row[7]), 1),
      infinityVelocityKms: parseFloat(row[8]),
      timeSigma: row[9].trim(),
      absoluteMagnitude: magnitude,
      objectUrl: buildObjectUrl(designationRaw)
    };
  }

  // The CAD API answers { signature, count, fields, data } where data is an
  // array of rows. The parser is fail-closed: a non-object payload, a
  // fields header that is not exactly the pinned 11 names in order, a count
  // that does not match the data length, more than maxRows rows, or any
  // dirty row rejects the whole payload as malformed.
  function parseCloseApproaches(payload, requestedChoice) {
    const choice = normalizeDistanceChoice(requestedChoice) || api.defaultDistanceChoice;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!Array.isArray(payload.fields)) {
      throw new Error('The close-approach response was malformed.');
    }
    if (payload.fields.length !== FIELDS.length) {
      throw new Error('The close-approach response was malformed.');
    }
    for (let f = 0; f < FIELDS.length; f += 1) {
      if (payload.fields[f] !== FIELDS[f]) {
        throw new Error('The close-approach response was malformed.');
      }
    }
    if (typeof payload.count !== 'number' || !isFinite(payload.count)
      || Math.floor(payload.count) !== payload.count
      || payload.count < 0 || payload.count > api.maxRows) {
      throw new Error('The close-approach response was malformed.');
    }
    if (!Array.isArray(payload.data) || payload.data.length !== payload.count) {
      throw new Error('The close-approach response was malformed.');
    }
    const records = [];
    for (let r = 0; r < payload.data.length; r += 1) {
      records.push(parseRow(payload.data[r]));
    }
    records.sort(function (a, b) {
      if (a.distanceAu < b.distanceAu) return -1;
      if (a.distanceAu > b.distanceAu) return 1;
      return 0;
    });
    return {
      requestedDistanceAu: parseFloat(choice),
      total: payload.count,
      shown: Math.min(records.length, api.maxShown),
      records: records.slice(0, api.maxShown)
    };
  }

  function classifyAsteroidError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public NASA/JPL API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That close-approach query was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The NASA/JPL API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The NASA/JPL API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The close-approach data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The close-approach data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The asteroid close-approach glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchCloseApproaches(fetch, requestedChoice) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const choice = normalizeDistanceChoice(requestedChoice) || api.defaultDistanceChoice;
    const url = buildCloseApproachUrl(choice);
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
        throw new Error('The close-approach request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The close-approach data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The close-approach data was too large to read safely. Try again later.',
        malformedMessage: 'The close-approach response was malformed.',
        timeoutMessage: 'The close-approach request timed out.',
        streamRequiredMessage: 'The close-approach data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The close-approach response was malformed.');
      }
      return parseCloseApproaches(payload, choice);
    } catch (error) {
      const friendly = classifyAsteroidError(error);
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
