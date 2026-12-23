(function (root) {
  'use strict';

  // Keyless Bundesliga matchday scoreboard glance card for the Daymark web
  // prototype, powered by the free public OpenLigaDB API
  // (api.openligadb.de: no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. There is NO user text input
  // at all: the request URL is a single pinned constant, so nothing
  // user-supplied can ever reach the endpoint. The parser is fail-closed
  // on the required core (match id, strict UTC timestamp, both clean team
  // names, finished flag) while dirty optional fields (short names, group
  // label, goals, results) degrade to null instead of rejecting the whole
  // matchday. Team crest images are deliberately NOT rendered because the
  // API serves them from third-party hosts. Nothing is ever persisted on
  // the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.openligadb.de/getmatchdata/bl1',
    sourcePageUrl: 'https://api.openligadb.de/index.html',
    maxMatches: 64,
    maxTeamNameChars: 80,
    maxShortNameChars: 40,
    maxGroupChars: 60,
    maxGoalScorerChars: 80,
    maxGoalsPerMatch: 20,
    maxResultsPerMatch: 4,
    maxRendered: 9,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    parsesMatches: parsesMatches,
    sortsMatches: sortsMatches,
    classifiesError: classifyError,
    fetchesMatchday: fetchMatchday
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkBundesliga = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  function isIntInRange(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= min && value <= max;
  }

  function isTwoDigits(value, index) {
    const a = value.charCodeAt(index);
    const b = value.charCodeAt(index + 1);
    return a >= 48 && a <= 57 && b >= 48 && b <= 57;
  }

  function digitPair(value, index) {
    return (value.charCodeAt(index) - 48) * 10 + (value.charCodeAt(index + 1) - 48);
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function daysInMonth(year, month) {
    const table = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month === 2 && isLeapYear(year)) return 29;
    return table[month - 1];
  }

  // Strict 'YYYY-MM-DDTHH:MM:SSZ' with real-calendar validation.
  function isStrictUtcTimestamp(value) {
    if (typeof value !== 'string' || value.length !== 20) return false;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return false;
    if (value.charAt(10) !== 'T' || value.charAt(13) !== ':') return false;
    if (value.charAt(16) !== ':' || value.charAt(19) !== 'Z') return false;
    if (!isTwoDigits(value, 0) || !isTwoDigits(value, 5) || !isTwoDigits(value, 8)) return false;
    if (!isTwoDigits(value, 11) || !isTwoDigits(value, 14) || !isTwoDigits(value, 17)) return false;
    const year = digitPair(value, 0) * 100 + digitPair(value, 2);
    const month = digitPair(value, 5);
    const day = digitPair(value, 8);
    const hour = digitPair(value, 11);
    const minute = digitPair(value, 14);
    const second = digitPair(value, 17);
    if (year < 2000 || year > 2100) return false;
    if (month < 1 || month > 12) return false;
    if (day < 1 || day > daysInMonth(year, month)) return false;
    if (hour > 23 || minute > 59 || second > 59) return false;
    return true;
  }

  function parsesTeam(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const teamId = value.teamId;
    if (!isIntInRange(teamId, 1, 1000000000)) return null;
    const teamName = cleanBounded(value.teamName, api.maxTeamNameChars);
    if (teamName === null) return null;
    let shortName = null;
    if (value.shortName !== null && value.shortName !== undefined) {
      shortName = cleanBounded(value.shortName, api.maxShortNameChars);
    }
    return { id: teamId, name: teamName, shortName: shortName };
  }

  function parsesResult(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!isIntInRange(value.resultTypeID, 1, 3)) return null;
    if (!isIntInRange(value.pointsTeam1, 0, 99)) return null;
    if (!isIntInRange(value.pointsTeam2, 0, 99)) return null;
    const name = cleanBounded(value.resultName, api.maxGroupChars);
    return {
      typeId: value.resultTypeID,
      pointsTeam1: value.pointsTeam1,
      pointsTeam2: value.pointsTeam2,
      name: name
    };
  }

  function cleanResults(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > api.maxResultsPerMatch) return null;
    const clean = [];
    for (let i = 0; i < value.length; i += 1) {
      const parsed = parsesResult(value[i]);
      if (parsed === null) return null;
      clean.push(parsed);
    }
    return clean;
  }

  function cleanGoal(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!isIntInRange(value.goalID, 1, 1000000000)) return null;
    if (!isIntInRange(value.scoreTeam1, 0, 99)) return null;
    if (!isIntInRange(value.scoreTeam2, 0, 99)) return null;
    if (!isIntInRange(value.matchMinute, 1, 130)) return null;
    const scorer = cleanBounded(value.goalGetterName, api.maxGoalScorerChars);
    if (scorer === null) return null;
    if (typeof value.isPenalty !== 'boolean' || typeof value.isOwnGoal !== 'boolean') return null;
    if (typeof value.isOvertime !== 'boolean') return null;
    return {
      scorer: scorer,
      minute: value.matchMinute,
      scoreTeam1: value.scoreTeam1,
      scoreTeam2: value.scoreTeam2,
      penalty: value.isPenalty,
      ownGoal: value.isOwnGoal,
      overtime: value.isOvertime
    };
  }

  function cleanGoals(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > api.maxGoalsPerMatch) return null;
    const clean = [];
    for (let i = 0; i < value.length; i += 1) {
      const parsed = cleanGoal(value[i]);
      if (parsed === null) return null;
      clean.push(parsed);
    }
    return clean;
  }

  function finalScore(results) {
    if (results === null) return null;
    for (let i = 0; i < results.length; i += 1) {
      if (results[i].typeId === 2) {
        return {
          pointsTeam1: results[i].pointsTeam1,
          pointsTeam2: results[i].pointsTeam2
        };
      }
    }
    return null;
  }

  function parsesMatch(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const matchId = value.matchID;
    if (!isIntInRange(matchId, 1, 1000000000)) return null;
    const timestamp = value.matchDateTimeUTC;
    if (!isStrictUtcTimestamp(timestamp)) return null;
    if (value.leagueShortcut !== 'bl1') return null;
    if (!isIntInRange(value.leagueSeason, 2000, 2100)) return null;
    if (typeof value.matchIsFinished !== 'boolean') return null;
    const team1 = parsesTeam(value.team1);
    if (team1 === null) return null;
    const team2 = parsesTeam(value.team2);
    if (team2 === null) return null;
    let group = null;
    if (value.group && typeof value.group === 'object' && !Array.isArray(value.group)) {
      group = cleanBounded(value.group.groupName, api.maxGroupChars);
    }
    let results = null;
    if (value.matchResults !== null && value.matchResults !== undefined) {
      results = cleanResults(value.matchResults);
    }
    let goals = null;
    if (value.goals !== null && value.goals !== undefined) {
      goals = cleanGoals(value.goals);
    }
    return {
      id: matchId,
      timestamp: timestamp,
      season: value.leagueSeason,
      finished: value.matchIsFinished,
      team1: team1,
      team2: team2,
      group: group,
      results: results,
      goals: goals,
      finalScore: finalScore(results)
    };
  }

  function parsesMatches(payload) {
    if (!Array.isArray(payload) || payload.length > api.maxMatches) {
      throw new Error('The Bundesliga matchday response was malformed.');
    }
    const clean = [];
    let dropped = 0;
    for (let i = 0; i < payload.length; i += 1) {
      const parsed = parsesMatch(payload[i]);
      if (parsed === null) {
        dropped += 1;
        continue;
      }
      clean.push(parsed);
    }
    if (payload.length > 0 && clean.length < 1) {
      throw new Error('The Bundesliga matchday response was malformed.');
    }
    return { matches: clean, dropped: dropped };
  }

  function sortsMatches(matches) {
    if (!Array.isArray(matches)) {
      throw new Error('The Bundesliga matchday response was malformed.');
    }
    return matches.slice().sort(function (a, b) {
      if (a.timestamp < b.timestamp) return -1;
      if (a.timestamp > b.timestamp) return 1;
      return a.id - b.id;
    });
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Bundesliga API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Bundesliga API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Bundesliga API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Bundesliga data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Bundesliga data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Bundesliga card is unavailable in this environment.';
    }
    return null;
  }

  function readResponseBounded(response) {
    const responseBodyModule = (typeof require === 'function')
      ? require('./response-body-logic.js')
      : (root.DaymarkResponseBody || null);
    const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
      ? responseBodyModule.readBoundedText
      : null;
    if (!readBoundedText) throw new Error('The Bundesliga data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The Bundesliga data was too large to read safely. Try again later.',
      malformedMessage: 'The Bundesliga response was malformed.',
      timeoutMessage: 'The Bundesliga request timed out.',
      streamRequiredMessage: 'The Bundesliga data could not be read.'
    });
  }

  async function fetchJson(url, fetchImpl, controller) {
    const init = {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { 'Accept': 'application/json' }
    };
    if (controller) init.signal = controller.signal;
    const response = await fetchImpl(url, init);
    if (!response || typeof response !== 'object') {
      throw new Error('The Bundesliga request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The Bundesliga response was malformed.');
    }
  }

  function cancelResponse(response) {
    if (response && response.body && typeof response.body.cancel === 'function') {
      try {
        const cancellation = response.body.cancel();
        if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
      } catch (error) {
        // the caller already has its answer; the stream cleanup is best-effort
      }
    }
  }

  async function fetchMatchday(fetchImpl) {
    if (typeof fetchImpl !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    let controller = null;
    let timer = null;
    if (typeof root.AbortController === 'function') {
      controller = new root.AbortController();
      timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
    }
    try {
      const url = api.endpoint;
      if (url !== api.endpoint || url.lastIndexOf('https://', 0) !== 0) {
        throw new Error('The Bundesliga response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      const parsed = parsesMatches(result.payload);
      cancelResponse(result.response);
      const ordered = sortsMatches(parsed.matches);
      const shown = ordered.slice(0, api.maxRendered);
      return {
        season: shown.length > 0 ? shown[0].season : null,
        matchday: shown.length > 0 ? shown[0].group : null,
        total: parsed.matches.length,
        dropped: parsed.dropped,
        omitted: Math.max(0, ordered.length - shown.length),
        shown: shown,
        sourceUrl: api.sourcePageUrl
      };
    } catch (error) {
      const friendly = classifyError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (controller && typeof root.clearTimeout === 'function') {
        try { root.clearTimeout(timer); } catch (cleanupError) { /* best effort */ }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
