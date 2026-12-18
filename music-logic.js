(function (root) {
  'use strict';

  // Keyless album spotlight glance card for the Daymark web prototype,
  // powered by the free public iTunes Search API at itunes.apple.com (no
  // API key, no account, no maintainer backend). Stateless like every
  // other glance card: no DOM, no storage, so it is directly unit-testable
  // and safe to reuse. The only user input is the search text: it is
  // sanitized on-device BEFORE the request and percent-encoded, so the
  // request URL can only ever be the pinned host plus that encoded text.
  // Albums are requested with explicit=No so the family-safe filter is
  // part of the request itself, and every parsed entry is re-checked on
  // device: anything not a clean, non-explicit album is dropped.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://itunes.apple.com/search',
    searchPath: '?term=',
    searchTail: '&entity=album&explicit=No&limit=24',
    linkPrefix: 'https://music.apple.com/',
    artworkPrefix: 'https://is',
    artworkHost: '-ssl.mzstatic.com/image/thumb/',
    sourcePageUrl: 'https://music.apple.com/',
    maxQueryChars: 60,
    maxResults: 24,
    maxShown: 10,
    maxLinkChars: 300,
    maxTitleRawChars: 300,
    maxTitleDisplayChars: 120,
    maxArtistRawChars: 200,
    maxArtistDisplayChars: 80,
    maxGenreChars: 60,
    maxTrackCount: 500,
    maxCollectionId: 1e12,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    sanitizesQuery: sanitizesQuery,
    buildsAlbumSearchUrl: buildsAlbumSearchUrl,
    parsesAlbums: parsesAlbums,
    classifiesError: classifyMusicError,
    fetchesAlbums: fetchAlbums
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMusic = api;

  function hasControlChar(value) {
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return true;
    }
    return false;
  }

  function isAllowedQueryChar(code) {
    const isLower = code >= 97 && code <= 122;
    const isUpper = code >= 65 && code <= 90;
    const isDigit = code >= 48 && code <= 57;
    const isSpace = code === 32;
    const isSafePunct = (code >= 33 && code <= 47) || (code >= 58 && code <= 64)
      || (code >= 91 && code <= 96) || (code >= 123 && code <= 126);
    return isLower || isUpper || isDigit || isSpace || isSafePunct;
  }

  // On-device sanitize BEFORE any fetch. A control character is refused
  // outright (never collapsed); the remaining text is collapsed to single
  // spaces and must be 1..60 chars of letters, digits, spaces and basic
  // punctuation. Anything else is refused, never silently rewritten.
  function sanitizesQuery(value) {
    if (typeof value !== 'string') return null;
    if (hasControlChar(value)) return null;
    const collapsed = value.replace(/\s+/g, ' ').replace(/^ +| +$/g, '');
    if (collapsed.length < 1 || collapsed.length > api.maxQueryChars) return null;
    for (let i = 0; i < collapsed.length; i += 1) {
      if (!isAllowedQueryChar(collapsed.charCodeAt(i))) return null;
    }
    return collapsed;
  }

  function buildsAlbumSearchUrl(sanitizedQuery) {
    if (sanitizedQuery !== sanitizesQuery(sanitizedQuery)) {
      throw new Error('The album search text was not sanitized.');
    }
    return api.endpoint + api.searchPath + encodeURIComponent(sanitizedQuery) + api.searchTail;
  }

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

  function isAcceptableLink(value) {
    if (typeof value !== 'string') return false;
    if (value.indexOf(api.linkPrefix) !== 0) return false;
    if (value.length > api.maxLinkChars) return false;
    return true;
  }

  function isAcceptableArtwork(value) {
    if (typeof value !== 'string') return false;
    if (value.indexOf(api.artworkPrefix) !== 0) return false;
    if (value.indexOf(api.artworkHost) === -1) return false;
    if (value.length > api.maxLinkChars) return false;
    return true;
  }

  function isAcceptableReleaseDate(value) {
    if (typeof value !== 'string') return null;
    if (value.length < 10) return null;
    const yearText = value.slice(0, 4);
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return null;
    for (let i = 0; i < 10; i += 1) {
      const code = value.charCodeAt(i);
      if (i !== 4 && i !== 7 && (code < 48 || code > 57)) return null;
    }
    const year = parseInt(yearText, 10);
    if (!isAcceptableInt(year, 1000, 3000)) return null;
    return year;
  }

  // The iTunes Search API answers with { resultCount, results[] }. The
  // parser is fail-closed on the envelope: resultCount must equal the
  // array length and the array is capped at 24. Per entry, anything that
  // is not a clean, non-explicit album with a pinned Apple Music link and
  // a pinned mzstatic artwork URL is DROPPED (counted honestly), never
  // rendered. Dirty OPTIONAL year/track/genre values are dropped per
  // entry, also without rejecting the payload.
  function parsesAlbums(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The album search response was malformed.');
    }
    if (!isAcceptableInt(payload.resultCount, 0, 1e8)) {
      throw new Error('The album search response was malformed.');
    }
    if (!Array.isArray(payload.results) || payload.results.length > api.maxResults) {
      throw new Error('The album search response was malformed.');
    }
    if (payload.resultCount !== payload.results.length) {
      throw new Error('The album search response was malformed.');
    }
    const albums = [];
    let dropped = 0;
    for (let i = 0; i < payload.results.length; i += 1) {
      const entry = payload.results[i];
      const album = parseAlbumEntry(entry);
      if (album === null) dropped += 1;
      else albums.push(album);
    }
    return { albums: albums, dropped: dropped };
  }

  function parseAlbumEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    if (entry.wrapperType !== 'collection' || entry.collectionType !== 'Album') return null;
    if (entry.collectionExplicitness !== 'notExplicit') return null;
    if (!isAcceptableInt(entry.collectionId, 1, api.maxCollectionId)) return null;
    const rawName = cleanBounded(entry.collectionName, api.maxTitleRawChars);
    if (rawName === null) return null;
    const rawArtist = cleanBounded(entry.artistName, api.maxArtistRawChars);
    if (rawArtist === null) return null;
    if (!isAcceptableLink(entry.collectionViewUrl)) return null;
    if (!isAcceptableArtwork(entry.artworkUrl100)) return null;
    let year = null;
    if (entry.releaseDate !== undefined && entry.releaseDate !== null) {
      year = isAcceptableReleaseDate(entry.releaseDate);
    }
    let trackCount = null;
    if (entry.trackCount !== undefined && entry.trackCount !== null) {
      if (isAcceptableInt(entry.trackCount, 1, api.maxTrackCount)) trackCount = entry.trackCount;
    }
    let genre = null;
    if (entry.primaryGenreName !== undefined && entry.primaryGenreName !== null) {
      genre = cleanBounded(entry.primaryGenreName, api.maxGenreChars);
    }
    return {
      id: entry.collectionId,
      name: rawName,
      nameDisplay: truncateForDisplay(rawName, api.maxTitleDisplayChars),
      nameTruncated: rawName.length > api.maxTitleDisplayChars,
      artist: rawArtist,
      artistDisplay: truncateForDisplay(rawArtist, api.maxArtistDisplayChars),
      artistTruncated: rawArtist.length > api.maxArtistDisplayChars,
      link: entry.collectionViewUrl,
      artwork: entry.artworkUrl100,
      year: year,
      trackCount: trackCount,
      genre: genre
    };
  }

  function truncateForDisplay(value, maxDisplay) {
    if (value.length <= maxDisplay) return value;
    return value.slice(0, maxDisplay) + '...';
  }

  function classifyMusicError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public album search service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The album search service rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The album search service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The album search data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The album search data was too large to read safely. Try again later.';
    }
    if (message.indexOf('not sanitized') !== -1) {
      return 'The search text could not be used safely. Use letters, numbers and spaces.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The album search glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchAlbums(fetch, rawQuery) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const sanitized = sanitizesQuery(rawQuery);
    if (sanitized === null) {
      throw new Error('The search text must be 1-60 letters, numbers, spaces or basic punctuation.');
    }
    const url = buildsAlbumSearchUrl(sanitized);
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
        throw new Error('The album search request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The album search data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The album search data was too large to read safely. Try again later.',
        malformedMessage: 'The album search response was malformed.',
        timeoutMessage: 'The album search request timed out.',
        streamRequiredMessage: 'The album search data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The album search response was malformed.');
      }
      return parsesAlbums(payload);
    } catch (error) {
      const friendly = classifyMusicError(error);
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
