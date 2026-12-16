(function (root) {
  'use strict';

  // Keyless free-classics glance card for the Daymark web prototype, powered
  // by the Gutendex catalog of Project Gutenberg books (gutendex.com, no API
  // key, no account, no maintainer backend). Stateless like every other
  // glance card: no DOM, no storage, so it is directly unit-testable and
  // safe to reuse. The search words are sanitized on this device BEFORE any
  // fetch, the query is fetched on demand over HTTPS, and nothing about the
  // lookup is saved anywhere.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://gutendex.com/books/',
    searchParam: 'search',
    languagesParam: 'en',
    sortParam: 'popular',
    maxQueryRawChars: 80,
    maxQueryChars: 60,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxResults: 32,
    maxShown: 5,
    maxIdValue: 1000000,
    maxDownloadCount: 100000000,
    minAuthorYear: -3000,
    maxAuthorYear: 2100,
    maxTitleRawChars: 300,
    maxTitleChars: 120,
    maxAuthorRawChars: 200,
    maxAuthorChars: 80,
    maxSubjectRawChars: 120,
    maxSubjectChars: 60,
    maxAuthors: 10,
    maxLanguages: 4,
    maxSubjects: 8,
    pinnedHostPrefix: 'https://www.gutenberg.org/',
    normalizesQuery: normalizeQuery,
    formatsCount: formatCount,
    buildsSearchUrl: buildSearchUrl,
    parsesGutenberg: parseGutenberg,
    classifiesError: classifyGutenbergError,
    fetchesBooks: fetchBooks
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkGutenberg = api;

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

  function isAcceptableAuthorYear(value) {
    if (value === null || value === undefined) return true;
    return typeof value === 'number' && isFinite(value)
      && Math.floor(value) === value
      && value >= api.minAuthorYear && value <= api.maxAuthorYear;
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
      + '&languages=' + api.languagesParam + '&sort=' + api.sortParam;
  }

  // Gutendex answers with { count, next, previous, results: [...] }. The
  // parser is fail-closed: any shape drift (non-object payload, oversized
  // result list, a dirty or out-of-range book id/title, a dirty author
  // name, an unparseable year, an unknown language token, a download count
  // that is not a bounded integer, a copyright flag that is not boolean)
  // rejects the whole payload as malformed. Dirty OPTIONAL subjects are
  // dropped per-entry instead of rejecting the payload. An EMPTY result
  // list is a valid honest no-matches answer, not an error.
  function parseGutenberg(payload, requestedQueryValue) {
    const requestedQuery = normalizeQuery(requestedQueryValue);
    if (requestedQuery === null) {
      throw new Error('The classics search request was malformed.');
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The classics response was malformed.');
    }
    if (typeof payload.count !== 'number' || !isFinite(payload.count)
      || Math.floor(payload.count) !== payload.count
      || payload.count < 0 || payload.count > api.maxDownloadCount) {
      throw new Error('The classics response was malformed.');
    }
    if (!Array.isArray(payload.results) || payload.results.length > api.maxResults) {
      throw new Error('The classics response was malformed.');
    }
    const books = [];
    let anyTruncated = false;
    for (let i = 0; i < payload.results.length; i += 1) {
      const book = payload.results[i];
      if (!book || typeof book !== 'object' || Array.isArray(book)) {
        throw new Error('The classics response was malformed.');
      }
      if (typeof book.id !== 'number' || !isFinite(book.id)
        || Math.floor(book.id) !== book.id
        || book.id < 1 || book.id > api.maxIdValue) {
        throw new Error('The classics response was malformed.');
      }
      const cleanTitle = isCleanBoundedText(book.title, api.maxTitleRawChars);
      if (cleanTitle === null) {
        throw new Error('The classics response was malformed.');
      }
      const shapedTitle = truncateText(cleanTitle, api.maxTitleChars);
      if (shapedTitle.truncated) anyTruncated = true;
      if (typeof book.copyright !== 'boolean') {
        throw new Error('The classics response was malformed.');
      }
      if (typeof book.download_count !== 'number' || !isFinite(book.download_count)
        || Math.floor(book.download_count) !== book.download_count
        || book.download_count < 0 || book.download_count > api.maxDownloadCount) {
        throw new Error('The classics response was malformed.');
      }
      if (!Array.isArray(book.authors) || book.authors.length > api.maxAuthors) {
        throw new Error('The classics response was malformed.');
      }
      let authorName = '';
      let authorYears = '';
      if (book.authors.length > 0) {
        const author = book.authors[0];
        if (!author || typeof author !== 'object' || Array.isArray(author)) {
          throw new Error('The classics response was malformed.');
        }
        const cleanAuthor = isCleanBoundedText(author.name, api.maxAuthorRawChars);
        if (cleanAuthor === null) {
          throw new Error('The classics response was malformed.');
        }
        const shapedAuthor = truncateText(cleanAuthor, api.maxAuthorChars);
        if (shapedAuthor.truncated) anyTruncated = true;
        authorName = shapedAuthor.text;
        const birthOk = isAcceptableAuthorYear(author.birth_year);
        const deathOk = isAcceptableAuthorYear(author.death_year);
        if (!birthOk || !deathOk) {
          throw new Error('The classics response was malformed.');
        }
        const birth = author.birth_year === null || author.birth_year === undefined
          ? null : author.birth_year;
        const death = author.death_year === null || author.death_year === undefined
          ? null : author.death_year;
        if (birth !== null && death !== null && death < birth) {
          throw new Error('The classics response was malformed.');
        }
        if (birth !== null && death !== null) {
          authorYears = ' (' + String(birth) + '-' + String(death) + ')';
        }
      }
      if (!Array.isArray(book.languages) || book.languages.length > api.maxLanguages) {
        throw new Error('The classics response was malformed.');
      }
      for (let l = 0; l < book.languages.length; l += 1) {
        const language = book.languages[l];
        if (typeof language !== 'string' || !/^[a-z]{2,3}$/.test(language)) {
          throw new Error('The classics response was malformed.');
        }
      }
      // Optional cover image and plain-text link: both must be pinned to the
      // Project Gutenberg host. Dirty values are DROPPED, not rejected.
      let coverUrl = null;
      let textUrl = null;
      if (book.formats && typeof book.formats === 'object' && !Array.isArray(book.formats)) {
        const cover = book.formats['image/jpeg'];
        if (typeof cover === 'string' && cover.indexOf(api.pinnedHostPrefix) === 0
          && cover.length <= 300) {
          coverUrl = cover;
        }
        const plain = book.formats['text/plain; charset=utf-8'];
        if (typeof plain === 'string' && plain.indexOf(api.pinnedHostPrefix) === 0
          && plain.length <= 300) {
          textUrl = plain;
        }
      }
      // Optional subjects: dirty entries are dropped, clean ones are kept.
      const subjects = [];
      if (book.subjects !== undefined && book.subjects !== null) {
        if (!Array.isArray(book.subjects)) {
          throw new Error('The classics response was malformed.');
        }
        for (let s = 0; s < book.subjects.length && subjects.length < api.maxSubjects; s += 1) {
          const cleanSubject = isCleanBoundedText(book.subjects[s], api.maxSubjectRawChars);
          if (cleanSubject === null) continue;
          const shapedSubject = truncateText(cleanSubject, api.maxSubjectChars);
          if (shapedSubject.truncated) anyTruncated = true;
          subjects.push(shapedSubject.text);
        }
      }
      books.push({
        id: book.id,
        title: shapedTitle.text,
        author: authorName,
        authorYears: authorYears,
        copyright: book.copyright,
        downloadCount: book.download_count,
        languages: book.languages.slice(),
        coverUrl: coverUrl,
        textUrl: textUrl,
        subjects: subjects
      });
    }
    return {
      query: requestedQuery,
      totalMatches: payload.count,
      books: books,
      count: books.length,
      shown: Math.min(books.length, api.maxShown),
      noMatches: books.length === 0,
      anyTruncated: anyTruncated
    };
  }

  function classifyGutenbergError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Gutendex API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The classics catalog rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The classics catalog had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The classics data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The classics data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The free classics glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchBooks(fetch, queryValue) {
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
        throw new Error('The classics request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The classics data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The classics data was too large to read safely. Try again later.',
        malformedMessage: 'The classics response was malformed.',
        timeoutMessage: 'The classics request timed out.',
        streamRequiredMessage: 'The classics data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The classics response was malformed.');
      }
      return parseGutenberg(payload, queryValue);
    } catch (error) {
      const friendly = classifyGutenbergError(error);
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
