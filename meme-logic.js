(function (root) {
  'use strict';

  // Keyless meme spotlight glance card for the Daymark web prototype,
  // powered by the free public imgflip get_memes API at api.imgflip.com
  // (no API key, no account, no maintainer backend). Stateless like every
  // other glance card: no DOM, no storage, so it is directly unit-testable
  // and safe to reuse. There is NO user text input at all: the request URL
  // is a pinned constant, so nothing user-supplied can ever reach the
  // endpoint. The parser is fail-closed on the meme core (id, name, pinned
  // image URL, dimensions) while dirty optional fields (box count, caption
  // counts) degrade to null instead of rejecting the whole draw. Nothing
  // is ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.imgflip.com/get_memes',
    imagePrefix: 'https://i.imgflip.com/',
    sourcePageUrl: 'https://imgflip.com/',
    maxEntries: 100,
    maxIdChars: 20,
    maxNameChars: 120,
    maxImageLinkChars: 300,
    maxDimension: 10000,
    maxBoxCount: 10,
    maxCaptions: 100000000,
    imageExtensions: ['jpg', 'png', 'gif'],
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    parsesMemes: parsesMemes,
    picksMeme: pickMeme,
    classifiesError: classifyMemeError,
    fetchesMeme: fetchMeme
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkMeme = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  function isCleanId(value, maxRaw) {
    if (typeof value !== 'string' || value.length < 1 || value.length > maxRaw) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const lower = code >= 97 && code <= 122;
      const upper = code >= 65 && code <= 90;
      const dash = code === 45;
      const under = code === 95;
      if (!digit && !lower && !upper && !dash && !under) return false;
    }
    return true;
  }

  function isPositiveInt(value, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= 1 && value <= max;
  }

  function hasImageExtension(url, extensions) {
    const dot = url.lastIndexOf('.');
    if (dot === -1 || dot === url.length - 1) return false;
    const tail = url.slice(dot + 1);
    for (let i = 0; i < extensions.length; i += 1) {
      if (tail === extensions[i]) return true;
    }
    return false;
  }

  function parsesMemes(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The meme response was malformed.');
    }
    if (payload.success !== true) {
      throw new Error('The meme response was malformed.');
    }
    const data = payload.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('The meme response was malformed.');
    }
    const memes = data.memes;
    if (!Array.isArray(memes) || memes.length < 1 || memes.length > api.maxEntries) {
      throw new Error('The meme response was malformed.');
    }
    const clean = [];
    for (let i = 0; i < memes.length; i += 1) {
      const entry = memes[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      if (!isCleanId(entry.id, api.maxIdChars)) continue;
      const name = cleanBounded(entry.name, api.maxNameChars);
      if (name === null) continue;
      const url = entry.url;
      if (typeof url !== 'string') continue;
      if (url.indexOf(api.imagePrefix) !== 0) continue;
      if (url.length < api.imagePrefix.length + 2 || url.length > api.maxImageLinkChars) continue;
      if (url.indexOf('//', api.imagePrefix.length - 1) !== -1) continue;
      if (!hasImageExtension(url, api.imageExtensions)) continue;
      const width = entry.width;
      const height = entry.height;
      if (!isPositiveInt(width, api.maxDimension)) continue;
      if (!isPositiveInt(height, api.maxDimension)) continue;
      let boxCount = null;
      if (entry.box_count !== undefined && entry.box_count !== null) {
        boxCount = isPositiveInt(entry.box_count, api.maxBoxCount) ? entry.box_count : null;
      }
      let captions = null;
      if (entry.captions !== undefined && entry.captions !== null) {
        captions = isPositiveInt(entry.captions, api.maxCaptions) ? entry.captions : null;
      }
      clean.push({
        id: entry.id,
        name: name,
        imageUrl: url,
        width: width,
        height: height,
        boxCount: boxCount,
        captions: captions,
        sourceUrl: api.sourcePageUrl
      });
    }
    if (clean.length < 1) {
      throw new Error('The meme response was malformed.');
    }
    return clean;
  }

  function pickMeme(memes, rng) {
    if (!Array.isArray(memes) || memes.length < 1) {
      throw new Error('The meme response was malformed.');
    }
    const random = typeof rng === 'function' ? rng() : Math.random();
    let index = Math.floor(random * memes.length);
    if (!(index >= 0)) index = 0;
    if (index > memes.length - 1) index = memes.length - 1;
    return memes[index];
  }

  function classifyMemeError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public imgflip meme service limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The imgflip meme service rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The imgflip meme service had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The meme data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The meme data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The meme spotlight is unavailable in this environment.';
    }
    return null;
  }

  async function fetchMeme(fetch, rng) {
    if (typeof fetch !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    const url = api.endpoint;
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
        throw new Error('The meme request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The meme data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The meme data was too large to read safely. Try again later.',
        malformedMessage: 'The meme response was malformed.',
        timeoutMessage: 'The meme request timed out.',
        streamRequiredMessage: 'The meme data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The meme response was malformed.');
      }
      const memes = parsesMemes(payload);
      return pickMeme(memes, rng);
    } catch (error) {
      const friendly = classifyMemeError(error);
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
