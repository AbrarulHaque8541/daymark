(function (root) {
  'use strict';

  // Keyless yes/no decision glance card for the Daymark web prototype,
  // powered by the public yesno.wtf open API (yesno.wtf/api, no API key,
  // no account, no maintainer backend). Stateless: one tap returns a random
  // yes / no / maybe answer with an optional image. Nothing is saved on device.

  const api = {
    mechanism: 'bounded fetch',
    endpointBase: 'https://yesno.wtf/api',
    maxPayloadBytes: 256 * 1024,
    maxAnswerChars: 20,
    buildsYesNoUrl: buildYesNoUrl,
    parsesYesNo: parseYesNo,
    classifiesError: classifyYesNoError,
    fetchesYesNo: fetchYesNo
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkYesNo = api;

  function buildYesNoUrl() {
    return api.endpointBase;
  }

  function truncateText(text, maxChars) {
    if (typeof text !== 'string' || !text) return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars) + '...', truncated: true };
  }

  function hasBadControlChars(text) {
    if (typeof text !== 'string') return true;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true;
    }
    return false;
  }

  function parseYesNo(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The yes/no response was malformed.');
    }
    const answer = payload.answer;
    if (typeof answer !== 'string' || !answer.trim()) {
      throw new Error('The yes/no response was malformed.');
    }
    const normalized = answer.trim().toLowerCase();
    if (normalized !== 'yes' && normalized !== 'no' && normalized !== 'maybe') {
      throw new Error('The yes/no response was malformed.');
    }
    if (hasBadControlChars(answer)) {
      throw new Error('The yes/no response was malformed.');
    }
    const shaped = truncateText(normalized, api.maxAnswerChars);
    let image = null;
    if (typeof payload.image === 'string' && payload.image.startsWith('https://yesno.wtf/assets/')) {
      image = payload.image.slice(0, 300);
    }
    return {
      answer: shaped.text,
      answerTruncated: shaped.truncated,
      image: image,
      forced: payload.forced === true
    };
  }

  function classifyYesNoError(error) {
    const message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The public yesno.wtf API limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The yes/no endpoint was not found. Try again later.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The yesno.wtf API rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The yesno.wtf API had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The yes/no response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The yes/no response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The yes/no glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchYesNo(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    const url = buildYesNoUrl();
    let response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The yes/no request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      const responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      const readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The yes/no response could not be read.');
      const text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The yes/no response was too large to read safely. Try again later.',
        malformedMessage: 'The yes/no response was malformed.',
        timeoutMessage: 'The yes/no request timed out.',
        streamRequiredMessage: 'The yes/no response could not be read.'
      });
      let payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The yes/no response was malformed.');
      }
      const record = parseYesNo(payload);
      record.url = url;
      return record;
    } catch (error) {
      const friendly = classifyYesNoError(error);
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
          // best-effort stream cleanup
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
