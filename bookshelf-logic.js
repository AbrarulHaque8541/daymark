(function (root) {
  'use strict';

  // Keyless bookshelf glance card for the Daymark web prototype, powered by
  // the public Open Library open API (https://openlibrary.org, no API key,
  // no account, no maintainer backend). Stateless like space-weather-logic.js:
  // no DOM, no storage, so it is directly unit-testable. One check reads a
  // curated subject shelf, validates every work fail-closed, and spotlights
  // one random book from that shelf. Everything the API returns is validated
  // fail-closed.

  const api = {
    mechanism: 'bounded fetch',
    endpointUrl: 'https://openlibrary.org/subjects/',
    maxPayloadBytes: 256 * 1024,
    maxWorks: 200,
    shelfLimit: 48,
    maxTitleChars: 200,
    maxAuthorChars: 120,
    maxLinkChars: 300,
    subjects: [
      { id: 'classics', label: 'Classics' },
      { id: 'adventure', label: 'Adventure' },
      { id: 'mystery', label: 'Mystery' },
      { id: 'poetry', label: 'Poetry' },
      { id: 'science-fiction', label: 'Science fiction' },
      { id: 'fairy-tales', label: 'Fairy tales' }
    ],
    buildsRequestInit: buildRequestInit,
    normalizesSubject: normalizeSubject,
    buildsSubjectUrl: buildSubjectUrl,
    parsesWorks: parseWorks,
    classifiesError: classifyBookError,
    fetchesBooks: fetchBooks
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkBookshelf = api;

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

  function isValidWorkKey(key) {
    if (typeof key !== 'string' || !key) return false;
    if (key.indexOf('/works/') !== 0) return false;
    for (let i = 7; i < key.length; i += 1) {
      const code = key.charCodeAt(i);
      const isDigit = code >= 48 && code <= 57;
      const isUpper = code >= 65 && code <= 90;
      const isLower = code >= 97 && code <= 122;
      if (!isDigit && !isUpper && !isLower) return false;
    }
    return key.length > 7;
  }

  function normalizeSubject(value) {
    if (value === null || value === undefined) return 'classics';
    if (typeof value !== 'string') return null;
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return 'classics';
    for (let i = 0; i < api.subjects.length; i += 1) {
      if (api.subjects[i].id === trimmed) return trimmed;
    }
    return null;
  }

  function buildSubjectUrl(subjectValue) {
    const subject = normalizeSubject(subjectValue);
    if (!subject) {
      throw new Error('Unknown bookshelf subject. Pick one of the listed shelves.');
    }
    return api.endpointUrl + subject + '.json?limit=' + String(api.shelfLimit) + '&details=false';
  }

  function validateWork(work) {
    if (!work || typeof work !== 'object' || Array.isArray(work)) {
      throw new Error('The bookshelf response was malformed.');
    }
    if (!isValidWorkKey(work.key)) {
      throw new Error('The bookshelf response was malformed.');
    }
    if (typeof work.title !== 'string' || !work.title.trim() || hasBadControlChars(work.title)) {
      throw new Error('The bookshelf response was malformed.');
    }
    if (work.authors !== null && work.authors !== undefined) {
      if (!Array.isArray(work.authors)) {
        throw new Error('The bookshelf response was malformed.');
      }
      for (let i = 0; i < work.authors.length; i += 1) {
        const author = work.authors[i];
        if (!author || typeof author !== 'object' || Array.isArray(author)
          || typeof author.name !== 'string' || !author.name.trim()
          || hasBadControlChars(author.name)) {
          throw new Error('The bookshelf response was malformed.');
        }
      }
    }
    if (work.first_publish_year !== null && work.first_publish_year !== undefined) {
      const year = work.first_publish_year;
      if (typeof year !== 'number' || !isFinite(year) || Math.floor(year) !== year
        || year < 1000 || year > 2100) {
        throw new Error('The bookshelf response was malformed.');
      }
    }
  }

  // Open Library /subjects/{key}.json returns a JSON object with a works
  // array of {key, title, authors, first_publish_year, ...}. The parser
  // validates every work fail-closed and then spotlights one random work;
  // a dirty shelf is rejected outright because a silently wrong book would
  // be worse than an honest error.
  function parseWorks(payload, subjectValue, rng) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The bookshelf response was malformed.');
    }
    const works = payload.works;
    if (!Array.isArray(works) || works.length === 0) {
      throw new Error('The bookshelf response was malformed.');
    }
    if (works.length > api.maxWorks) {
      throw new Error('The bookshelf response was malformed.');
    }
    for (let i = 0; i < works.length; i += 1) {
      validateWork(works[i]);
    }
    const random = typeof rng === 'function' ? rng : Math.random;
    const roll = random();
    if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) {
      throw new Error('The bookshelf response was malformed.');
    }
    const index = Math.floor(roll * works.length);
    if (index < 0 || index >= works.length) {
      throw new Error('The bookshelf response was malformed.');
    }
    const work = works[index];
    const rawTitle = typeof work.title === 'string' ? work.title.trim() : '';
    if (!rawTitle || hasBadControlChars(rawTitle)) {
      throw new Error('The bookshelf response was malformed.');
    }
    const title = truncateText(rawTitle, api.maxTitleChars);
    let author = null;
    let authorTruncated = false;
    if (work.authors !== null && work.authors !== undefined
      && Array.isArray(work.authors) && work.authors.length > 0) {
      const rawAuthor = work.authors[0].name.trim();
      const truncatedAuthor = truncateText(rawAuthor, api.maxAuthorChars);
      author = truncatedAuthor.text;
      authorTruncated = truncatedAuthor.truncated;
    }
    const firstPublishYear = (work.first_publish_year === null || work.first_publish_year === undefined)
      ? null
      : work.first_publish_year;
    const link = truncateText('https://openlibrary.org' + work.key, api.maxLinkChars);
    const subject = normalizeSubject(subjectValue);
    return {
      subject: subject,
      title: title.text,
      titleTruncated: title.truncated,
      author: author,
      authorTruncated: authorTruncated,
      firstPublishYear: firstPublishYear,
      link: link.text,
      linkTruncated: link.truncated,
      workCount: works.length
    };
  }

  function classifyBookError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public Open Library API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Open Library API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Open Library API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The bookshelf response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The bookshelf response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The bookshelf glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchBooks(fetch, subjectValue, rng) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildSubjectUrl(subjectValue);
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The bookshelf request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The bookshelf response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The bookshelf response was too large to read safely. Try again later.',
        malformedMessage: 'The bookshelf response was malformed.',
        timeoutMessage: 'The bookshelf request timed out.',
        streamRequiredMessage: 'The bookshelf response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The bookshelf response was malformed.');
      }
      const parsed = parseWorks(payload, subjectValue, rng);
      parsed.requestedUrl = url;
      return parsed;
    } catch (error) {
      const friendly = classifyBookError(error);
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
