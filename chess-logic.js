(function (root) {
  'use strict';

  // Keyless daily chess puzzle glance card for the web prototype, powered by
  // the public Lichess puzzle API (lichess.org, no API key, no account, no
  // maintainer backend). Mirrors postal-logic.js: pure functions, no DOM, no
  // storage. The request is HTTPS-only, timeout-guarded and read through the
  // shared bounded response reader. Nothing is saved on this device and there
  // is no polling: the card only asks the network when the user taps Load.
  // The verified solution moves are validated but never returned for display,
  // so the card never spoils the puzzle.

  const responseBodyApi = root.DaymarkResponseBody
    || (typeof require === 'function' ? require('./response-body-logic.js') : null);

  const CHESS_ENDPOINT = 'https://lichess.org/api/puzzle/daily';
  const TRAINING_BASE = 'https://lichess.org/training/';
  const DEFAULT_TIMEOUT_MS = 10000;
  const MAX_JSON_BYTES = 256 * 1024;
  const MAX_JSON_CHARS = MAX_JSON_BYTES;
  const MAX_GAME_ID_CHARS = 12;
  const MAX_FEN_CHARS = 100;
  const MAX_RATING = 5000;
  const MAX_SOLUTION_MOVES = 20;
  const MAX_THEMES = 16;
  const MAX_THEME_CHARS = 40;
  const MAX_PERF_CHARS = 40;
  const MAX_CLOCK_CHARS = 10;
  const MAX_LINK_CHARS = 300;

  function hasControlCharacter(value) {
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      if (code < 32 || code === 127) return true;
    }
    return false;
  }

  function capText(value, cap) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || hasControlCharacter(trimmed)) return null;
    if (trimmed.length <= cap) return { text: trimmed, truncated: false };
    return { text: trimmed.slice(0, cap), truncated: true };
  }

  function readOptionalText(value, cap) {
    if (value === null || value === undefined) return null;
    const capped = capText(value, cap);
    return capped ? capped.text : null;
  }

  function isValidGameId(value) {
    if (typeof value !== 'string' || hasControlCharacter(value)) return false;
    const trimmed = value.trim();
    if (trimmed.length < 4 || trimmed.length > MAX_GAME_ID_CHARS) return false;
    return /^[A-Za-z0-9]+$/.test(trimmed);
  }

  function isValidPuzzleId(value) {
    if (typeof value !== 'string' || hasControlCharacter(value)) return false;
    const trimmed = value.trim();
    if (trimmed.length < 3 || trimmed.length > MAX_GAME_ID_CHARS) return false;
    return /^[A-Za-z0-9]+$/.test(trimmed);
  }

  function isValidFen(value) {
    if (typeof value !== 'string' || hasControlCharacter(value)) return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > MAX_FEN_CHARS) return false;
    const fields = trimmed.split(' ');
    if (fields.length !== 6) return false;
    if (!/^[pnbrqkPNBRQK1-8/]+$/.test(fields[0])) return false;
    if (!/[pnbrqkPNBRQK]/.test(fields[0])) return false;
    if (['w', 'b'].indexOf(fields[1]) === -1) return false;
    return true;
  }

  function isValidUciMove(value) {
    if (typeof value !== 'string') return false;
    return /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(value);
  }

  function isValidTheme(value) {
    if (typeof value !== 'string' || hasControlCharacter(value)) return false;
    if (value.length < 2 || value.length > MAX_THEME_CHARS) return false;
    return /^[a-zA-Z0-9]+$/.test(value);
  }

  // Lichess wraps a daily puzzle in a { game, puzzle } envelope; both halves
  // must be present and clean or the whole payload is rejected.
  function parseChess(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The chess puzzle response is malformed.');
    }
    if (!payload.game || typeof payload.game !== 'object' || Array.isArray(payload.game)) {
      throw new Error('The chess puzzle response is malformed.');
    }
    if (!payload.puzzle || typeof payload.puzzle !== 'object' || Array.isArray(payload.puzzle)) {
      throw new Error('The chess puzzle response is malformed.');
    }
    const game = payload.game;
    const puzzle = payload.puzzle;
    if (!isValidGameId(game.id)) {
      throw new Error('The chess puzzle response is malformed.');
    }
    if (!isValidPuzzleId(puzzle.id)) {
      throw new Error('The chess puzzle response is malformed.');
    }
    if (!isValidFen(puzzle.fen)) {
      throw new Error('The chess puzzle response is malformed.');
    }
    if (typeof puzzle.rating !== 'number' || !Number.isFinite(puzzle.rating)
      || puzzle.rating < 0 || puzzle.rating > MAX_RATING) {
      throw new Error('The chess puzzle response is malformed.');
    }
    if (typeof puzzle.plays !== 'number' || !Number.isFinite(puzzle.plays)
      || puzzle.plays < 0 || Math.floor(puzzle.plays) !== puzzle.plays) {
      throw new Error('The chess puzzle response is malformed.');
    }
    if (!Array.isArray(puzzle.solution) || puzzle.solution.length < 2
      || puzzle.solution.length > MAX_SOLUTION_MOVES) {
      throw new Error('The chess puzzle response is malformed.');
    }
    for (let index = 0; index < puzzle.solution.length; index += 1) {
      if (!isValidUciMove(puzzle.solution[index])) {
        throw new Error('The chess puzzle response is malformed.');
      }
    }
    let themes = [];
    if (puzzle.themes !== undefined && puzzle.themes !== null) {
      if (!Array.isArray(puzzle.themes) || puzzle.themes.length > MAX_THEMES) {
        throw new Error('The chess puzzle response is malformed.');
      }
      for (let index = 0; index < puzzle.themes.length; index += 1) {
        if (!isValidTheme(puzzle.themes[index])) {
          throw new Error('The chess puzzle response is malformed.');
        }
      }
      themes = puzzle.themes.slice();
    }
    const perfName = game.perf && typeof game.perf === 'object' && !Array.isArray(game.perf)
      ? readOptionalText(game.perf.name, MAX_PERF_CHARS) : null;
    const clock = readOptionalText(game.clock, MAX_CLOCK_CHARS);
    const lastMove = puzzle.lastMove === undefined || puzzle.lastMove === null
      ? null
      : (isValidUciMove(puzzle.lastMove) ? puzzle.lastMove : null);
    const link = TRAINING_BASE + puzzle.id;
    if (!link || link.length > MAX_LINK_CHARS) {
      throw new Error('The chess puzzle response is malformed.');
    }
    return {
      puzzleId: puzzle.id,
      gameId: game.id,
      fen: puzzle.fen.trim(),
      rating: puzzle.rating,
      plays: puzzle.plays,
      themes: themes,
      lastMove: lastMove,
      perfName: perfName,
      clock: clock,
      link: link
    };
  }

  function classifyChessError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 404') !== -1 || message.indexOf('HTTP 410') !== -1) {
      return 'No daily puzzle is available right now. Try again later.';
    }
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public chess service limited this request. Wait a few minutes and try again.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The chess service rejected the request (' + message + '). Try again in a moment.';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The chess service had a server problem (' + message + '). Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The chess response was too large to read safely. Try again in a moment.';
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
          reject(new Error('The chess request timed out.'));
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
        tooLargeMessage: 'The chess response was too large to read safely.',
        malformedMessage: 'The chess response was malformed.',
        streamRequiredMessage: 'This browser cannot read chess responses with the required size limit.',
        timeoutMessage: 'The chess request timed out.',
        controller: controller,
        isTimedOut: () => timedOut,
        onReader: (reader) => { activeReader = reader; }
      });
      if (timedOut) throw new Error('The chess request timed out.');
      try {
        return JSON.parse(text);
      } catch (error) {
        throw new Error('The chess response was malformed.');
      }
    })();
    try {
      return timeout ? await Promise.race([request, timeout]) : await request;
    } finally {
      if (timer !== null && typeof root.clearTimeout === 'function') root.clearTimeout(timer);
    }
  }

  async function fetchChess(fetchImpl, options) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable');
    const opts = options || {};
    const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : DEFAULT_TIMEOUT_MS;
    const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
    const payload = await fetchJson(CHESS_ENDPOINT, fetchImpl, timeoutMs);
    const parsed = parseChess(payload);
    return {
      version: 1,
      puzzleId: parsed.puzzleId,
      gameId: parsed.gameId,
      fen: parsed.fen,
      rating: parsed.rating,
      plays: parsed.plays,
      themes: parsed.themes,
      lastMove: parsed.lastMove,
      perfName: parsed.perfName,
      clock: parsed.clock,
      link: parsed.link,
      fetchedAt: now()
    };
  }

  const api = {
    isValidGameId, isValidPuzzleId, isValidFen, isValidUciMove, isValidTheme,
    parseChess, classifyChessError, fetchJson, fetchChess, capText,
    CHESS_ENDPOINT, TRAINING_BASE, MAX_JSON_BYTES, MAX_JSON_CHARS, DEFAULT_TIMEOUT_MS,
    MAX_FEN_CHARS, MAX_RATING, MAX_SOLUTION_MOVES, MAX_THEMES, MAX_THEME_CHARS, MAX_LINK_CHARS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DaymarkChess = api;
})(globalThis);
