(function (root) {
  'use strict';

  // Keyless Digimon codex spotlight glance card for the Daymark web
  // prototype, powered by the free public Digimon API
  // (digimon-api.vercel.app: no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no
  // storage, so it is directly unit-testable and safe to reuse. There
  // is NO user text input at all: the request URL is a single pinned
  // constant that loads the full Digimon roster, so nothing
  // user-supplied can ever reach the endpoint. The parser is
  // fail-closed on the required core of every entry (clean bounded
  // name, a level from a pinned whitelist, and an image URL that is
  // pinned to the provider's own image host digimon.shadowsmith.com
  // and never accepted from anywhere else). Dirty entries are dropped
  // with an honest count; a payload with zero clean entries is
  // refused. Nothing is ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://digimon-api.vercel.app/api/digimon',
    imagePrefix: 'https://digimon.shadowsmith.com/img/',
    sourcePageUrl: 'https://digimon-api.vercel.app',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxNameChars: 80,
    maxUrlChars: 300,
    maxEntries: 300,
    levels: [
      'Fresh',
      'Training',
      'In Training',
      'Rookie',
      'Armor',
      'Champion',
      'Ultimate',
      'Mega'
    ],
    imageExtensions: ['jpg', 'png', 'gif'],
    rng: null,
    parsesLevel: parsesLevel,
    parsesImageUrl: parsesImageUrl,
    parsesDigimon: parsesDigimon,
    parsesDigimons: parsesDigimons,
    picksDigimon: picksDigimon,
    classifiesError: classifyError,
    fetchesDigimon: fetchDigimon
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDigimon = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    if (value.charAt(0) === ' ' || value.charAt(value.length - 1) === ' ') return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  // The level must echo one of the pinned whitelist entries exactly.
  // Anything else is refused so the rendered stage is always a real
  // Digimon evolution level reported by the API.
  function parsesLevel(value) {
    const level = cleanBounded(value, 40);
    if (level === null) return null;
    for (let i = 0; i < api.levels.length; i += 1) {
      if (api.levels[i] === level) return level;
    }
    return null;
  }

  // The image URL is validated against the pinned same-provider image
  // host and extension list. A URL from any other host, with a doubled
  // slash, or with an unexpected tail is never rendered.
  function parsesImageUrl(value) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > api.maxUrlChars) return null;
    if (value.lastIndexOf(api.imagePrefix, 0) !== 0) return null;
    const tail = value.slice(api.imagePrefix.length);
    let matched = null;
    for (let i = 0; i < api.imageExtensions.length; i += 1) {
      const extension = api.imageExtensions[i];
      if (tail.length > extension.length + 1 && tail.lastIndexOf('.' + extension) === tail.length - extension.length - 1) {
        matched = extension;
        break;
      }
    }
    if (matched === null) return null;
    if (value.indexOf('//', api.imagePrefix.length - 1) !== -1) return null;
    const slug = tail.slice(0, tail.length - matched.length - 1);
    for (let i = 0; i < slug.length; i += 1) {
      const code = slug.charCodeAt(i);
      const isLower = code >= 97 && code <= 122;
      const isDigit = code >= 48 && code <= 57;
      const isDot = code === 46;
      const isDash = code === 45;
      const isUnder = code === 95;
      if (!isLower && !isDigit && !isDot && !isDash && !isUnder) return null;
    }
    return value;
  }

  function parsesDigimon(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const name = cleanBounded(raw.name, api.maxNameChars);
    if (name === null) return null;
    const level = parsesLevel(raw.level);
    if (level === null) return null;
    const imageUrl = parsesImageUrl(raw.img);
    if (imageUrl === null) return null;
    return {
      name: name,
      level: level,
      imageUrl: imageUrl
    };
  }

  function parsesDigimons(payload) {
    if (!Array.isArray(payload)) {
      throw new Error('The Digimon API response was malformed.');
    }
    if (payload.length < 1 || payload.length > api.maxEntries) {
      throw new Error('The Digimon API response was malformed.');
    }
    const survivors = [];
    let dropped = 0;
    for (let i = 0; i < payload.length; i += 1) {
      const entry = parsesDigimon(payload[i]);
      if (entry === null) dropped += 1;
      else survivors.push(entry);
    }
    if (survivors.length < 1) {
      throw new Error('The Digimon API response had no readable Digimon.');
    }
    return { digimons: survivors, dropped: dropped };
  }

  // Deterministic local pick via an injectable rng (never Math.random
  // inside tests); falls back to Math.random only when no rng is set.
  function picksDigimon(digimons, rng) {
    if (!Array.isArray(digimons) || digimons.length < 1) {
      throw new Error('The Digimon API response was malformed.');
    }
    const draw = typeof rng === 'function'
      ? rng()
      : (typeof root.Math === 'object' && root.Math && typeof root.Math.random === 'function'
        ? root.Math.random()
        : 0);
    const value = isFinite(draw) ? draw : 0;
    const bounded = value >= 0 && value < 1 ? value : 0;
    const index = Math.floor(bounded * digimons.length);
    return digimons[index >= 0 && index < digimons.length ? index : 0];
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Digimon API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Digimon API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Digimon API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Digimon data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('no readable Digimon') !== -1) {
      return 'The Digimon data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Digimon codex is unavailable in this environment.';
    }
    return null;
  }

  function readResponseBounded(response) {
    const responseBodyModule = (typeof require === 'function')
      ? require('./response-body-logic.js')
      : (root.DaymarkResponseBody || null);
    const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
      ? responseBodyModule.readBoundedText
      : null;
    if (!readBoundedText) throw new Error('The Digimon data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The Digimon data was too large to read safely. Try again later.',
      malformedMessage: 'The Digimon API response was malformed.',
      timeoutMessage: 'The Digimon request timed out.',
      streamRequiredMessage: 'The Digimon data could not be read.'
    });
  }

  async function fetchJson(url, fetchImpl, controller) {
    const init = {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { 'Accept': 'application/json' }
    };
    if (controller) init.signal = controller.signal;
    const response = await fetchImpl(url, init);
    if (!response || typeof response !== 'object') {
      throw new Error('The Digimon request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The Digimon API response was malformed.');
    }
  }

  function cancelResponse(response) {
    if (response && response.body && typeof response.body.cancel === 'function') {
      try {
        const cancellation = response.body.cancel();
        if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
      } catch (error) {
        // the caller already has its answer; the stream cleanup is best-effort
      }
    }
  }

  async function fetchDigimon(fetchImpl, rng) {
    if (typeof fetchImpl !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    let controller = null;
    let timer = null;
    if (typeof root.AbortController === 'function') {
      controller = new root.AbortController();
      timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
    }
    try {
      const url = api.endpoint;
      if (url.lastIndexOf('https://digimon-api.vercel.app/', 0) !== 0) {
        throw new Error('The Digimon API response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      const parsed = parsesDigimons(result.payload);
      const picked = picksDigimon(parsed.digimons, typeof rng === 'function' ? rng : (typeof api.rng === 'function' ? api.rng : null));
      picked.dropped = parsed.dropped;
      picked.total = parsed.digimons.length;
      return picked;
    } catch (error) {
      const friendly = classifyError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (controller && typeof root.clearTimeout === 'function') {
        try { root.clearTimeout(timer); } catch (cleanupError) { /* best effort */ }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
