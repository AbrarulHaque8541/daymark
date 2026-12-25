(function (root) {
  'use strict';

  // Keyless Yu-Gi-Oh! card spotlight glance card for the Daymark web
  // prototype, powered by the free public Yu-Gi-Oh! Pro API
  // (db.ygoprodeck.com: no API key, no account, no maintainer backend).
  // Stateless like every other glance card: no DOM, no storage, so it is
  // directly unit-testable and safe to reuse. There is NO user text input
  // at all: the request URL is a single pinned constant, so nothing
  // user-supplied can ever reach the endpoint. The parser is fail-closed
  // on the required core of every card entry (clean integer id, clean
  // bounded name, type and description inside a bounded data envelope)
  // while dirty optional fields (race, frame type, attack, defense, level,
  // set list, image) degrade to null or to an empty list instead of
  // rejecting the entry. Dirty entries are dropped with an honest count;
  // a payload with zero clean entries is refused. Nothing is ever
  // persisted on the device, and no third-party image hosts are rendered:
  // the only image prefix ever accepted lives on the same provider host.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://db.ygoprodeck.com/api/v7/randomcard.php',
    imagePrefix: 'https://images.ygoprodeck.com/img/cards/',
    sourcePageUrl: 'https://ygoprodeck.com',
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxNameChars: 80,
    maxSmallChars: 80,
    maxDescChars: 2000,
    maxSetEntries: 5,
    maxSetChars: 80,
    maxCards: 20,
    rng: null,
    parsesCard: parsesCard,
    parsesImage: parsesImage,
    parsesCards: parsesCards,
    picksCard: picksCard,
    classifiesError: classifyError,
    fetchesCard: fetchCard
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkYugioh = api;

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

  function isIntInRange(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= min && value <= max;
  }

  // Card image pinned onto the provider's own image host, bounded, no
  // doubled slash, jpg/png only. Dirty or foreign URLs degrade to null.
  function parsesImage(value) {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') return null;
    if (value.lastIndexOf(api.imagePrefix, 0) !== 0) return null;
    const suffix = value.slice(api.imagePrefix.length);
    if (suffix.length < 5 || suffix.length > 120) return null;
    if (value.indexOf('//', api.imagePrefix.length - 1) !== -1) return null;
    const dot = suffix.lastIndexOf('.');
    if (dot < 1) return null;
    const ext = suffix.slice(dot + 1).toLowerCase();
    if (ext !== 'jpg' && ext !== 'png') return null;
    for (let i = 0; i < suffix.length; i += 1) {
      const code = suffix.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const upper = code >= 65 && code <= 90;
      const lower = code >= 97 && code <= 122;
      if (!digit && !upper && !lower && code !== 47 && code !== 45 && code !== 95 && code !== 46) return null;
    }
    return value;
  }

  // A clean list of short set lines ("name - rarity"). Dirty entries are
  // skipped; the list degrades to null when nothing clean survives.
  function parsesSetList(value) {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value)) return null;
    const entries = [];
    for (let i = 0; i < value.length && entries.length < api.maxSetEntries; i += 1) {
      const item = value[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const name = cleanBounded(item.set_name, api.maxSetChars);
      if (name === null) continue;
      const rarity = cleanBounded(item.set_rarity, api.maxSetChars);
      entries.push(rarity === null ? name : name + ' - ' + rarity);
    }
    return entries.length > 0 ? entries : null;
  }

  function parsesCard(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (!isIntInRange(raw.id, 1, 1000000000)) return null;
    const name = cleanBounded(raw.name, api.maxNameChars);
    if (name === null) return null;
    const type = cleanBounded(raw.type, api.maxSmallChars);
    if (type === null) return null;
    const desc = cleanBounded(raw.desc, api.maxDescChars);
    if (desc === null) return null;
    let imageUrl = null;
    if (raw.card_images && Array.isArray(raw.card_images)) {
      for (let i = 0; i < raw.card_images.length; i += 1) {
        const candidate = raw.card_images[i];
        if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
          const image = parsesImage(candidate.image_url);
          if (image !== null) {
            imageUrl = image;
            break;
          }
        }
      }
    }
    return {
      id: raw.id,
      name: name,
      type: type,
      desc: desc,
      race: cleanBounded(raw.race, api.maxSmallChars),
      frameType: cleanBounded(raw.frameType, api.maxSmallChars),
      atk: isIntInRange(raw.atk, 0, 100000) ? raw.atk : null,
      def: isIntInRange(raw.def, 0, 100000) ? raw.def : null,
      level: isIntInRange(raw.level, 0, 13) ? raw.level : null,
      sets: parsesSetList(raw.card_sets),
      imageUrl: imageUrl
    };
  }

  function parsesCards(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.data)) {
      throw new Error('The Yu-Gi-Oh! response was malformed.');
    }
    if (payload.data.length < 1 || payload.data.length > api.maxCards) {
      throw new Error('The Yu-Gi-Oh! response was malformed.');
    }
    const survivors = [];
    let dropped = 0;
    for (let i = 0; i < payload.data.length; i += 1) {
      const card = parsesCard(payload.data[i]);
      if (card === null) dropped += 1;
      else survivors.push(card);
    }
    if (survivors.length < 1) {
      throw new Error('The Yu-Gi-Oh! response had no readable cards.');
    }
    return { cards: survivors, dropped: dropped };
  }

  // Deterministic local pick via an injectable rng (never Math.random
  // inside tests); falls back to Math.random only when no rng is set.
  function picksCard(cards, rng) {
    if (!Array.isArray(cards) || cards.length < 1) {
      throw new Error('The Yu-Gi-Oh! response was malformed.');
    }
    const draw = typeof rng === 'function'
      ? rng()
      : (typeof root.Math === 'object' && root.Math && typeof root.Math.random === 'function'
        ? root.Math.random()
        : 0);
    const value = isFinite(draw) ? draw : 0;
    const bounded = value >= 0 && value < 1 ? value : 0;
    const index = Math.floor(bounded * cards.length);
    return cards[index >= 0 && index < cards.length ? index : 0];
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public Yu-Gi-Oh! API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Yu-Gi-Oh! API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Yu-Gi-Oh! API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Yu-Gi-Oh! data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1 || message.indexOf('no readable cards') !== -1) {
      return 'The Yu-Gi-Oh! data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The Yu-Gi-Oh! card is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The Yu-Gi-Oh! data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The Yu-Gi-Oh! data was too large to read safely. Try again later.',
      malformedMessage: 'The Yu-Gi-Oh! response was malformed.',
      timeoutMessage: 'The Yu-Gi-Oh! request timed out.',
      streamRequiredMessage: 'The Yu-Gi-Oh! data could not be read.'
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
      throw new Error('The Yu-Gi-Oh! request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The Yu-Gi-Oh! response was malformed.');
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

  async function fetchCard(fetchImpl) {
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
      if (url !== api.endpoint || url.lastIndexOf('https://', 0) !== 0) {
        throw new Error('The Yu-Gi-Oh! response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      cancelResponse(result.response);
      const parsed = parsesCards(result.payload);
      const picked = picksCard(parsed.cards, typeof api.rng === 'function' ? api.rng : null);
      picked.dropped = parsed.dropped;
      picked.total = parsed.cards.length;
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
