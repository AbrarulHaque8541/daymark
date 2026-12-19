(function (root) {
  'use strict';

  // Keyless NHL scoreboard glance card for the Daymark web prototype,
  // powered by the free public NHL stats API at api-web.nhle.com (no API
  // key, no account, no maintainer backend). Stateless like every other
  // glance card: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. There is NO user text input at all: the request URL is
  // a pinned constant (https://api-web.nhle.com/v1/score/now), so nothing
  // user-supplied can ever reach the endpoint. The parser is fail-closed
  // on the envelope (current date REQUIRED) and drops any game whose
  // required core is dirty, counting it honestly, while degrading dirty
  // optional fields to null instead of rejecting the whole scoreboard.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api-web.nhle.com',
    scoreboardPath: '/v1/score/now',
    gameCenterBaseUrl: 'https://www.nhl.com',
    logoUrlPrefix: 'https://assets.nhle.com/logos/',
    sourcePageUrl: 'https://www.nhl.com/scores',
    stateLabels: {
      FUT: 'Scheduled',
      PRE: 'Pre-game',
      LIVE: 'Live',
      CRIT: 'Live',
      OVER: 'Final',
      OFF: 'Final',
      FINAL: 'Final'
    },
    maxGames: 32,
    maxShownGames: 12,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    buildsScoreboardUrl: buildsScoreboardUrl,
    parsesScoreboard: parsesScoreboard,
    classifiesError: classifyScoreboardError,
    fetchesScoreboard: fetchScoreboard
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkNhl = api;

  function isAcceptableInt(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value || value < min || value > max) return false;
    return true;
  }

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    return value;
  }

  function isStrictDate(value) {
    if (typeof value !== 'string' || value.length !== 10) return false;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return false;
    for (let i = 0; i < value.length; i += 1) {
      if (i === 4 || i === 7) continue;
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    const month = parseInt(value.slice(5, 7), 10);
    const day = parseInt(value.slice(8, 10), 10);
    if (month < 1 || month > 12) return false;
    if (day < 1 || day > 31) return false;
    if ((month === 4 || month === 6 || month === 9 || month === 11) && day > 30) return false;
    if (month === 2 && day > 29) return false;
    return true;
  }

  function isStrictUtcTimestamp(value) {
    if (typeof value !== 'string' || value.length !== 20) return false;
    if (!isStrictDate(value.slice(0, 10))) return false;
    if (value.charAt(10) !== 'T' || value.charAt(19) !== 'Z') return false;
    const hour = parseInt(value.slice(11, 13), 10);
    const minute = parseInt(value.slice(14, 16), 10);
    const second = parseInt(value.slice(17, 19), 10);
    if (value.charAt(13) !== ':' || value.charAt(16) !== ':') return false;
    if (Number.isNaN(hour) || hour > 23) return false;
    if (Number.isNaN(minute) || minute > 59) return false;
    if (Number.isNaN(second) || second > 59) return false;
    return true;
  }

  function isKnownState(value) {
    return typeof value === 'string' && api.stateLabels[value] !== undefined;
  }

  function buildsScoreboardUrl() {
    return api.endpoint + api.scoreboardPath;
  }

  function parseTeam(team) {
    if (!team || typeof team !== 'object' || Array.isArray(team)) return null;
    if (!isAcceptableInt(team.id, 1, 100)) return null;
    const name = team.name && typeof team.name === 'object' && !Array.isArray(team.name)
      ? cleanBounded(team.name.default, 60)
      : null;
    if (name === null) return null;
    const abbrev = cleanBounded(team.abbrev, 3);
    if (abbrev === null || !isUppercaseLetters(abbrev)) return null;
    let score = null;
    if (team.score !== undefined && team.score !== null) {
      if (!isAcceptableInt(team.score, 0, 99)) return null;
      score = team.score;
    }
    let logo = null;
    if (team.logo !== undefined && team.logo !== null) {
      logo = cleanBounded(team.logo, 300);
      if (logo !== null && logo.indexOf(api.logoUrlPrefix) !== 0) logo = null;
    }
    return { id: team.id, name: name, abbrev: abbrev, score: score, logo: logo };
  }

  function isUppercaseLetters(value) {
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 65 || code > 90) return false;
    }
    return true;
  }

  // Parse one game. Returns null (dropped, counted) when any REQUIRED core
  // field is dirty; optional fields degrade to null instead of dropping.
  function parseGameEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    if (!isAcceptableInt(entry.id, 1, 10000000000)) return null;
    if (!isAcceptableInt(entry.season, 10000000, 99999999)) return null;
    if (!isAcceptableInt(entry.gameType, 1, 4)) return null;
    if (!isStrictDate(entry.gameDate)) return null;
    if (!isStrictUtcTimestamp(entry.startTimeUTC)) return null;
    if (!isKnownState(entry.gameState)) return null;
    const awayTeam = parseTeam(entry.awayTeam);
    if (awayTeam === null) return null;
    const homeTeam = parseTeam(entry.homeTeam);
    if (homeTeam === null) return null;

    let venue = null;
    if (entry.venue && typeof entry.venue === 'object' && !Array.isArray(entry.venue)
      && entry.venue.default !== undefined && entry.venue.default !== null) {
      venue = cleanBounded(entry.venue.default, 120);
    }
    let gameCenterLink = null;
    if (typeof entry.gameCenterLink === 'string' && entry.gameCenterLink.length >= 2
      && entry.gameCenterLink.length <= 120 && entry.gameCenterLink.charAt(0) === '/'
      && entry.gameCenterLink.charAt(1) !== '/') {
      gameCenterLink = api.gameCenterBaseUrl + entry.gameCenterLink;
    }
    let period = null;
    if (entry.period !== undefined && entry.period !== null) {
      if (isAcceptableInt(entry.period, 1, 10)) period = entry.period;
    }
    let outcome = null;
    if (entry.gameOutcome && typeof entry.gameOutcome === 'object' && !Array.isArray(entry.gameOutcome)
      && entry.gameOutcome.lastPeriodType !== undefined && entry.gameOutcome.lastPeriodType !== null) {
      outcome = cleanBounded(entry.gameOutcome.lastPeriodType, 4);
      if (outcome !== null && !isUppercaseLetters(outcome)) outcome = null;
    }
    return {
      id: entry.id,
      season: entry.season,
      gameType: entry.gameType,
      gameDate: entry.gameDate,
      startTimeUTC: entry.startTimeUTC,
      gameState: entry.gameState,
      awayTeam: awayTeam,
      homeTeam: homeTeam,
      venue: venue,
      gameCenterLink: gameCenterLink,
      period: period,
      outcome: outcome
    };
  }

  // The api-web.nhle.com /v1/score/now envelope answers with
  // { prevDate, currentDate, nextDate, gameWeek[], games[], ... }. The
  // parser is fail-closed on the envelope: the three dates are REQUIRED
  // strict YYYY-MM-DD strings. games is optional (no games = honest empty
  // scoreboard) and capped at 32; a game whose required core is dirty is
  // DROPPED and counted, and optional per-game fields degrade to null.
  function parsesScoreboard(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The scoreboard response was malformed.');
    }
    if (!isStrictDate(payload.currentDate)) {
      throw new Error('The scoreboard response was malformed.');
    }
    if (payload.prevDate !== undefined && !isStrictDate(payload.prevDate)) {
      throw new Error('The scoreboard response was malformed.');
    }
    if (payload.nextDate !== undefined && !isStrictDate(payload.nextDate)) {
      throw new Error('The scoreboard response was malformed.');
    }
    const rawGames = payload.games === undefined || payload.games === null ? [] : payload.games;
    if (!Array.isArray(rawGames) || rawGames.length > api.maxGames) {
      throw new Error('The scoreboard response was malformed.');
    }
    const games = [];
    let droppedCount = 0;
    for (let i = 0; i < rawGames.length; i += 1) {
      const parsed = parseGameEntry(rawGames[i]);
      if (parsed === null) droppedCount += 1;
      else games.push(parsed);
    }
    games.sort(function (a, b) {
      if (a.startTimeUTC < b.startTimeUTC) return -1;
      if (a.startTimeUTC > b.startTimeUTC) return 1;
      if (a.id < b.id) return -1;
      if (a.id > b.id) return 1;
      return 0;
    });
    const shown = games.slice(0, api.maxShownGames);
    return {
      prevDate: payload.prevDate === undefined ? null : payload.prevDate,
      currentDate: payload.currentDate,
      nextDate: payload.nextDate === undefined ? null : payload.nextDate,
      games: shown,
      shownCount: shown.length,
      totalCleanCount: games.length,
      omittedCount: games.length - shown.length,
      droppedCount: droppedCount
    };
  }

  function classifyScoreboardError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public scoreboard service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The scoreboard service rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The scoreboard service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The scoreboard data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The scoreboard data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The NHL scoreboard glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchScoreboard(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildsScoreboardUrl();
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
        throw new Error('The scoreboard request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The scoreboard data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The scoreboard data was too large to read safely. Try again later.',
        malformedMessage: 'The scoreboard response was malformed.',
        timeoutMessage: 'The scoreboard request timed out.',
        streamRequiredMessage: 'The scoreboard data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The scoreboard response was malformed.');
      }
      return parsesScoreboard(payload);
    } catch (error) {
      const friendly = classifyScoreboardError(error);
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
