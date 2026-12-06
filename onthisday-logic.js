(function (root) {
  'use strict';

  // Keyless on-this-day history glance card for the Daymark web prototype,
  // powered by the public English Wikipedia REST "selected events" feed
  // (https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/MM-DD, no
  // API key, no account, no maintainer backend). Stateless like the
  // space-weather card: no DOM, no storage, so it is directly unit-testable.
  // One check reads the curated historical highlights for one calendar date
  // and lists up to five of them. Everything the API returns is validated
  // fail-closed; a dirty event is rejected outright instead of shown.

  const api = {
    mechanism: 'bounded fetch',
    endpointUrl: 'https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/',
    maxPayloadBytes: 256 * 1024,
    maxEntries: 100,
    renderedEvents: 5,
    maxTextChars: 400,
    maxTitleChars: 120,
    maxLinkChars: 300,
    minYear: -3000,
    maxYear: 2100,
    normalizesDate: normalizeDate,
    describesYear: describeYear,
    parsesSelected: parseSelected,
    classifiesError: classifyError,
    fetchesOnThisDay: fetchOnThisDay
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkOnThisDay = api;

  const monthDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  function isDigitCode(code) {
    return code >= 48 && code <= 57;
  }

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
    return new Error('The Wikipedia response was malformed.');
  }

  // Accepts an optional MM-DD string. Empty input resolves to today from the
  // injectable clock. Junk input is refused BEFORE any fetch is attempted.
  // February 29 is accepted on purpose: the feed serves it on leap days.
  function normalizeDate(input, now) {
    if (input === null || input === undefined || (typeof input === 'string' && !input.trim())) {
      const iso = typeof now === 'function' ? now() : new Date().toISOString();
      if (typeof iso !== 'string' || iso.length < 10) {
        throw new Error('The date could not be determined on this device.');
      }
      const today = iso.slice(5, 10);
      if (today.length !== 5 || !isDigitCode(today.charCodeAt(0)) || !isDigitCode(today.charCodeAt(1))
        || today.charCodeAt(2) !== 45 || !isDigitCode(today.charCodeAt(3)) || !isDigitCode(today.charCodeAt(4))) {
        throw new Error('The date could not be determined on this device.');
      }
      return { date: today, defaulted: true };
    }
    if (typeof input !== 'string') throw new Error('Enter the date as MM-DD, for example 12-06.');
    const value = input.trim();
    if (value.length !== 5) throw new Error('Enter the date as MM-DD, for example 12-06.');
    for (let i = 0; i < 5; i += 1) {
      const code = value.charCodeAt(i);
      if (i === 2) {
        if (code !== 45) throw new Error('Enter the date as MM-DD, for example 12-06.');
      } else if (!isDigitCode(code)) {
        throw new Error('Enter the date as MM-DD, for example 12-06.');
      }
    }
    const month = Number(value.slice(0, 2));
    const day = Number(value.slice(3, 5));
    if (month < 1 || month > 12) throw new Error('Enter a month between 01 and 12.');
    if (day < 1 || day > monthDays[month - 1]) {
      throw new Error('Day ' + value.slice(3, 5) + ' does not exist in month ' + value.slice(0, 2) + '.');
    }
    return { date: value, defaulted: false };
  }

  function describeYear(year) {
    if (typeof year !== 'number' || !isFinite(year) || Math.floor(year) !== year) {
      throw malformed();
    }
    if (year < 0) return String(-year) + ' BCE';
    return String(year);
  }

  function parsePage(page) {
    if (!page || typeof page !== 'object' || Array.isArray(page)) throw malformed();
    let title = null;
    const candidates = [];
    if (page.titles && typeof page.titles === 'object' && typeof page.titles.normalized === 'string') {
      candidates.push(page.titles.normalized);
    }
    if (typeof page.title === 'string') candidates.push(page.title);
    for (let i = 0; i < candidates.length; i += 1) {
      const raw = candidates[i];
      if (raw && raw.trim() && !hasBadControlChars(raw)) {
        title = truncateText(raw.trim(), api.maxTitleChars);
        break;
      }
    }
    let link = null;
    let linkTruncated = false;
    if (page.content_urls !== null && page.content_urls !== undefined) {
      if (typeof page.content_urls !== 'object') throw malformed();
      const desktop = page.content_urls.desktop;
      if (desktop !== null && desktop !== undefined) {
        if (typeof desktop !== 'object') throw malformed();
        const url = desktop.page;
        if (url !== null && url !== undefined) {
          if (typeof url !== 'string' || url.indexOf('https://en.wikipedia.org/wiki/') !== 0) {
            throw malformed();
          }
          const truncated = truncateText(url, api.maxLinkChars);
          link = truncated.text;
          linkTruncated = truncated.truncated;
        }
      }
    }
    return {
      title: title ? title.text : null,
      titleTruncated: title ? title.truncated : false,
      link: link,
      linkTruncated: linkTruncated
    };
  }

  function parseEvent(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw malformed();
    const rawText = entry.text;
    if (typeof rawText !== 'string' || !rawText.trim() || hasBadControlChars(rawText)) throw malformed();
    const text = truncateText(rawText.trim(), api.maxTextChars);
    if (typeof entry.year !== 'number' || !isFinite(entry.year) || Math.floor(entry.year) !== entry.year
      || entry.year < api.minYear || entry.year > api.maxYear) {
      throw malformed();
    }
    const yearLabel = describeYear(entry.year);
    let info = { title: null, titleTruncated: false, link: null, linkTruncated: false };
    if (entry.pages !== null && entry.pages !== undefined) {
      if (!Array.isArray(entry.pages)) throw malformed();
      for (let i = 0; i < entry.pages.length; i += 1) {
        const candidate = parsePage(entry.pages[i]);
        if (candidate.title || candidate.link) { info = candidate; break; }
      }
    }
    return {
      year: entry.year,
      yearLabel: yearLabel,
      text: text.text,
      textTruncated: text.truncated,
      title: info.title,
      titleTruncated: info.titleTruncated,
      link: info.link,
      linkTruncated: info.linkTruncated
    };
  }

  // The selected feed is an envelope { selected: [event, ...] }. Every event
  // must carry a clean text and a plausible integer year or the whole
  // response is rejected: a silently wrong history card is worse than an
  // honest error. At most renderedEvents highlights are shown.
  function parseSelected(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw malformed();
    const selected = payload.selected;
    if (!Array.isArray(selected) || selected.length === 0) throw malformed();
    if (selected.length > api.maxEntries) throw malformed();
    const events = [];
    for (let i = 0; i < selected.length; i += 1) {
      events.push(parseEvent(selected[i]));
    }
    return { events: events.slice(0, api.renderedEvents), count: events.length };
  }

  function classifyError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The public Wikipedia feed limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The Wikipedia feed rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The Wikipedia feed had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The Wikipedia response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The Wikipedia response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The on-this-day glance is unavailable in this environment.';
    }
    return null;
  }

  function buildRequestInit() {
    return { cache: 'no-store' };
  }

  async function fetchOnThisDay(fetch, dateInput, now) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const date = normalizeDate(dateInput, now);
    const url = api.endpointUrl + date.date;
    let response = null;
    try {
      response = await fetch(url, buildRequestInit());
      if (!response || typeof response !== 'object') {
        throw new Error('The Wikipedia request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The Wikipedia response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The Wikipedia response was too large to read safely. Try again later.',
        malformedMessage: 'The Wikipedia response was malformed.',
        timeoutMessage: 'The Wikipedia request timed out.',
        streamRequiredMessage: 'The Wikipedia response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw malformed();
      }
      const parsed = parseSelected(payload);
      parsed.date = date.date;
      parsed.defaulted = date.defaulted;
      parsed.requestedUrl = url;
      return parsed;
    } catch (error) {
      const friendly = classifyError(error);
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
