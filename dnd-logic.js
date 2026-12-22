(function (root) {
  'use strict';

  // Keyless D&D 5e spell codex glance card for the Daymark web prototype,
  // powered by the free public D&D 5e API at www.dnd5eapi.co (the published
  // SRD API: no API key, no account, no maintainer backend). Stateless like
  // every other glance card: no DOM, no storage, so it is directly
  // unit-testable and safe to reuse. There is NO user text input at all:
  // the card draws a spell locally from the API's own validated catalogue
  // (a pinned constant list URL, then a pinned detail URL built only from
  // a validated catalogue index), so nothing user-supplied can ever reach
  // the endpoint. The parser is fail-closed on the spell core (index echo,
  // name, level) while dirty optional fields (school, range, casting time,
  // duration, components, material, ritual, concentration, higher-level
  // text) degrade to null instead of rejecting the whole draw. Nothing is
  // ever persisted on the device.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://www.dnd5eapi.co/api/spells',
    detailPrefix: 'https://www.dnd5eapi.co/api/spells/',
    sourcePageUrl: 'https://www.dnd5eapi.co/',
    maxCatalogueEntries: 1000,
    maxIndexChars: 60,
    maxNameChars: 120,
    maxDetailLinkChars: 160,
    maxLevel: 9,
    maxSchoolChars: 60,
    maxShortFieldChars: 80,
    maxCastingTimeChars: 40,
    maxDurationChars: 60,
    maxMaterialChars: 200,
    maxParagraphs: 6,
    maxRenderedParagraphs: 3,
    maxParagraphChars: 1500,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    componentTokens: ['V', 'S', 'M'],
    parsesCatalogue: parsesCatalogue,
    picksSpellIndex: pickSpellIndex,
    parsesSpell: parsesSpell,
    classifiesError: classifySpellError,
    fetchesSpell: fetchSpell
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkDnd = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  function isCleanIndex(value, maxRaw) {
    if (typeof value !== 'string' || value.length < 1 || value.length > maxRaw) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const lower = code >= 97 && code <= 122;
      const dash = code === 45;
      if (!digit && !lower && !dash) return false;
    }
    return true;
  }

  function isBoundedInt(value, min, max) {
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if (Math.floor(value) !== value) return false;
    return value >= min && value <= max;
  }

  function cleanParagraphList(value, maxParagraphs, maxChars) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 64) return null;
    const clean = [];
    for (let i = 0; i < value.length && clean.length < maxParagraphs; i += 1) {
      const paragraph = cleanBounded(value[i], maxChars);
      if (paragraph !== null) clean.push(paragraph);
    }
    if (clean.length < 1) return null;
    return clean;
  }

  function cleanComponents(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > api.componentTokens.length) return null;
    for (let i = 0; i < value.length; i += 1) {
      if (api.componentTokens.indexOf(value[i]) === -1) return null;
    }
    return value.slice();
  }

  function parsesCatalogue(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The spell catalogue response was malformed.');
    }
    const count = payload.count;
    if (!isBoundedInt(count, 1, api.maxCatalogueEntries)) {
      throw new Error('The spell catalogue response was malformed.');
    }
    const results = payload.results;
    if (!Array.isArray(results) || results.length !== count) {
      throw new Error('The spell catalogue response was malformed.');
    }
    const clean = [];
    for (let i = 0; i < results.length; i += 1) {
      const entry = results[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const index = entry.index;
      if (!isCleanIndex(index, api.maxIndexChars)) continue;
      const name = cleanBounded(entry.name, api.maxNameChars);
      if (name === null) continue;
      const url = entry.url;
      if (typeof url !== 'string') continue;
      if (url.length < 6 || url.length > api.maxDetailLinkChars) continue;
      if (url.indexOf('/api/') !== 0) continue;
      if (url.indexOf('//') !== -1) continue;
      if (url.lastIndexOf('/' + index) !== url.length - index.length - 1) continue;
      if (!isBoundedInt(entry.level, 0, api.maxLevel)) continue;
      clean.push({ index: index, name: name, level: entry.level });
    }
    if (clean.length < 1) {
      throw new Error('The spell catalogue response was malformed.');
    }
    return clean;
  }

  function pickSpellIndex(catalogue, rng) {
    if (!Array.isArray(catalogue) || catalogue.length < 1) {
      throw new Error('The spell catalogue response was malformed.');
    }
    const random = typeof rng === 'function' ? rng() : Math.random();
    let index = Math.floor(random * catalogue.length);
    if (!(index >= 0)) index = 0;
    if (index > catalogue.length - 1) index = catalogue.length - 1;
    return catalogue[index];
  }

  function parsesSpell(payload, expectedIndex) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The spell response was malformed.');
    }
    if (payload.index !== expectedIndex) {
      throw new Error('The spell response was malformed.');
    }
    const name = cleanBounded(payload.name, api.maxNameChars);
    if (name === null) {
      throw new Error('The spell response was malformed.');
    }
    const level = payload.level;
    if (!isBoundedInt(level, 0, api.maxLevel)) {
      throw new Error('The spell response was malformed.');
    }
    let school = null;
    if (payload.school && typeof payload.school === 'object' && !Array.isArray(payload.school)) {
      school = cleanBounded(payload.school.name, api.maxSchoolChars);
    }
    const range = cleanBounded(payload.range, api.maxShortFieldChars);
    const castingTime = cleanBounded(payload.casting_time, api.maxCastingTimeChars);
    const duration = cleanBounded(payload.duration, api.maxDurationChars);
    const material = cleanBounded(payload.material, api.maxMaterialChars);
    const components = cleanComponents(payload.components);
    const ritual = typeof payload.ritual === 'boolean' ? payload.ritual : null;
    const concentration = typeof payload.concentration === 'boolean' ? payload.concentration : null;
    const description = cleanParagraphList(payload.desc, api.maxParagraphs, api.maxParagraphChars);
    const higherLevel = cleanParagraphList(payload.higher_level, 3, api.maxParagraphChars);
    return {
      index: expectedIndex,
      name: name,
      level: level,
      school: school,
      range: range,
      castingTime: castingTime,
      duration: duration,
      components: components,
      material: material,
      ritual: ritual,
      concentration: concentration,
      description: description,
      higherLevel: higherLevel,
      sourceUrl: api.sourcePageUrl
    };
  }

  function classifySpellError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public D&D 5e API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The D&D 5e API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The D&D 5e API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The spell data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The spell data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The spell codex is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The spell data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The spell data was too large to read safely. Try again later.',
      malformedMessage: 'The spell response was malformed.',
      timeoutMessage: 'The spell request timed out.',
      streamRequiredMessage: 'The spell data could not be read.'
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
      throw new Error('The spell request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The spell response was malformed.');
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

  async function fetchSpell(fetchImpl, rng) {
    if (typeof fetchImpl !== 'function') {
      throw new Error('fetch is unavailable in this environment.');
    }
    let controller = null;
    if (typeof root.AbortController === 'function') {
      controller = new root.AbortController();
      var timer = root.setTimeout(function () { controller.abort(); }, api.defaultTimeoutMs);
    }
    try {
      const catalogueResult = await fetchJson(api.endpoint, fetchImpl, controller);
      const catalogue = parsesCatalogue(catalogueResult.payload);
      cancelResponse(catalogueResult.response);
      const pick = pickSpellIndex(catalogue, rng);
      const detailUrl = api.detailPrefix + pick.index;
      if (detailUrl.length > api.detailPrefix.length + api.maxIndexChars) {
        throw new Error('The spell response was malformed.');
      }
      const detailResult = await fetchJson(detailUrl, fetchImpl, controller);
      const spell = parsesSpell(detailResult.payload, pick.index);
      cancelResponse(detailResult.response);
      return spell;
    } catch (error) {
      const friendly = classifySpellError(error);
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
