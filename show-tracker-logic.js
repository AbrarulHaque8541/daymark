(function (root) {
  'use strict';

  // Keyless show-tracker glance card for the Daymark web prototype, powered by
  // the public TVmaze open API (https://www.tvmaze.com, no API key, no account,
  // no maintainer backend). Stateless like meal-logic.js: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. One lookup returns a
  // show's clean name, status, language, a few genres, an HTML-free summary
  // excerpt, an HTTPS show-page link, and the next scheduled episode when
  // the API has one. Everything the API returns is validated fail-closed.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://api.tvmaze.com/singlesearch/shows?embed=nextepisode&q=',
    maxPayloadBytes: 256 * 1024,
    maxQueryChars: 80,
    maxNameChars: 120,
    maxStatusChars: 40,
    maxLanguageChars: 40,
    maxGenreChars: 40,
    maxGenres: 3,
    maxSummaryChars: 400,
    maxLinkChars: 300,
    maxEpisodeNameChars: 120,
    maxEpisodeWhenChars: 40,
    linkPrefix: 'https://www.tvmaze.com/shows/',
    buildsShowUrl: buildShowUrl,
    buildsRequestInit: buildRequestInit,
    normalizesQuery: normalizeShowQuery,
    parsesShow: parseShow,
    classifiesError: classifyShowError,
    fetchesShow: fetchShow,
    picksRandomShowName: pickRandomShowName
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkShowTracker = api;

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

  function isSpaceCode(code) {
    return code === 32 || (code >= 9 && code <= 13);
  }

  // Collapse every run of whitespace to single spaces, without regexes.
  function squashWhitespace(text) {
    let out = '';
    let pendingSpace = false;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (isSpaceCode(code)) { pendingSpace = true; continue; }
      if (pendingSpace && out) out += ' ';
      pendingSpace = false;
      out += text.charAt(i);
    }
    return out;
  }

  // Strip markup tags with a plain character loop, never a regex, so the
  // parser cannot be confused by crafted tag-like text.
  function stripMarkup(html) {
    if (typeof html !== 'string') return '';
    let out = '';
    let inTag = false;
    for (let i = 0; i < html.length; i += 1) {
      const ch = html.charAt(i);
      if (ch === '<') { inTag = true; continue; }
      if (ch === '>') { inTag = false; continue; }
      if (!inTag) out += ch;
    }
    return out;
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  function cleanOptionalText(value, maxChars) {
    if (value === null || value === undefined) return { text: '', truncated: false };
    if (typeof value !== 'string') return { text: '', truncated: false };
    const trimmed = value.trim();
    if (!trimmed) return { text: '', truncated: false };
    if (hasBadControlChars(trimmed)) return { text: '', truncated: false };
    return truncateText(trimmed, maxChars);
  }

  // Fail-closed query normalization: reject anything that is not a clean,
  // short, human-typed show name. The endpoint ignores junk silently, so
  // the client must reject it here instead.
  function normalizeShowQuery(input) {
    if (typeof input !== 'string') {
      throw new Error('Type a show name first.');
    }
    const cleaned = squashWhitespace(input);
    if (!cleaned) throw new Error('Type a show name first.');
    if (cleaned.length > api.maxQueryChars) {
      throw new Error('Keep the show name under ' + api.maxQueryChars + ' characters.');
    }
    if (hasBadControlChars(cleaned)) {
      throw new Error('That show name has characters this card cannot use.');
    }
    return cleaned;
  }

  function isPositiveInt(value, max) {
    return typeof value === 'number' && isFinite(value) &&
      Math.floor(value) === value && value >= 1 && value <= max;
  }

  // TVmaze /singlesearch embeds the next episode as _embedded.nextepisode.
  // The parser is fail-closed: a non-object payload, a dirty or missing
  // name, or a present-but-dirty next-episode block is rejected. The API
  // returns raw HTML in summary, so tags are stripped before the excerpt
  // is capped. A missing next episode is normal (ended shows) and simply
  // yields nextEpisode: null.
  function parseShow(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The show response was malformed.');
    }
    const rawName = payload.name;
    if (typeof rawName !== 'string' || !rawName.trim() || hasBadControlChars(rawName)) {
      throw new Error('The show response was malformed.');
    }
    const name = truncateText(rawName.trim(), api.maxNameChars);
    if (!name.text) throw new Error('The show response was malformed.');

    const status = cleanOptionalText(payload.status, api.maxStatusChars);
    const language = cleanOptionalText(payload.language, api.maxLanguageChars);

    const genres = [];
    if (Array.isArray(payload.genres)) {
      for (let i = 0; i < payload.genres.length && genres.length < api.maxGenres; i += 1) {
        const genre = cleanOptionalText(payload.genres[i], api.maxGenreChars);
        if (genre.text) genres.push(genre.text);
      }
    }

    let summary = { text: '', truncated: false };
    if (typeof payload.summary === 'string' && payload.summary.trim()) {
      const stripped = squashWhitespace(stripMarkup(payload.summary)).trim();
      if (stripped && !hasBadControlChars(stripped)) {
        summary = truncateText(stripped, api.maxSummaryChars);
      }
    }

    let link = '';
    const rawLink = payload.url;
    if (typeof rawLink === 'string' && rawLink.indexOf(api.linkPrefix) === 0) {
      const cleanedLink = truncateText(rawLink.trim(), api.maxLinkChars);
      if (cleanedLink.text && !hasBadControlChars(cleanedLink.text)) link = cleanedLink.text;
    }

    let nextEpisode = null;
    const embedded = payload._embedded;
    if (embedded && embedded.nextepisode !== null && embedded.nextepisode !== undefined) {
      const episode = embedded.nextepisode;
      if (!episode || typeof episode !== 'object' || Array.isArray(episode)) {
        throw new Error('The show response was malformed.');
      }
      if (!isPositiveInt(episode.season, 1000) || !isPositiveInt(episode.number, 10000)) {
        throw new Error('The show response was malformed.');
      }
      const episodeName = cleanOptionalText(episode.name, api.maxEpisodeNameChars);
      const when = cleanOptionalText(episode.airstamp, api.maxEpisodeWhenChars);
      nextEpisode = {
        label: 'S' + episode.season + ' E' + episode.number,
        name: episodeName.text,
        when: when.text
      };
    }

    return {
      name: name.text,
      nameTruncated: name.truncated,
      status: status.text,
      language: language.text,
      genres: genres,
      summary: summary.text,
      summaryTruncated: summary.truncated,
      link: link,
      nextEpisode: nextEpisode
    };
  }

  function classifyShowError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public show API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'No show was found for that name. Check the spelling and try again.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The show API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The show API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The show response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The show response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The show tracker glance is unavailable in this environment.';
    }
    return null;
  }

  function buildShowUrl(query) {
    return api.endpointBase + encodeURIComponent(query);
  }

  // Curated short list of well-known shows for the Random button. Offline,
  // no network, fail-closed if the list is empty (it is not). Names are
  // clean and under the query cap.
  const RANDOM_SHOWS = [
    'Planet Earth',
    'The Office',
    'Breaking Bad',
    'Friends',
    'Game of Thrones',
    'Stranger Things',
    'The Simpsons',
    'Sherlock',
    'Doctor Who',
    'The Crown'
  ];

  function pickRandomShowName() {
    if (!RANDOM_SHOWS.length) throw new Error('No random shows available.');
    const index = Math.floor(Math.random() * RANDOM_SHOWS.length);
    const name = RANDOM_SHOWS[index];
    // Re-normalize to guarantee the same fail-closed rules as typed input.
    return normalizeShowQuery(name);
  }

  async function fetchShow(query, fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const cleaned = normalizeShowQuery(query);
    const url = buildShowUrl(cleaned);
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The show request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The show response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The show response was too large to read safely. Try again later.',
        malformedMessage: 'The show response was malformed.',
        timeoutMessage: 'The show request timed out.',
        streamRequiredMessage: 'The show response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The show response was malformed.');
      }
      const parsed = parseShow(payload);
      parsed.requestedUrl = url;
      return parsed;
    } catch (error) {
      const friendly = classifyShowError(error);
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