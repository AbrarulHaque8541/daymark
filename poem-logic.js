(function (root) {
  'use strict';

  // Keyless poem glance card for the Daymark web prototype, powered by the
  // public PoetryDB open API (poetrydb.org/random, no API key, no account,
  // no maintainer backend). Stateless like trivia-logic.js: no DOM, no
  // storage, so it is directly unit-testable and safe to reuse. One tap
  // returns one random poem with its title, author and a short excerpt.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://poetrydb.org/random',
    maxPayloadBytes: 256 * 1024,
    maxTitleChars: 200,
    maxAuthorChars: 120,
    maxExcerptChars: 400,
    maxExcerptLines: 8,
    buildsPoemUrl: buildPoemUrl,
    parsesPoem: parsePoem,
    normalizesAuthor: normalizeAuthor,
    excerptFrom: excerptFrom,
    classifiesError: classifyPoemError,
    fetchesPoem: fetchPoem
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkPoem = api;

  function buildPoemUrl() {
    return api.endpointBase;
  }

  function normalizeAuthor(value) {
    if (typeof value !== 'string') return 'Unknown author';
    const trimmed = value.trim();
    if (!trimmed) return 'Unknown author';
    return trimmed;
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  // A poem's lines array becomes a short readable excerpt. Blank lines in
  // the poem are kept as separators so stanza breaks survive in the card,
  // but leading and trailing blanks are dropped. The excerpt is capped at
  // both maxExcerptLines lines and maxExcerptChars characters, and any cap
  // hit is reported honestly instead of hiding the cut.
  function excerptFrom(lines) {
    if (!Array.isArray(lines)) return { text: '', truncated: false };
    const kept = [];
    let truncated = false;
    for (let i = 0; i < lines.length; i += 1) {
      if (kept.length >= api.maxExcerptLines) { truncated = true; break; }
      kept.push(lines[i]);
    }
    if (!truncated && lines.length > api.maxExcerptLines) truncated = true;
    let text = kept.join('\n').trim();
    if (!text) return { text: '', truncated: truncated };
    if (text.length > api.maxExcerptChars) {
      text = text.slice(0, api.maxExcerptChars) + '...';
      truncated = true;
    }
    return { text: text, truncated: truncated };
  }

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function parsePoem(payload) {
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload)) {
      throw new Error('The poem response was malformed.');
    }
    if (payload.length < 1) {
      throw new Error('The poem API returned no poem. Try again in a moment.');
    }
    const poem = payload[0];
    if (!poem || typeof poem !== 'object' || Array.isArray(poem)) {
      throw new Error('The poem response was malformed.');
    }
    if (typeof poem.title !== 'string' || !poem.title.trim()) {
      throw new Error('The poem response was malformed.');
    }
    if (hasBadControlChars(poem.title)) {
      throw new Error('The poem response was malformed.');
    }
    const author = normalizeAuthor(poem.author);
    if (!Array.isArray(poem.lines) || poem.lines.length < 1) {
      throw new Error('The poem response was malformed.');
    }
    for (let i = 0; i < poem.lines.length; i += 1) {
      if (hasBadControlChars(poem.lines[i])) {
        throw new Error('The poem response was malformed.');
      }
    }
    const titleShaped = truncateText(poem.title.trim(), api.maxTitleChars);
    const authorShaped = truncateText(author, api.maxAuthorChars);
    const excerpt = excerptFrom(poem.lines);
    if (!excerpt.text) {
      throw new Error('The poem response was malformed.');
    }
    return {
      title: titleShaped.text,
      titleTruncated: titleShaped.truncated,
      author: authorShaped.text,
      authorTruncated: authorShaped.truncated,
      lineCount: poem.lines.length,
      excerpt: excerpt.text,
      excerptTruncated: excerpt.truncated
    };
  }

  function classifyPoemError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public PoetryDB limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The poem endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'PoetryDB rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'PoetryDB had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The poem response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The poem response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The poem glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchPoem(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildPoemUrl();
    let response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The poem request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The poem response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The poem response was too large to read safely. Try again later.',
        malformedMessage: 'The poem response was malformed.',
        timeoutMessage: 'The poem request timed out.',
        streamRequiredMessage: 'The poem response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The poem response was malformed.');
      }
      const record = parsePoem(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyPoemError(error);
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
