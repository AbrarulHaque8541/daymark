(function (root) {
  'use strict';

  // Keyless next-race glance card for the Daymark web prototype, powered
  // by the public Ergast-compatible F1 API mirror at api.jolpi.ca (no API
  // key, no account, no maintainer backend). Stateless like every other
  // glance card: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. The URL is fully pinned — no free text ever reaches
  // the endpoint; the next race is chosen locally from the validated
  // season calendar and the caller's today date.

  const ENDPOINT = 'https://api.jolpi.ca/ergast/f1/current.json?limit=40';

  const api = {
    mechanism: 'bounded fetch',
    endpoint: ENDPOINT,
    docUrl: 'https://api.jolpi.ca/ergast/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxRaces: 40,
    maxNameChars: 80,
    maxPlaceChars: 60,
    buildsSeasonUrl: buildSeasonUrl,
    parsesCalendar: parseCalendar,
    picksNextRace: pickNextRace,
    describesRace: describeRace,
    classifiesError: classifyRaceError,
    fetchesNextRace: fetchNextRace
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkRace = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9) return true;
    }
    return false;
  }

  function parseCleanText(value, maxChars) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (trimmed.length < 1 || trimmed.length > maxChars) return null;
    if (hasBadControlChars(trimmed)) return null;
    return trimmed;
  }

  function parseDateOnly(value) {
    // Strict YYYY-MM-DD; each part is range-checked by character, not by
    // a Date object, so a hostile string can never shift the pick.
    if (typeof value !== 'string') return null;
    if (value.length !== 10) return null;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return null;
    for (let i = 0; i < value.length; i += 1) {
      if (i === 4 || i === 7) continue;
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return null;
    }
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    if (year < 2000 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > 31) return null;
    return value;
  }

  function parseTimeUtc(value) {
    // Optional HH:MM:SSZ exactly as the Ergast API writes it.
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') return null;
    if (!/^[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z$/.test(value)) return null;
    const hours = Number(value.slice(0, 2));
    const minutes = Number(value.slice(3, 5));
    const seconds = Number(value.slice(6, 8));
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
    return value;
  }

  // The URL is fully pinned: the fixed current-season calendar with a
  // bounded limit. Nothing else exists to send.
  function buildSeasonUrl() {
    return ENDPOINT;
  }

  // A healthy Ergast answer is
  // { MRData: { series: 'f1', total, RaceTable: { season, Races: [...] } } }
  // with every race carrying season/round/url/raceName/Circuit/Location
  // and a strict calendar date. Any dirty field rejects the whole
  // payload fail-closed rather than rendering a partial lie.
  function parseCalendar(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The race response was malformed.');
    }
    const data = payload.MRData;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('The race response was malformed.');
    }
    if (data.series !== 'f1') {
      throw new Error('The race response was malformed.');
    }
    const table = data.RaceTable;
    if (!table || typeof table !== 'object' || Array.isArray(table)) {
      throw new Error('The race response was malformed.');
    }
    const season = parseDateOnly(table.season + '-01-01') === null ? null : String(table.season);
    if (season === null || !/^[0-9]{4}$/.test(season)) {
      throw new Error('The race response was malformed.');
    }
    const races = table.Races;
    if (!Array.isArray(races) || races.length < 1 || races.length > api.maxRaces) {
      throw new Error('The race calendar was empty or malformed.');
    }
    const parsed = [];
    for (let i = 0; i < races.length; i += 1) {
      parsed.push(parseRace(races[i], season, i));
    }
    for (let i = 1; i < parsed.length; i += 1) {
      if (parsed[i - 1].raceDate > parsed[i].raceDate) {
        throw new Error('The race calendar was not in date order.');
      }
    }
    return { season: season, races: parsed };
  }

  function parseRace(raw, season, index) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('The race calendar was malformed.');
    }
    if (raw.season !== season) {
      throw new Error('The race calendar was malformed.');
    }
    const roundText = typeof raw.round === 'string' ? raw.round : null;
    if (roundText === null || !/^[0-9]{1,2}$/.test(roundText)) {
      throw new Error('The race calendar was malformed.');
    }
    const url = typeof raw.url === 'string' && raw.url.indexOf('https://en.wikipedia.org/wiki/') === 0
      && raw.url.length <= 300 ? raw.url : null;
    if (url === null) {
      throw new Error('The race calendar was malformed.');
    }
    const raceName = parseCleanText(raw.raceName, api.maxNameChars);
    if (raceName === null) {
      throw new Error('The race calendar was malformed.');
    }
    const circuitRaw = raw.Circuit;
    if (!circuitRaw || typeof circuitRaw !== 'object' || Array.isArray(circuitRaw)) {
      throw new Error('The race calendar was malformed.');
    }
    const circuitName = parseCleanText(circuitRaw.circuitName, api.maxNameChars);
    if (circuitName === null) {
      throw new Error('The race calendar was malformed.');
    }
    const locationRaw = circuitRaw.Location;
    if (!locationRaw || typeof locationRaw !== 'object' || Array.isArray(locationRaw)) {
      throw new Error('The race calendar was malformed.');
    }
    const locality = parseCleanText(locationRaw.locality, api.maxPlaceChars);
    const country = parseCleanText(locationRaw.country, api.maxPlaceChars);
    if (locality === null || country === null) {
      throw new Error('The race calendar was malformed.');
    }
    const raceDate = parseDateOnly(raw.date);
    if (raceDate === null) {
      throw new Error('The race calendar was malformed.');
    }
    const raceTime = parseTimeUtc(raw.time);
    if (raceTime === null && raw.time !== null && raw.time !== undefined) {
      throw new Error('The race calendar was malformed.');
    }
    const qualifying = parseSession(raw.Qualifying);
    const sprint = parseSession(raw.Sprint);
    return {
      season: season,
      round: Number(roundText),
      url: url,
      raceName: raceName,
      circuitName: circuitName,
      locality: locality,
      country: country,
      raceDate: raceDate,
      raceTime: raceTime,
      qualifying: qualifying,
      sprint: sprint
    };
  }

  function parseSession(raw) {
    if (raw === null || raw === undefined) return null;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const date = parseDateOnly(raw.date);
    if (date === null) return null;
    const time = parseTimeUtc(raw.time);
    return { date: date, time: time };
  }

  // The next race is picked locally: the first calendar race whose date
  // is on or after todayIso. An empty pick is an honest "season is
  // complete" answer, never a fabricated race.
  function pickNextRace(calendar, todayIso) {
    if (!calendar || !Array.isArray(calendar.races)) {
      throw new Error('The race calendar was malformed.');
    }
    const today = parseDateOnly(todayIso);
    if (today === null) {
      throw new Error('The local date was malformed.');
    }
    for (let i = 0; i < calendar.races.length; i += 1) {
      if (calendar.races[i].raceDate >= today) {
        return { race: calendar.races[i], seasonComplete: false, pastCount: i };
      }
    }
    return { race: null, seasonComplete: true, pastCount: calendar.races.length };
  }

  function describeTime(session) {
    if (!session) return null;
    return session.time === null ? session.date : session.date + ' ' + session.time;
  }

  function describeRace(race) {
    if (!race) return [];
    const lines = [];
    lines.push(race.raceName + ' (round ' + String(race.round) + ')');
    lines.push(race.circuitName + ', ' + race.locality + ', ' + race.country);
    lines.push('Race: ' + describeTime({ date: race.raceDate, time: race.raceTime }) + ' UTC');
    const qualifying = describeTime(race.qualifying);
    if (qualifying !== null) lines.push('Qualifying: ' + qualifying + ' UTC');
    const sprint = describeTime(race.sprint);
    if (sprint !== null) lines.push('Sprint: ' + sprint + ' UTC');
    return lines;
  }

  function classifyRaceError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public race API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The race calendar was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The race API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The race API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The race calendar was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('calendar was') !== -1) {
      return 'The race calendar could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The race card is unavailable in this environment.';
    }
    return null;
  }

  async function readCalendar(fetchImpl, url) {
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
      response = await fetchImpl(url, init);
      if (!response || typeof response !== 'object') {
        throw new Error('The race request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The race calendar could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The race calendar was too large to read safely. Try again later.',
        malformedMessage: 'The race response was malformed.',
        timeoutMessage: 'The race request timed out.',
        streamRequiredMessage: 'The race calendar could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The race response was malformed.');
      }
      return payload;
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

  // One pinned, bounded request per refresh: the fixed season calendar,
  // then a local next-race pick against the caller's today date.
  async function fetchNextRace(fetchImpl, todayIso) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch is unavailable in this environment.');
    const payload = await readCalendar(fetchImpl, buildSeasonUrl());
    const calendar = parseCalendar(payload);
    return pickNextRace(calendar, todayIso);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
