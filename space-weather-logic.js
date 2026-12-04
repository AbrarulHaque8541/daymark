(function (root) {
  'use strict';

  // Keyless space-weather glance card for the Daymark web prototype, powered
  // by the public NOAA Space Weather Prediction Center open API
  // (https://www.swpc.noaa.gov, no API key, no account, no maintainer
  // backend). Stateless like show-tracker-logic.js: no DOM, no storage, so
  // it is directly unit-testable. One check reads the latest 3-hourly
  // planetary Kp index estimate and summarizes the geomagnetic band.
  // Everything the API returns is validated fail-closed.

  const api = {
    mechanism: 'bounded fetch',
    endpointUrl: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',
    maxPayloadBytes: 256 * 1024,
    maxEntries: 500,
    maxTimestampChars: 40,
    maxKpTextChars: 8,
    buildsRequestInit: buildRequestInit,
    parsesPlanetaryKp: parsePlanetaryKp,
    describesKpBand: describeKpBand,
    classifiesError: classifyKpError,
    fetchesPlanetaryKp: fetchPlanetaryKp
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkSpaceWeather = api;

  function buildRequestInit() {
    return { cache: 'no-store' };
  }

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  // Kp bands follow the NOAA G-scale boundaries used in public space-weather
  // guidance. Every boundary is inclusive so the table always covers 0..9.
  function describeKpBand(kp) {
    if (typeof kp !== 'number' || !isFinite(kp) || kp < 0 || kp > 9) {
      throw new Error('The space weather response was malformed.');
    }
    if (kp <= 2) return { band: 'Quiet', description: 'Geomagnetic conditions are quiet. No storm expected.' };
    if (kp <= 4) return { band: 'Unsettled', description: 'Conditions are unsettled. Auroras unlikely at mid latitudes.' };
    if (kp <= 5) return { band: 'Active', description: 'Geomagnetic activity is elevated. Auroras possible at high latitudes.' };
    if (kp <= 6) return { band: 'Minor storm (G1)', description: 'A minor geomagnetic storm is in progress. Weak power grid fluctuations possible.' };
    if (kp <= 7) return { band: 'Moderate storm (G2)', description: 'A moderate geomagnetic storm is in progress. Auroras possible further from the poles.' };
    if (kp <= 8) return { band: 'Strong storm (G3)', description: 'A strong geomagnetic storm is in progress. Satellite and navigation errors possible.' };
    return { band: 'Severe to extreme storm (G4-G5)', description: 'A severe or extreme geomagnetic storm is in progress. Widespread system effects possible.' };
  }

  function validateEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('The space weather response was malformed.');
    }
    if (typeof entry.time_tag !== 'string' || !entry.time_tag.trim() || hasBadControlChars(entry.time_tag)) {
      throw new Error('The space weather response was malformed.');
    }
    if (typeof entry.Kp !== 'number' || !isFinite(entry.Kp) || entry.Kp < 0 || entry.Kp > 9) {
      throw new Error('The space weather response was malformed.');
    }
    if (entry.a_running !== null && entry.a_running !== undefined
      && (typeof entry.a_running !== 'number' || !isFinite(entry.a_running) || entry.a_running < 0)) {
      throw new Error('The space weather response was malformed.');
    }
    if (entry.station_count !== null && entry.station_count !== undefined
      && (typeof entry.station_count !== 'number' || !isFinite(entry.station_count)
        || Math.floor(entry.station_count) !== entry.station_count
        || entry.station_count < 0 || entry.station_count > 100)) {
      throw new Error('The space weather response was malformed.');
    }
  }

  // SWPC returns a JSON array of {time_tag, Kp, a_running, station_count}
  // records, oldest first. The parser validates every record fail-closed and
  // keeps the latest one; a dirty array is rejected outright because a
  // silently wrong storm reading would be worse than an honest error.
  function parsePlanetaryKp(payload) {
    if (!Array.isArray(payload) || payload.length === 0) {
      throw new Error('The space weather response was malformed.');
    }
    if (payload.length > api.maxEntries) {
      throw new Error('The space weather response was malformed.');
    }
    for (let i = 0; i < payload.length; i += 1) {
      validateEntry(payload[i]);
    }
    const latest = payload[payload.length - 1];
    const rawTimestamp = typeof latest.time_tag === 'string' ? latest.time_tag.trim() : '';
    if (!rawTimestamp || hasBadControlChars(rawTimestamp)) {
      throw new Error('The space weather response was malformed.');
    }
    const timestamp = truncateText(rawTimestamp, api.maxTimestampChars);
    if (!timestamp.text) throw new Error('The space weather response was malformed.');
    const kp = latest.Kp;
    if (typeof kp !== 'number' || !isFinite(kp) || kp < 0 || kp > 9) {
      throw new Error('The space weather response was malformed.');
    }
    const band = describeKpBand(kp);
    const kpText = truncateText(String(Math.round(kp * 100) / 100), api.maxKpTextChars);
    let aRunning = null;
    if (latest.a_running !== null && latest.a_running !== undefined) {
      if (typeof latest.a_running !== 'number' || !isFinite(latest.a_running) || latest.a_running < 0) {
        throw new Error('The space weather response was malformed.');
      }
      aRunning = latest.a_running;
    }
    let stationCount = null;
    if (latest.station_count !== null && latest.station_count !== undefined) {
      if (typeof latest.station_count !== 'number' || !isFinite(latest.station_count)
        || Math.floor(latest.station_count) !== latest.station_count
        || latest.station_count < 0 || latest.station_count > 100) {
        throw new Error('The space weather response was malformed.');
      }
      stationCount = latest.station_count;
    }
    return {
      kp: kp,
      kpText: kpText.text,
      timestamp: timestamp.text,
      timestampTruncated: timestamp.truncated,
      band: band.band,
      description: band.description,
      aRunning: aRunning,
      stationCount: stationCount
    };
  }

  function classifyKpError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public space weather API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The space weather API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The space weather API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The space weather response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The space weather response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The space weather glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchPlanetaryKp(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = api.endpointUrl;
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The space weather request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The space weather response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The space weather response was too large to read safely. Try again later.',
        malformedMessage: 'The space weather response was malformed.',
        timeoutMessage: 'The space weather request timed out.',
        streamRequiredMessage: 'The space weather response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The space weather response was malformed.');
      }
      const parsed = parsePlanetaryKp(payload);
      parsed.requestedUrl = url;
      return parsed;
    } catch (error) {
      const friendly = classifyKpError(error);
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
