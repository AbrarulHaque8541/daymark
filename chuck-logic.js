(function (root) {
  'use strict';

  // Keyless dev-joke glance card for the Daymark web prototype, powered by
  // the public chucknorris.io API (api.chucknorris.io, no API key, no
  // account, no maintainer backend). Stateless like every other glance
  // card: no DOM, no storage, so it is directly unit-testable and safe to
  // reuse. The joke is fetched on demand over HTTPS; nothing about the
  // request is saved anywhere.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.chucknorris.io/jokes/random',
    pinnedCategory: 'dev',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxJokeRawChars: 600,
    maxJokeChars: 300,
    maxIdRawChars: 120,
    maxIdChars: 40,
    maxCategoryRawChars: 60,
    maxCategories: 16,
    pinnedUrlPrefix: 'https://api.chucknorris.io/jokes/',
    buildsJokeUrl: buildJokeUrl,
    parsesJoke: parseJoke,
    classifiesError: classifyChuckError,
    fetchesJoke: fetchJoke
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkChuck = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32) return true;
    }
    return false;
  }

  // The dev category is pinned server-side in the URL so no user input can
  // reach the endpoint. There is no user text input on this card at all.
  function buildJokeUrl() {
    return api.endpoint + '?category=' + api.pinnedCategory;
  }

  function isCleanId(value) {
    if (typeof value !== 'string') return false;
    if (!value || value.length > api.maxIdRawChars) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const isDigit = code >= 48 && code <= 57;
      const isLower = code >= 97 && code <= 122;
      const isUpper = code >= 65 && code <= 90;
      if (!isDigit && !isLower && !isUpper && code !== 45 && code !== 95) return false;
    }
    return true;
  }

  function isCleanCategory(value) {
    if (typeof value !== 'string') return false;
    if (!value || value.length > api.maxCategoryRawChars) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const isDigit = code >= 48 && code <= 57;
      const isLower = code >= 97 && code <= 122;
      const isUpper = code >= 65 && code <= 90;
      if (!isDigit && !isLower && !isUpper && code !== 45 && code !== 95) return false;
    }
    return true;
  }

  function truncateJoke(text) {
    if (text.length <= api.maxJokeChars) return { text: text, truncated: false };
    return { text: text.slice(0, api.maxJokeChars) + '...', truncated: true };
  }

  // The chucknorris.io random endpoint answers with a JSON object:
  // { categories: ["dev"], created_at, icon_url, id, updated_at, url, value }.
  // The parser is fail-closed: a non-object payload, a dirty or over-cap
  // joke text, a dirty id, or a canonical url that does not match the
  // pinned endpoint plus the same id rejects the whole payload as
  // malformed. The optional categories and icon_url fields are
  // dirty-tolerant: dirty entries are dropped, never invented.
  function parseJoke(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The joke response was malformed.');
    }
    if (typeof payload.value !== 'string' || !payload.value.trim() || hasBadControlChars(payload.value)) {
      throw new Error('The joke response was malformed.');
    }
    const rawJoke = payload.value.trim();
    if (rawJoke.length > api.maxJokeRawChars) {
      throw new Error('The joke response was malformed.');
    }
    if (!isCleanId(payload.id)) {
      throw new Error('The joke response was malformed.');
    }
    if (typeof payload.url !== 'string' || payload.url !== api.pinnedUrlPrefix + payload.id) {
      throw new Error('The joke response was malformed.');
    }
    const categories = [];
    if (Array.isArray(payload.categories)) {
      for (let i = 0; i < payload.categories.length && categories.length < api.maxCategories; i += 1) {
        const candidate = payload.categories[i];
        if (isCleanCategory(candidate)) categories.push(candidate);
      }
    }
    let iconUrl = null;
    if (typeof payload.icon_url === 'string'
      && payload.icon_url === 'https://api.chucknorris.io/img/avatar/chuck-norris.png') {
      iconUrl = payload.icon_url;
    }
    const shaped = truncateJoke(rawJoke);
    return {
      joke: shaped.text,
      jokeTruncated: shaped.truncated,
      id: payload.id,
      sourceUrl: payload.url,
      categories: categories,
      iconUrl: iconUrl
    };
  }

  function classifyChuckError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public joke API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The joke API rejected the request (' + message + ').';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The joke API is having a server problem (' + message + '). Try again later.';
    }
    if (message.indexOf('timed out') !== -1 || message.indexOf('timeout') !== -1) {
      return 'The joke request timed out. Try again.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('too large') !== -1
      || message.indexOf('could not be read') !== -1) {
      return 'The joke response could not be read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The joke glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchJoke(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildJokeUrl();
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
        throw new Error('The joke request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The joke could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The joke was too large to read safely. Try again later.',
        malformedMessage: 'The joke response was malformed.',
        timeoutMessage: 'The joke request timed out.',
        streamRequiredMessage: 'The joke could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The joke response was malformed.');
      }
      return parseJoke(payload);
    } catch (error) {
      const friendly = classifyChuckError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (controller && typeof root.clearTimeout === 'function') {
        try { root.clearTimeout(timer); } catch (cleanupError) { /* best effort */ }
      }
      if (response && response.body && typeof response.body.cancel === 'function') {
        try { response.body.cancel(); } catch (cancelError) { /* best effort */ }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
