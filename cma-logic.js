(function (root) {
  'use strict';

  // Keyless Cleveland Museum of Art open-access glance card for the Daymark
  // web prototype, powered by the CMA Open Access API (openaccess-api.
  // clevelandart.org, no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. The search words are
  // sanitized on this device BEFORE any fetch, the query is fetched on
  // demand over HTTPS, and nothing about the lookup is saved anywhere.
  // Only CC0-licensed artworks are shown; non-CC0 hits are dropped locally
  // and reported honestly instead of silently rendered.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://openaccess-api.clevelandart.org/api/artworks/',
    searchParam: 'q',
    hasImageParam: 'has_image=1',
    limitParam: 'limit=24',
    artworkPagePrefix: 'https://www.clevelandart.org/art/',
    imageHostPrefix: 'https://openaccess-cdn.clevelandart.org/',
    sourcePageUrl: 'https://www.clevelandart.org/',
    requiredLicense: 'CC0',
    maxQueryRawChars: 80,
    maxQueryChars: 60,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxResults: 24,
    maxShown: 5,
    maxIdValue: 1000000000,
    maxTitleRawChars: 300,
    maxTitleChars: 120,
    maxCreatorRawChars: 200,
    maxCreatorChars: 80,
    maxDateRawChars: 80,
    maxDateChars: 40,
    maxTypeRawChars: 80,
    maxTypeChars: 60,
    maxCultureRawChars: 120,
    maxCultureChars: 60,
    maxTechniqueRawChars: 120,
    maxTechniqueChars: 60,
    maxTombstoneRawChars: 700,
    maxTombstoneChars: 240,
    maxAccessionChars: 40,
    maxImageLinkChars: 300,
    normalizesQuery: normalizeQuery,
    formatsCount: formatCount,
    buildsSearchUrl: buildSearchUrl,
    parsesCma: parseCma,
    classifiesError: classifyCmaError,
    fetchesArtworks: fetchArtworks
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCma = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32) return true;
    }
    return false;
  }

  function isCleanBoundedText(value, maxRawChars) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > maxRawChars) return null;
    if (hasBadControlChars(trimmed)) return null;
    return trimmed;
  }

  function truncateText(text, maxChars) {
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  // The card takes free search words, but they are strictly sanitized here,
  // BEFORE any fetch: trim, collapse inner whitespace, keep only letters,
  // digits and a small punctuation set, and cap the length. Anything else
  // (control chars, symbols, over-long input) is refused so no unvalidated
  // input ever reaches the endpoint.
  function normalizeQuery(value) {
    if (typeof value !== 'string') return null;
    const raw = value.trim();
    if (!raw) return null;
    // Control characters are refused BEFORE whitespace collapsing, so a
    // newline or tab can never sneak through as a space.
    for (let r = 0; r < raw.length; r += 1) {
      if (raw.charCodeAt(r) < 32) return null;
    }
    const trimmed = raw.replace(/\s+/g, ' ');
    if (!trimmed) return null;
    if (trimmed.length > api.maxQueryRawChars) return null;
    for (let i = 0; i < trimmed.length; i += 1) {
      const code = trimmed.charCodeAt(i);
      const isLower = code >= 97 && code <= 122;
      const isUpper = code >= 65 && code <= 90;
      const isDigit = code >= 48 && code <= 57;
      const isSpace = code === 32;
      const isPunct = code === 39 || code === 44 || code === 45 || code === 46
        || code === 58 || code === 59 || code === 63 || code === 33;
      if (!isLower && !isUpper && !isDigit && !isSpace && !isPunct) return null;
    }
    if (trimmed.length > api.maxQueryChars) return null;
    return trimmed;
  }

  // Deterministic, locale-free count formatting: integers grouped with
  // commas, exactly like the other glance cards.
  function formatCount(value) {
    if (typeof value !== 'number' || !isFinite(value) || value < 0) return '';
    let digits = String(Math.floor(value));
    let grouped = '';
    while (digits.length > 3) {
      grouped = ',' + digits.slice(-3) + grouped;
      digits = digits.slice(0, -3);
    }
    return digits + grouped;
  }

  function buildSearchUrl(queryValue) {
    const query = normalizeQuery(queryValue);
    if (query === null) {
      throw new Error('Type 1-60 letters, numbers or basic punctuation to search.');
    }
    return api.endpoint + '?' + api.searchParam + '=' + encodeURIComponent(query)
      + '&' + api.hasImageParam + '&' + api.limitParam;
  }

  function isAcceptableAccession(value) {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > api.maxAccessionChars) return false;
    if (hasBadControlChars(trimmed)) return false;
    for (let i = 0; i < trimmed.length; i += 1) {
      const code = trimmed.charCodeAt(i);
      const isLower = code >= 97 && code <= 122;
      const isUpper = code >= 65 && code <= 90;
      const isDigit = code >= 48 && code <= 57;
      const isSafePunct = code === 45 || code === 46 || code === 95;
      if (!isLower && !isUpper && !isDigit && !isSafePunct) return false;
    }
    return trimmed;
  }

  // The CMA search answers with { info: { total, parameters }, data: [...] }.
  // The parser is fail-closed: any shape drift (non-object payload, missing
  // or oversized info.total, a dirty or out-of-range artwork id/title, a
  // missing accession number) rejects the whole payload as malformed.
  // Artworks that are NOT CC0-licensed are DROPPED (never rendered) and the
  // drop count is returned honestly. Dirty OPTIONAL creator, date, type,
  // culture, technique, tombstone and image fields are dropped per-entry
  // instead of rejecting the payload. An EMPTY result list is a valid honest
  // no-matches answer, not an error.
  function parseCma(payload, requestedQueryValue) {
    const requestedQuery = normalizeQuery(requestedQueryValue);
    if (requestedQuery === null) {
      throw new Error('The museum search request was malformed.');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The museum response was malformed.');
    }
    const info = payload.info;
    if (!info || typeof info !== 'object' || Array.isArray(info)) {
      throw new Error('The museum response was malformed.');
    }
    if (typeof info.total !== 'number' || !isFinite(info.total)
      || Math.floor(info.total) !== info.total
      || info.total < 0 || info.total > api.maxIdValue) {
      throw new Error('The museum response was malformed.');
    }
    if (!Array.isArray(payload.data) || payload.data.length > api.maxResults) {
      throw new Error('The museum response was malformed.');
    }
    const artworks = [];
    let droppedNotCc0 = 0;
    let anyTruncated = false;
    for (let i = 0; i < payload.data.length; i += 1) {
      const artwork = payload.data[i];
      if (!artwork || typeof artwork !== 'object' || Array.isArray(artwork)) {
        throw new Error('The museum response was malformed.');
      }
      // License filter: only CC0 open-access artworks may ever render.
      if (artwork.share_license_status !== api.requiredLicense) {
        droppedNotCc0 += 1;
        continue;
      }
      if (typeof artwork.id !== 'number' || !isFinite(artwork.id)
        || Math.floor(artwork.id) !== artwork.id
        || artwork.id < 1 || artwork.id > api.maxIdValue) {
        throw new Error('The museum response was malformed.');
      }
      const accession = isAcceptableAccession(artwork.accession_number);
      if (accession === false) {
        throw new Error('The museum response was malformed.');
      }
      const cleanTitle = isCleanBoundedText(artwork.title, api.maxTitleRawChars);
      if (cleanTitle === null) {
        throw new Error('The museum response was malformed.');
      }
      const shapedTitle = truncateText(cleanTitle, api.maxTitleChars);
      if (shapedTitle.truncated) anyTruncated = true;

      // Optional creator: dirty values are dropped, not rejected.
      let creator = '';
      let creatorBiographyUrl = null;
      if (artwork.creators !== undefined && artwork.creators !== null) {
        if (!Array.isArray(artwork.creators)) {
          throw new Error('The museum response was malformed.');
        }
        for (let c = 0; c < artwork.creators.length; c += 1) {
          const entry = artwork.creators[c];
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
          const cleanCreator = isCleanBoundedText(entry.description, api.maxCreatorRawChars);
          if (cleanCreator === null) continue;
          const shapedCreator = truncateText(cleanCreator, api.maxCreatorChars);
          if (shapedCreator.truncated) anyTruncated = true;
          creator = shapedCreator.text;
          break;
        }
      }

      // Optional creation date, type, culture, technique, tombstone.
      let creationDate = '';
      if (artwork.creation_date !== undefined && artwork.creation_date !== null) {
        const cleanDate = isCleanBoundedText(artwork.creation_date, api.maxDateRawChars);
        if (cleanDate !== null) {
          const shapedDate = truncateText(cleanDate, api.maxDateChars);
          if (shapedDate.truncated) anyTruncated = true;
          creationDate = shapedDate.text;
        }
      }
      let type = '';
      if (artwork.type !== undefined && artwork.type !== null) {
        const cleanType = isCleanBoundedText(artwork.type, api.maxTypeRawChars);
        if (cleanType !== null) {
          const shapedType = truncateText(cleanType, api.maxTypeChars);
          if (shapedType.truncated) anyTruncated = true;
          type = shapedType.text;
        }
      }
      let culture = '';
      if (artwork.culture !== undefined && artwork.culture !== null) {
        if (!Array.isArray(artwork.culture)) {
          throw new Error('The museum response was malformed.');
        }
        for (let k = 0; k < artwork.culture.length; k += 1) {
          const cleanCulture = isCleanBoundedText(artwork.culture[k], api.maxCultureRawChars);
          if (cleanCulture === null) continue;
          const shapedCulture = truncateText(cleanCulture, api.maxCultureChars);
          if (shapedCulture.truncated) anyTruncated = true;
          culture = shapedCulture.text;
          break;
        }
      }
      let technique = '';
      if (artwork.technique !== undefined && artwork.technique !== null) {
        const cleanTechnique = isCleanBoundedText(artwork.technique, api.maxTechniqueRawChars);
        if (cleanTechnique !== null) {
          const shapedTechnique = truncateText(cleanTechnique, api.maxTechniqueChars);
          if (shapedTechnique.truncated) anyTruncated = true;
          technique = shapedTechnique.text;
        }
      }
      let tombstone = '';
      if (artwork.tombstone !== undefined && artwork.tombstone !== null) {
        const cleanTombstone = isCleanBoundedText(artwork.tombstone, api.maxTombstoneRawChars);
        if (cleanTombstone !== null) {
          const shapedTombstone = truncateText(cleanTombstone, api.maxTombstoneChars);
          if (shapedTombstone.truncated) anyTruncated = true;
          tombstone = shapedTombstone.text;
        }
      }

      // Optional web image: must be pinned to the CMA open-access CDN.
      // Dirty values are DROPPED, not rejected.
      let imageUrl = null;
      if (artwork.images && typeof artwork.images === 'object' && !Array.isArray(artwork.images)
        && artwork.images.web && typeof artwork.images.web === 'object'
        && !Array.isArray(artwork.images.web)) {
        const web = artwork.images.web.url;
        if (typeof web === 'string' && web.indexOf(api.imageHostPrefix) === 0
          && web.length <= api.maxImageLinkChars) {
          imageUrl = web;
        }
      }

      artworks.push({
        id: artwork.id,
        accession: accession,
        title: shapedTitle.text,
        creator: creator,
        creationDate: creationDate,
        type: type,
        culture: culture,
        technique: technique,
        tombstone: tombstone,
        imageUrl: imageUrl
      });
    }
    return {
      query: requestedQuery,
      totalMatches: info.total,
      artworks: artworks,
      count: artworks.length,
      shown: Math.min(artworks.length, api.maxShown),
      noMatches: artworks.length === 0,
      droppedNotCc0: droppedNotCc0,
      anyTruncated: anyTruncated
    };
  }

  function classifyCmaError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Cleveland Museum of Art API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The museum catalog rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The museum catalog had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The museum data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The museum data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The museum art glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchArtworks(fetch, queryValue) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildSearchUrl(queryValue);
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
        throw new Error('The museum request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The museum data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The museum data was too large to read safely. Try again later.',
        malformedMessage: 'The museum response was malformed.',
        timeoutMessage: 'The museum request timed out.',
        streamRequiredMessage: 'The museum data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The museum response was malformed.');
      }
      return parseCma(payload, queryValue);
    } catch (error) {
      const friendly = classifyCmaError(error);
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
