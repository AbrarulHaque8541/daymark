(function (root) {
  'use strict';

  // Keyless Hacker News front-page glance card for the Daymark web
  // prototype, powered by the public Hacker News Search API on Algolia
  // (hn.algolia.com, no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. The query is fully pinned;
  // no user free text ever reaches the endpoint.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://hn.algolia.com/api/v1/search',
    docUrl: 'https://hn.algolia.com/api',
    discussionUrlPrefix: 'https://news.ycombinator.com/item?id=',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxHits: 50,
    maxShown: 5,
    maxTitleChars: 200,
    maxTitleDisplay: 120,
    maxAuthorChars: 40,
    maxUrlChars: 300,
    maxPoints: 1000000,
    buildsFrontPageUrl: buildFrontPageUrl,
    parsesFrontPage: parseFrontPage,
    classifiesError: classifyHnError,
    fetchesFrontPage: fetchFrontPage
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkHackerNews = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9) return true;
    }
    return false;
  }

  function isDigits(value, minLen, maxLen) {
    if (typeof value !== 'string' || value.length < minLen || value.length > maxLen) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) return false;
    }
    return true;
  }

  // The story id must be the pinned numeric shape Algolia uses for
  // objectID on story hits; it is the only field allowed to build a
  // discussion link.
  function parseStoryId(value) {
    if (!isDigits(value, 4, 16)) return null;
    return value;
  }

  function parseAuthor(value) {
    if (typeof value !== 'string' || value.length < 1 || value.length > api.maxAuthorChars) return null;
    if (hasBadControlChars(value)) return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const ok = (code >= 48 && code <= 57) || (code >= 65 && code <= 90)
        || (code >= 97 && code <= 122) || code === 45 || code === 95;
      if (!ok) return null;
    }
    return value;
  }

  // The story title must be a clean non-empty string within the raw
  // bound; display truncation is a separate, honest cap.
  function parseTitle(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (trimmed.length < 1 || trimmed.length > api.maxTitleChars) return null;
    if (hasBadControlChars(trimmed)) return null;
    return trimmed;
  }

  // The external link is optional. Only https links survive; a missing,
  // empty or non-https link drops the link, never the story, so Ask HN
  // text posts still render with their discussion link alone.
  function parseExternalUrl(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'string') return null;
    if (value.length > api.maxUrlChars) return null;
    if (value.indexOf('https://') !== 0) return null;
    if (hasBadControlChars(value)) return null;
    if (value.indexOf(' ') !== -1) return null;
    return value;
  }

  function parseCount(value) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    if (Math.floor(value) !== value) return null;
    if (value < 0 || value > api.maxPoints) return null;
    return value;
  }

  function truncateTitle(title) {
    if (title.length <= api.maxTitleDisplay) {
      return { text: title, truncated: false };
    }
    return { text: title.slice(0, api.maxTitleDisplay), truncated: true };
  }

  // The front-page query is fully pinned: no free text reaches the
  // endpoint.
  function buildFrontPageUrl() {
    return api.endpoint + '?tags=front_page';
  }

  // One hit must have the pinned story shape: clean numeric objectID,
  // clean title, clean author, integer points and num_comments. The
  // external url is optional and https-only; story_text and the search
  // highlight envelope are ignored entirely and never rendered.
  function parseHit(hit) {
    if (!hit || typeof hit !== 'object' || Array.isArray(hit)) {
      throw new Error('The Hacker News response was malformed.');
    }
    const id = parseStoryId(hit.objectID);
    if (id === null) {
      throw new Error('The Hacker News response was malformed.');
    }
    const title = parseTitle(hit.title);
    if (title === null) {
      throw new Error('The Hacker News response was malformed.');
    }
    const author = parseAuthor(hit.author);
    if (author === null) {
      throw new Error('The Hacker News response was malformed.');
    }
    const points = parseCount(hit.points);
    if (points === null) {
      throw new Error('The Hacker News response was malformed.');
    }
    const comments = parseCount(hit.num_comments);
    if (comments === null) {
      throw new Error('The Hacker News response was malformed.');
    }
    return {
      id: id,
      title: title,
      display: truncateTitle(title),
      url: parseExternalUrl(hit.url),
      discussionUrl: api.discussionUrlPrefix + id,
      author: author,
      points: points,
      comments: comments
    };
  }

  // The Algolia answer for a healthy front-page query is
  // { hits: [ { objectID, title, url, author, points, num_comments }, ... ] }.
  // The parser is fail-closed: a non-object payload, a missing or
  // over-long hits array, or any dirty hit rejects the payload, while an
  // empty array is the honest "front page is empty right now" result.
  function parseFrontPage(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The Hacker News response was malformed.');
    }
    if (!Array.isArray(payload.hits) || payload.hits.length > api.maxHits) {
      throw new Error('The Hacker News response was malformed.');
    }
    const items = [];
    for (let i = 0; i < payload.hits.length; i += 1) {
      items.push(parseHit(payload.hits[i]));
    }
    items.sort(function (a, b) {
      if (a.points > b.points) return -1;
      if (a.points < b.points) return 1;
      return 0;
    });
    return {
      total: items.length,
      shown: Math.min(items.length, api.maxShown),
      omitted: Math.max(0, items.length - api.maxShown),
      items: items.slice(0, api.maxShown)
    };
  }

  function classifyHnError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Hacker News search API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That Hacker News query was not found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Hacker News API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Hacker News API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Hacker News data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Hacker News data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Hacker News glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchFrontPage(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildFrontPageUrl();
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
        throw new Error('The Hacker News request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Hacker News data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Hacker News data was too large to read safely. Try again later.',
        malformedMessage: 'The Hacker News response was malformed.',
        timeoutMessage: 'The Hacker News request timed out.',
        streamRequiredMessage: 'The Hacker News data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The Hacker News response was malformed.');
      }
      return parseFrontPage(payload);
    } catch (error) {
      const friendly = classifyHnError(error);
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
          if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(() => {});
        } catch (error) {
          // the caller already has its answer; the stream cleanup is best-effort
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
