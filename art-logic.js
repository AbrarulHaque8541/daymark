(function (root) {
  'use strict';

  // Keyless art spotlight glance card for the Daymark web prototype, powered
  // by the public Metropolitan Museum of Art Collection API
  // (https://collectionapi.metmuseum.org, no API key, no account, no
  // maintainer backend). Stateless like the show-tracker card: no DOM, no
  // storage, so it is directly unit-testable. One check reads the object id
  // list of one curated department, picks one public-domain object with an
  // injectable rng, and summarizes it fail-closed. The retired /search
  // endpoint is deliberately NOT used; the department list endpoints are
  // small, stable and keyless.

  const api = {
    mechanism: 'bounded fetch',
    listUrl: 'https://collectionapi.metmuseum.org/public/collection/v1/objects',
    objectUrl: 'https://collectionapi.metmuseum.org/public/collection/v1/objects/',
    departments: [
      { id: 11, name: 'European Paintings' },
      { id: 18, name: 'Musical Instruments' },
      { id: 7, name: 'The Cloisters' },
      { id: 3, name: 'Ancient Near Eastern Art' },
      { id: 14, name: 'Islamic Art' }
    ],
    defaultDepartmentId: 11,
    maxPayloadBytes: 256 * 1024,
    maxIds: 25000,
    maxAttempts: 4,
    maxTitleChars: 200,
    maxArtistChars: 120,
    maxDateChars: 80,
    maxMediumChars: 200,
    maxCultureChars: 80,
    maxLinkChars: 300,
    normalizesDepartment: normalizeDepartment,
    buildsListUrl: buildListUrl,
    parsesList: parseList,
    parsesObject: parseObject,
    classifiesError: classifyError,
    fetchesArtSpotlight: fetchArtSpotlight
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkArt = api;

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

  function malformed() {
    return new Error('The Met Museum response was malformed.');
  }

  // Empty input resolves to the default department. A curated department
  // name (case-insensitive) or its numeric id is accepted; anything else is
  // refused BEFORE any fetch is attempted.
  function normalizeDepartment(input) {
    if (input === null || input === undefined || (typeof input === 'string' && !input.trim())) {
      return departmentById(api.defaultDepartmentId);
    }
    if (typeof input !== 'string') throw new Error('Pick one of the curated Met collections.');
    const value = input.trim();
    if (hasBadControlChars(value)) throw new Error('Pick one of the curated Met collections.');
    const byName = [];
    for (let i = 0; i < api.departments.length; i += 1) {
      if (api.departments[i].name.toLowerCase() === value.toLowerCase()) byName.push(api.departments[i]);
    }
    if (byName.length === 1) return byName[0];
    let numeric = true;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 48 || code > 57) { numeric = false; break; }
    }
    if (numeric && value.length > 0 && value.length <= 4) {
      const parsed = Number(value);
      const byId = departmentById(parsed);
      if (byId) return byId;
    }
    throw new Error('Pick one of the curated Met collections: ' + departmentNames() + '.');
  }

  function departmentById(id) {
    for (let i = 0; i < api.departments.length; i += 1) {
      if (api.departments[i].id === id) return api.departments[i];
    }
    return null;
  }

  function departmentNames() {
    const names = [];
    for (let i = 0; i < api.departments.length; i += 1) names.push(api.departments[i].name);
    return names.join(', ');
  }

  function buildListUrl(departmentId) {
    return api.listUrl + '?departmentIds=' + String(departmentId);
  }

  // The list envelope is { total: int, objectIDs: [int, ...] }. Every id
  // must be a positive safe integer or the response is rejected; a silently
  // wrong id would fetch an unrelated object.
  function parseList(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw malformed();
    if (typeof payload.total !== 'number' || !isFinite(payload.total)
      || Math.floor(payload.total) !== payload.total || payload.total < 1) {
      throw malformed();
    }
    const ids = payload.objectIDs;
    if (!Array.isArray(ids) || ids.length === 0) throw malformed();
    if (ids.length > api.maxIds) throw new Error('The Met Museum response was too large to read safely. Try again later.');
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      if (typeof id !== 'number' || !isFinite(id) || Math.floor(id) !== id || id < 1) throw malformed();
    }
    return { total: payload.total, objectIDs: ids };
  }

  function cleanOptional(value, maxChars) {
    if (value === null || value === undefined) return { text: null, truncated: false };
    if (typeof value !== 'string') throw malformed();
    if (hasBadControlChars(value)) throw malformed();
    if (!value.trim()) return { text: null, truncated: false };
    const truncated = truncateText(value.trim(), maxChars);
    return { text: truncated.text, truncated: truncated.truncated };
  }

  // Only https links on the two pinned Met hosts are accepted; anything else
  // is rejected rather than rewritten.
  function validatedLink(value, prefix, maxChars) {
    if (value === null || value === undefined) return { text: null, truncated: false };
    if (typeof value !== 'string' || value.indexOf(prefix) !== 0) throw malformed();
    const truncated = truncateText(value, maxChars);
    return { text: truncated.text, truncated: truncated.truncated };
  }

  function parseObject(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw malformed();
    if (typeof payload.objectID !== 'number' || !isFinite(payload.objectID)
      || Math.floor(payload.objectID) !== payload.objectID || payload.objectID < 1) {
      throw malformed();
    }
    const rawTitle = payload.title;
    if (typeof rawTitle !== 'string' || !rawTitle.trim() || hasBadControlChars(rawTitle)) throw malformed();
    const title = truncateText(rawTitle.trim(), api.maxTitleChars);
    if (payload.isPublicDomain !== true) throw malformed();
    const artist = cleanOptional(payload.artistDisplayName, api.maxArtistChars);
    const date = cleanOptional(payload.objectDate, api.maxDateChars);
    const medium = cleanOptional(payload.medium, api.maxMediumChars);
    const culture = cleanOptional(payload.culture, api.maxCultureChars);
    const objectUrl = validatedLink(payload.objectURL, 'https://www.metmuseum.org/art/', api.maxLinkChars);
    const image = validatedLink(payload.primaryImageSmall, 'https://images.metmuseum.org/', api.maxLinkChars);
    return {
      objectId: payload.objectID,
      title: title.text,
      titleTruncated: title.truncated,
      artist: artist.text,
      artistTruncated: artist.truncated,
      date: date.text,
      medium: medium.text,
      culture: culture.text,
      objectUrl: objectUrl.text,
      imageUrl: image.text
    };
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The public Met Museum API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'No usable artwork came back for that collection. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Met Museum API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Met Museum API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Met Museum response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Met Museum response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The art spotlight is unavailable in this environment.';
    }
    return null;
  }

  function buildRequestInit() {
    return { cache: 'no-store' };
  }

  async function readJson(fetch, url) {
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The Met Museum request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Met Museum response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Met Museum response was too large to read safely. Try again later.',
        malformedMessage: 'The Met Museum response was malformed.',
        timeoutMessage: 'The Met Museum request timed out.',
        streamRequiredMessage: 'The Met Museum response could not be read.'
      });
      try { return JSON.parse(text); } catch (error) {
        throw malformed();
      }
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

  async function fetchArtSpotlight(fetch, departmentInput, rng) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const department = normalizeDepartment(departmentInput);
    const listUrl = buildListUrl(department.id);
    let list;
    try {
      list = parseList(await readJson(fetch, listUrl));
    } catch (error) {
      const friendly = classifyError(error);
      if (friendly === null) throw error;
      const typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    }
    const ids = list.objectIDs;
    const roll = typeof rng === 'function' ? rng() : Math.random();
    if (typeof roll !== 'number' || !isFinite(roll) || roll < 0 || roll >= 1) {
      throw malformed();
    }
    const step = Math.max(1, Math.floor(ids.length / api.maxAttempts));
    const base = Math.floor(roll * ids.length) % ids.length;
    let lastError = null;
    for (let attempt = 0; attempt < api.maxAttempts; attempt += 1) {
      const index = (base + attempt * step) % ids.length;
      const objectId = ids[index];
      try {
        const parsed = parseObject(await readJson(fetch, api.objectUrl + String(objectId)));
        if (parsed.objectId !== objectId) throw malformed();
        parsed.department = department.name;
        parsed.departmentId = department.id;
        parsed.listUrl = listUrl;
        parsed.poolSize = list.total;
        return parsed;
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError) {
      const friendly = classifyError(lastError);
      if (friendly !== null) {
        const typed = new Error(friendly);
        typed.originalMessage = lastError && lastError.message ? String(lastError.message) : '';
        throw typed;
      }
      throw lastError;
    }
    throw new Error('No usable artwork came back for that collection. Try again in a moment.');
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
