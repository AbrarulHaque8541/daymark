(function (root) {
  'use strict';

  // Keyless research paper spotlight glance card for the Daymark web
  // prototype, powered by the public Crossref REST API
  // (api.crossref.org, no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. The topic and the page slot
  // are drawn locally from a curated, family-safe table and the request
  // is fully pinned; no user free text ever reaches the endpoint.

  const TOPICS = [
    { label: 'Astronomy', query: 'astronomy' },
    { label: 'Marine biology', query: 'marine biology' },
    { label: 'Machine learning', query: 'machine learning' },
    { label: 'Climate', query: 'climate change' },
    { label: 'Nutrition', query: 'nutrition' },
    { label: 'Seismology', query: 'seismology' },
    { label: 'Public health', query: 'public health' },
    { label: 'Materials science', query: 'materials science' }
  ];

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.crossref.org/works',
    docUrl: 'https://www.crossref.org/',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    topics: TOPICS,
    rows: 20,
    maxPageSlot: 19,
    maxItems: 20,
    minYear: 1400,
    maxYear: 2100,
    maxDoiChars: 100,
    maxTitleChars: 500,
    maxTitleDisplay: 200,
    maxJournalChars: 200,
    maxJournalDisplay: 120,
    maxAuthorNameChars: 120,
    maxAuthorsShown: 3,
    maxAuthorsStored: 50,
    buildsQueryUrl: buildQueryUrl,
    drawsTopicIndex: drawTopicIndex,
    drawsPageSlot: drawPageSlot,
    parsesWorks: parseCrossrefWorks,
    choosesSpotlight: chooseSpotlight,
    classifiesError: classifyCrossrefError,
    fetchesSpotlight: fetchCrossrefSpotlight
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCrossref = api;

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

  function truncate(text, cap) {
    if (text.length <= cap) return { text: text, truncated: false };
    return { text: text.slice(0, cap), truncated: true };
  }

  function validateRoll(roll, message) {
    if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) {
      throw new Error(message);
    }
    return roll;
  }

  function drawIndex(length, rng, message) {
    const roll = typeof rng === 'function' ? rng() : Math.random();
    validateRoll(roll, message);
    return Math.min(length - 1, Math.floor(roll * length));
  }

  function validateTopicIndex(index) {
    if (typeof index !== 'number' || !isFinite(index) || Math.floor(index) !== index) return null;
    if (index < 0 || index >= TOPICS.length) return null;
    return index;
  }

  function validatePageSlot(slot) {
    if (typeof slot !== 'number' || !isFinite(slot) || Math.floor(slot) !== slot) return null;
    if (slot < 0 || slot > api.maxPageSlot) return null;
    return slot;
  }

  // A topic is drawn locally with an injectable rng so the card is
  // deterministic under test. A non-function rng falls back to
  // Math.random; a malformed roll throws instead of silently degrading.
  function drawTopicIndex(rng) {
    return drawIndex(TOPICS.length, rng, 'The research spotlight draw was malformed.');
  }

  // The page slot is drawn locally too; the offset stays inside the
  // shallow-paging window Crossref documents for unauthenticated use.
  function drawPageSlot(rng) {
    return drawIndex(api.maxPageSlot + 1, rng, 'The research spotlight draw was malformed.');
  }

  // The URL is fully pinned: only a curated topic query and a validated
  // page slot reach the endpoint; the select list is a fixed literal.
  function buildQueryUrl(topicIndex, pageSlot) {
    const safeTopic = validateTopicIndex(topicIndex);
    if (safeTopic === null) {
      throw new Error('That topic is outside the curated research table.');
    }
    const safeSlot = validatePageSlot(pageSlot);
    if (safeSlot === null) {
      throw new Error('That page slot is outside the curated paging range.');
    }
    const offset = safeSlot * api.rows;
    return api.endpoint
      + '?query=' + encodeURIComponent(TOPICS[safeTopic].query)
      + '&filter=type%3Ajournal-article'
      + '&rows=' + String(api.rows)
      + '&offset=' + String(offset)
      + '&select=' + encodeURIComponent('DOI,title,author,issued,container-title,URL');
  }

  // A Crossref DOI must be a plain, whitespace-free "10.xxxx/suffix"
  // string; anything else never reaches the rendered link.
  function validateDoi(doi) {
    if (typeof doi !== 'string') return null;
    if (doi.length < 7 || doi.length > api.maxDoiChars) return null;
    if (doi.indexOf('10.') !== 0) return null;
    const slash = doi.indexOf('/');
    if (slash < 4) return null;
    for (let i = 0; i < doi.length; i += 1) {
      const code = doi.charCodeAt(i);
      if (code < 33 || code === 127) return null;
    }
    return doi;
  }

  function parseIssuedYear(work) {
    if (!work.issued || typeof work.issued !== 'object' || Array.isArray(work.issued)) return null;
    const parts = work.issued['date-parts'];
    if (!Array.isArray(parts) || parts.length < 1 || !Array.isArray(parts[0]) || parts[0].length < 1) return null;
    const year = parts[0][0];
    if (typeof year !== 'number' || !isFinite(year) || Math.floor(year) !== year) return null;
    if (year < api.minYear || year > api.maxYear) return null;
    return year;
  }

  // One author entry must carry a clean given name or family name; a
  // dirty entry is dropped, and an author list with nothing clean left
  // degrades to an honest empty list instead of a rendered lie.
  function parseAuthor(author) {
    if (!author || typeof author !== 'object' || Array.isArray(author)) return null;
    let given = null;
    let family = null;
    if (typeof author.given === 'string') given = parseCleanText(author.given, api.maxAuthorNameChars);
    if (typeof author.family === 'string') family = parseCleanText(author.family, api.maxAuthorNameChars);
    if (given === null && family === null) return null;
    return { given: given, family: family };
  }

  function formatAuthorName(author) {
    if (author.given !== null && author.family !== null) return author.given + ' ' + author.family;
    if (author.family !== null) return author.family;
    return author.given;
  }

  // One work row must carry a clean DOI, a clean title, a DOI-resolving
  // pinned URL, an in-range issued year and, when present, a clean
  // journal container; anything else rejects the row (fail-closed).
  function parseWork(work) {
    if (!work || typeof work !== 'object' || Array.isArray(work)) return null;
    const doi = validateDoi(work.DOI);
    if (doi === null) return null;
    if (!Array.isArray(work.title) || work.title.length < 1) return null;
    const title = parseCleanText(work.title[0], api.maxTitleChars);
    if (title === null) return null;
    if (work.URL !== 'https://doi.org/' + doi) return null;
    const year = parseIssuedYear(work);
    if (year === null) return null;
    let journal = null;
    if (Array.isArray(work['container-title']) && work['container-title'].length > 0) {
      journal = parseCleanText(work['container-title'][0], api.maxJournalChars);
    }
    let authors = [];
    let authorsStored = 0;
    if (Array.isArray(work.author)) {
      if (work.author.length > 500) return null;
      for (let i = 0; i < work.author.length && authors.length < api.maxAuthorsStored; i += 1) {
        const author = parseAuthor(work.author[i]);
        if (author !== null) authors.push(formatAuthorName(author));
      }
      authorsStored = authors.length;
    }
    return {
      doi: doi,
      title: title,
      titleDisplay: truncate(title, api.maxTitleDisplay),
      journal: journal,
      journalDisplay: journal === null ? null : truncate(journal, api.maxJournalDisplay),
      year: year,
      authors: authors,
      authorsStored: authorsStored
    };
  }

  // The Crossref answer for a healthy query is
  // { status: 'ok', message: { items: [ { DOI, title, author, issued, 'container-title', URL }, ... ] } }.
  // An empty items array is an honest "nothing matched this page" miss.
  function parseCrossrefWorks(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The Crossref response was malformed.');
    }
    if (payload.status !== 'ok') {
      throw new Error('The Crossref response was malformed.');
    }
    const message = payload.message;
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      throw new Error('The Crossref response was malformed.');
    }
    if (!Array.isArray(message.items) || message.items.length > api.maxItems) {
      throw new Error('The Crossref response was malformed.');
    }
    if (message.items.length === 0) {
      return { items: [] };
    }
    const items = [];
    for (let i = 0; i < message.items.length; i += 1) {
      const work = parseWork(message.items[i]);
      if (work === null) {
        throw new Error('The Crossref response was malformed.');
      }
      items.push(work);
    }
    return { items: items };
  }

  function chooseSpotlight(worksResult, rng, topicIndex) {
    if (!worksResult || !Array.isArray(worksResult.items) || worksResult.items.length === 0) {
      return null;
    }
    const safeTopic = validateTopicIndex(topicIndex);
    if (safeTopic === null) {
      throw new Error('That topic is outside the curated research table.');
    }
    const topic = TOPICS[safeTopic];
    const work = worksResult.items[drawIndex(worksResult.items.length, rng, 'The research spotlight draw was malformed.')];
    const shown = work.authors.slice(0, api.maxAuthorsShown);
    const omitted = work.authorsStored - shown.length;
    return {
      topic: topic.label,
      title: work.title,
      titleDisplay: work.titleDisplay,
      journal: work.journal,
      journalDisplay: work.journalDisplay,
      year: work.year,
      doi: work.doi,
      url: 'https://doi.org/' + work.doi,
      authors: work.authors,
      authorsStored: work.authorsStored,
      shownAuthors: shown,
      omittedAuthors: omitted > 0 ? omitted : 0
    };
  }

  function classifyCrossrefError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('No matching Crossref records') === 0) {
      return message;
    }
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Crossref API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That Crossref query was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Crossref API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Crossref API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Crossref data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Crossref data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The research spotlight is unavailable in this environment.';
    }
    return null;
  }

  async function readWorks(fetchImpl, url) {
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
        throw new Error('The Crossref request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Crossref data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Crossref data was too large to read safely. Try again later.',
        malformedMessage: 'The Crossref response was malformed.',
        timeoutMessage: 'The Crossref request timed out.',
        streamRequiredMessage: 'The Crossref data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The Crossref response was malformed.');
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

  // One pinned, bounded request per spotlight draw: a curated topic, a
  // locally drawn page slot, and a strict fail-closed parse. An empty
  // result is an honest, friendly miss rather than a rendered lie.
  async function fetchCrossrefSpotlight(fetchImpl, rng) {
    if (typeof fetchImpl !== 'function') throw new Error('fetch is unavailable in this environment.');
    const topicIndex = drawTopicIndex(rng);
    const pageSlot = drawPageSlot(rng);
    const url = buildQueryUrl(topicIndex, pageSlot);
    const payload = await readWorks(fetchImpl, url);
    const worksResult = parseCrossrefWorks(payload);
    const spotlight = chooseSpotlight(worksResult, rng, topicIndex);
    if (spotlight === null) {
      throw new Error('No matching Crossref records were found for the drawn page. Try again in a moment.');
    }
    return spotlight;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
