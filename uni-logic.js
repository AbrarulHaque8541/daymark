(function (root) {
  'use strict';

  // Keyless world universities glance card for the Daymark web prototype,
  // powered by the free public universities API from Hipo
  // (universities.hipolabs.com: no API key, no account, no maintainer
  // backend). Stateless like every other glance card: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. There is NO user
  // text input at all: the card draws a country locally from a pinned
  // whitelist and requests it with a pinned constant URL prefix, so
  // nothing user-supplied can ever reach the endpoint. The parser is
  // fail-closed on the required core (name, alpha-two code echo, country
  // echo, at least one clean domain) while dirty optional fields
  // (web pages, state-province) degrade to null instead of rejecting the
  // whole draw. Nothing is ever persisted on the device.

  const countries = [
    { name: 'Finland', code: 'FI' },
    { name: 'Norway', code: 'NO' },
    { name: 'Denmark', code: 'DK' },
    { name: 'Kenya', code: 'KE' },
    { name: 'Australia', code: 'AU' },
    { name: 'Canada', code: 'CA' },
    { name: 'Netherlands', code: 'NL' },
    { name: 'Austria', code: 'AT' }
  ];

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://universities.hipolabs.com/search?country=',
    sourcePageUrl: 'https://github.com/Hipo/universities',
    countries: countries,
    maxListEntries: 1000,
    maxNameChars: 120,
    maxCodeChars: 2,
    maxDomainChars: 100,
    maxDomains: 5,
    maxStateChars: 80,
    maxRendered: 6,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    parsesList: parsesList,
    picksCountry: picksCountry,
    picksWindow: picksWindow,
    classifiesError: classifyError,
    fetchesUniversities: fetchUniversities
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkUni = api;

  function cleanBounded(value, maxRaw) {
    if (typeof value !== 'string') return null;
    if (value.length < 1 || value.length > maxRaw) return null;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 32 || code === 127) return null;
    }
    return value;
  }

  function isCleanDomain(value, maxRaw) {
    if (typeof value !== 'string') return false;
    const domain = value.toLowerCase();
    if (domain.length < 4 || domain.length > maxRaw) return false;
    if (domain.indexOf('.') === -1) return false;
    if (domain.indexOf('..') !== -1) return false;
    if (domain.charAt(0) === '.' || domain.charAt(domain.length - 1) === '.') return false;
    if (domain.charAt(0) === '-' || domain.charAt(domain.length - 1) === '-') return false;
    if (domain.indexOf('//') !== -1) return false;
    for (let i = 0; i < domain.length; i += 1) {
      const code = domain.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const lower = code >= 97 && code <= 122;
      const dash = code === 45;
      const dot = code === 46;
      if (!digit && !lower && !dash && !dot) return false;
    }
    return true;
  }

  function isCleanCode(value) {
    if (typeof value !== 'string' || value.length !== api.maxCodeChars) return false;
    for (let i = 0; i < value.length; i += 1) {
      const code = value.charCodeAt(i);
      if (code < 65 || code > 90) return false;
    }
    return true;
  }

  function cleanDomainList(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 12) return null;
    const clean = [];
    for (let i = 0; i < value.length && clean.length < api.maxDomains; i += 1) {
      if (typeof value[i] !== 'string') return null;
      if (!isCleanDomain(value[i], api.maxDomainChars)) return null;
      if (clean.indexOf(value[i].toLowerCase()) !== -1) return null;
      clean.push(value[i].toLowerCase());
    }
    if (clean.length < 1) return null;
    return clean;
  }

  function cleanHttpsPages(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 12) return null;
    const clean = [];
    for (let i = 0; i < value.length && clean.length < api.maxDomains; i += 1) {
      const page = value[i];
      if (typeof page !== 'string') continue;
      if (page.lastIndexOf('https://', 0) !== 0) continue;
      if (page.length > 200 || page.indexOf(' ') !== -1) continue;
      clean.push(page);
    }
    if (clean.length < 1) return null;
    return clean;
  }

  function findCountry(name) {
    for (let i = 0; i < countries.length; i += 1) {
      if (countries[i].name === name) return countries[i];
    }
    return null;
  }

  function parsesList(payload, expectedCountry) {
    const expected = findCountry(expectedCountry);
    if (!expected) throw new Error('The universities list response was malformed.');
    if (!Array.isArray(payload) || payload.length < 1 || payload.length > api.maxListEntries) {
      throw new Error('The universities list response was malformed.');
    }
    const clean = [];
    for (let i = 0; i < payload.length; i += 1) {
      const entry = payload[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      if (entry.country !== expectedCountry) continue;
      if (entry.alpha_two_code !== expected.code) continue;
      const name = cleanBounded(entry.name, api.maxNameChars);
      if (name === null) continue;
      const domains = cleanDomainList(entry.domains);
      if (domains === null) continue;
      let pages = cleanHttpsPages(entry.web_pages);
      let stateProvince = cleanBounded(entry['state-province'], api.maxStateChars);
      clean.push({
        name: name,
        domains: domains,
        webPages: pages,
        stateProvince: stateProvince
      });
    }
    if (clean.length < 1) {
      throw new Error('The universities list response was malformed.');
    }
    return clean;
  }

  function picksCountry(rng) {
    const random = typeof rng === 'function' ? rng() : Math.random();
    let index = Math.floor(random * countries.length);
    if (!(index >= 0)) index = 0;
    if (index > countries.length - 1) index = countries.length - 1;
    return countries[index];
  }

  function picksWindow(clean, rng) {
    if (!Array.isArray(clean) || clean.length < 1) {
      throw new Error('The universities list response was malformed.');
    }
    const max = api.maxRendered;
    const random = typeof rng === 'function' ? rng() : Math.random();
    let start = Math.floor(random * clean.length);
    if (!(start >= 0)) start = 0;
    if (start > clean.length - 1) start = clean.length - 1;
    const shown = [];
    for (let i = 0; i < Math.min(max, clean.length); i += 1) {
      shown.push(clean[(start + i) % clean.length]);
    }
    return { shown: shown, total: clean.length, start: start };
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public universities API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The universities API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The universities API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The universities data was too large to read safely. Try again later.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The universities data could not be read. Try again in a moment.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The universities card is unavailable in this environment.';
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
    if (!readBoundedText) throw new Error('The universities data could not be read.');
    return readBoundedText(response, {
      maxBytes: api.maxPayloadBytes,
      tooLargeMessage: 'The universities data was too large to read safely. Try again later.',
      malformedMessage: 'The universities response was malformed.',
      timeoutMessage: 'The universities request timed out.',
      streamRequiredMessage: 'The universities data could not be read.'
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
      throw new Error('The universities request returned no response.');
    }
    if (!response.ok) throw new Error('HTTP ' + String(response.status));
    const text = await readResponseBounded(response);
    try {
      return { payload: JSON.parse(text), response: response };
    } catch (error) {
      throw new Error('The universities response was malformed.');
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

  async function fetchUniversities(fetchImpl, rng) {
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
      const country = picksCountry(rng);
      const url = api.endpoint + country.name;
      if (url !== api.endpoint + country.name || url.length > api.endpoint.length + 40) {
        throw new Error('The universities response was malformed.');
      }
      const result = await fetchJson(url, fetchImpl, controller);
      const clean = parsesList(result.payload, country.name);
      cancelResponse(result.response);
      const window_ = picksWindow(clean, rng);
      return {
        country: country.name,
        code: country.code,
        total: window_.total,
        start: window_.start,
        shown: window_.shown,
        sourceUrl: api.sourcePageUrl
      };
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
