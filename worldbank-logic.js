(function (root) {
  'use strict';

  // Keyless World Bank development-indicator glance card for the Daymark web
  // prototype, powered by the World Bank open data API (api.worldbank.org,
  // no API key, no account, no maintainer backend). Stateless like every
  // other glance card: no DOM, no storage, so it is directly unit-testable
  // and safe to reuse. The country and indicator are chosen from pinned
  // whitelists on this device and the latest values are fetched on demand
  // over HTTPS; nothing about the lookup is saved anywhere.

  const api = {
    mechanism: 'bounded fetch',
    endpoint: 'https://api.worldbank.org/v2',
    yearsRequested: 6,
    perPageParam: 6,
    maxPayloadBytes: 256 * 1024,
    defaultTimeoutMs: 10000,
    maxRows: 6,
    maxHistoryShown: 5,
    maxYearValue: 1000000000000000,
    minObservedYear: 1960,
    maxCountryNameRawChars: 80,
    maxCountryNameChars: 60,
    maxIndicatorNameRawChars: 300,
    maxIndicatorNameChars: 100,
    countries: [
      { code: 'IND', name: 'India' },
      { code: 'USA', name: 'United States' },
      { code: 'GBR', name: 'United Kingdom' },
      { code: 'CHN', name: 'China' },
      { code: 'JPN', name: 'Japan' },
      { code: 'BRA', name: 'Brazil' },
      { code: 'NGA', name: 'Nigeria' },
      { code: 'DEU', name: 'Germany' },
      { code: 'WLD', name: 'World' }
    ],
    indicators: [
      { code: 'SP.POP.TOTL', name: 'Population, total' },
      { code: 'NY.GDP.MKTP.CD', name: 'GDP (current US$)' },
      { code: 'SP.DYN.LE00.IN', name: 'Life expectancy at birth (years)' },
      { code: 'SP.URB.TOTL.IN.ZS', name: 'Urban population (% of total)' }
    ],
    defaultCountryCode: 'IND',
    defaultIndicatorCode: 'SP.POP.TOTL',
    normalizesCountryKey: normalizeCountryKey,
    normalizesIndicatorKey: normalizeIndicatorKey,
    formatsValue: formatValue,
    buildsIndicatorUrl: buildIndicatorUrl,
    parsesWorldBank: parseWorldBank,
    classifiesError: classifyWorldBankError,
    fetchesIndicator: fetchIndicator
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkWorldBank = api;

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32) return true;
    }
    return false;
  }

  function isCleanBoundedText(value, maxRawChars) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > maxRawChars) return null;
    if (hasBadControlChars(trimmed)) return null;
    return trimmed;
  }

  function truncateText(text, maxChars) {
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  // The card takes a country and an indicator ONLY from the pinned
  // whitelists above. Keys are matched case-insensitively; anything else
  // (free text, punctuation, unknown codes) is refused BEFORE any fetch is
  // attempted, so no unvalidated input ever reaches the endpoint.
  function normalizeCountryKey(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim().toUpperCase();
    for (let i = 0; i < api.countries.length; i += 1) {
      if (api.countries[i].code === trimmed) return trimmed;
    }
    return null;
  }

  function normalizeIndicatorKey(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim().toUpperCase();
    for (let i = 0; i < api.indicators.length; i += 1) {
      if (api.indicators[i].code === trimmed) return trimmed;
    }
    return null;
  }

  function normalizeYear(value) {
    if (typeof value === 'number' && isFinite(value)
      && Math.floor(value) === value && value >= api.minObservedYear && value <= 2100) {
      return Math.floor(value);
    }
    return null;
  }

  function countryNameFor(code) {
    for (let i = 0; i < api.countries.length; i += 1) {
      if (api.countries[i].code === code) return api.countries[i].name;
    }
    return code;
  }

  function indicatorNameFor(code) {
    for (let i = 0; i < api.indicators.length; i += 1) {
      if (api.indicators[i].code === code) return api.indicators[i].name;
    }
    return code;
  }

  function buildIndicatorUrl(countryKey, indicatorKey, nowYear) {
    const country = normalizeCountryKey(countryKey);
    if (country === null) {
      throw new Error('Choose a country from the list in this card.');
    }
    const indicator = normalizeIndicatorKey(indicatorKey);
    if (indicator === null) {
      throw new Error('Choose an indicator from the list in this card.');
    }
    const dateTo = normalizeYear(nowYear);
    if (dateTo === null) {
      throw new Error('The year window for this request was malformed.');
    }
    return api.endpoint + '/country/' + country + '/indicator/' + indicator
      + '?format=json&per_page=' + String(api.perPageParam)
      + '&date=' + String(dateTo - (api.yearsRequested - 1)) + ':' + String(dateTo);
  }

  // Formats a value deterministically (no locale dependence): integers are
  // grouped with commas; fractions keep up to two decimals. The rounding is
  // done on the small fractional part only, so even full-scale GDP values
  // stay inside the safe-integer range.
  function formatValue(value) {
    if (typeof value !== 'number' || !isFinite(value) || value < 0) return '';
    const safe = value === 0 ? 0 : value;
    let whole = Math.floor(safe);
    const fractionPart = safe - whole;
    let remainder = Math.round(fractionPart * 100);
    if (remainder === 100) {
      whole += 1;
      remainder = 0;
    }
    let fraction = '';
    if (remainder > 0) {
      fraction = '.' + (remainder < 10 ? '0' + String(remainder) : String(remainder));
    }
    let digits = String(whole);
    let grouped = '';
    while (digits.length > 3) {
      grouped = ',' + digits.slice(-3) + grouped;
      digits = digits.slice(0, -3);
    }
    return digits + grouped + fraction;
  }

  function isAcceptableObservedValue(value) {
    return typeof value === 'number' && isFinite(value)
      && value >= 0 && value <= api.maxYearValue;
  }

  // The World Bank answers with a two-element array: [metadata, rows]. The
  // parser is fail-closed: any shape drift (wrong array length, non-object
  // rows, a countryiso3code or indicator id that does not match the exact
  // request, an out-of-range year, a negative or absurd value, a dirty
  // name) rejects the whole payload as malformed. A null value is NOT an
  // error: it is a reported gap for that year and is dropped. An EMPTY
  // row list, or rows with only gaps, is a valid honest no-data answer.
  function parseWorldBank(payload, requestedCountryKey, requestedIndicatorKey, nowYear) {
    const country = normalizeCountryKey(requestedCountryKey);
    if (country === null) {
      throw new Error('The indicator lookup request was malformed.');
    }
    const indicator = normalizeIndicatorKey(requestedIndicatorKey);
    if (indicator === null) {
      throw new Error('The indicator lookup request was malformed.');
    }
    const dateTo = normalizeYear(nowYear);
    if (dateTo === null) {
      throw new Error('The indicator lookup request was malformed.');
    }
    const dateFrom = dateTo - (api.yearsRequested - 1);
    if (!Array.isArray(payload) || payload.length !== 2) {
      throw new Error('The indicator response was malformed.');
    }
    const rows = payload[1];
    if (!Array.isArray(rows) || rows.length > api.maxRows) {
      throw new Error('The indicator response was malformed.');
    }
    const values = [];
    let anyNameTruncated = false;
    let countryName = null;
    let indicatorName = null;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error('The indicator response was malformed.');
      }
      if (row.countryiso3code !== country) {
        throw new Error('The indicator response was malformed.');
      }
      if (!row.indicator || typeof row.indicator !== 'object'
        || Array.isArray(row.indicator) || row.indicator.id !== indicator) {
        throw new Error('The indicator response was malformed.');
      }
      if (typeof row.date !== 'string' || row.date.length !== 4) {
        throw new Error('The indicator response was malformed.');
      }
      for (let d = 0; d < 4; d += 1) {
        const code = row.date.charCodeAt(d);
        if (code < 48 || code > 57) {
          throw new Error('The indicator response was malformed.');
        }
      }
      const year = parseInt(row.date, 10);
      if (year < dateFrom || year > dateTo) {
        throw new Error('The indicator response was malformed.');
      }
      const cleanCountryName = isCleanBoundedText(
        row.country && typeof row.country === 'object' && !Array.isArray(row.country)
          ? row.country.value : null,
        api.maxCountryNameRawChars
      );
      if (cleanCountryName === null) {
        throw new Error('The indicator response was malformed.');
      }
      const cleanIndicatorName = isCleanBoundedText(
        row.indicator.value,
        api.maxIndicatorNameRawChars
      );
      if (cleanIndicatorName === null) {
        throw new Error('The indicator response was malformed.');
      }
      if (countryName === null) {
        const shapedCountry = truncateText(cleanCountryName, api.maxCountryNameChars);
        countryName = shapedCountry.text;
        if (shapedCountry.truncated) anyNameTruncated = true;
      }
      if (indicatorName === null) {
        const shapedIndicator = truncateText(cleanIndicatorName, api.maxIndicatorNameChars);
        indicatorName = shapedIndicator.text;
        if (shapedIndicator.truncated) anyNameTruncated = true;
      }
      if (row.value === null || row.value === undefined) continue;
      if (!isAcceptableObservedValue(row.value)) {
        throw new Error('The indicator response was malformed.');
      }
      values.push({ year: year, value: row.value });
    }
    values.sort(function (a, b) { return b.year - a.year; });
    return {
      countryCode: country,
      countryName: countryName || countryNameFor(country),
      indicatorCode: indicator,
      indicatorName: indicatorName || indicatorNameFor(indicator),
      values: values,
      count: values.length,
      shown: Math.min(values.length, api.maxHistoryShown),
      anyNameTruncated: anyNameTruncated,
      noData: values.length === 0,
      dateFrom: dateFrom,
      dateTo: dateTo
    };
  }

  function classifyWorldBankError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 429') !== -1 || message.indexOf('HTTP 403') !== -1) {
      return 'The public World Bank API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The World Bank API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The World Bank API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The indicator data could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The indicator data was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The World Bank glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchIndicator(fetch, countryKey, indicatorKey, nowYear) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const resolvedYear = nowYear === undefined
      ? new Date().getUTCFullYear()
      : nowYear;
    const url = buildIndicatorUrl(countryKey, indicatorKey, resolvedYear);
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
        throw new Error('The indicator request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The indicator data could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The indicator data was too large to read safely. Try again later.',
        malformedMessage: 'The indicator response was malformed.',
        timeoutMessage: 'The indicator request timed out.',
        streamRequiredMessage: 'The indicator data could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The indicator response was malformed.');
      }
      return parseWorldBank(payload, countryKey, indicatorKey, resolvedYear);
    } catch (error) {
      const friendly = classifyWorldBankError(error);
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
