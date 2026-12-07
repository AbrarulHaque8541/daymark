(function (root) {
  'use strict';

  // Keyless next-rocket-launch glance card for the Daymark web prototype,
  // powered by the free public Launch Library 2 API at
  // ll.thespacedevs.com (no API key, no account, no maintainer backend).
  // Stateless like card-draw-logic.js: no DOM, no storage, so it is directly
  // unit-testable and safe to reuse. One tap shows the next upcoming launch
  // as a short countdown, for a small moment of wonder between tasks.
  //
  // The parser is fail-closed: only a list-mode payload with exactly one
  // launch whose name, status and NET timestamp match the documented
  // Launch Library 2 shapes is accepted. Only images hosted on the
  // thespacedevs-prod.nyc3.digitaloceanspaces.com/media/ space render;
  // anything else degrades to no image. Nothing foreign-origin ever renders.
  var MAX_LINK_CHARS = 300;
  var API_BASE = 'https://ll.thespacedevs.com';
  var SITE_URL = 'https://thespacedevs.com/llapi/';
  var IMAGE_PREFIX = 'https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/';

  var CAPS = {
    name: 120,
    lsp: 80,
    mission: 200,
    pad: 80,
    location: 120,
    status: 60,
    timestamp: 32
  };

  var api = {
    mechanism: 'bounded fetch',
    endpointBase: API_BASE,
    endpointUrl: API_BASE,
    siteUrl: SITE_URL,
    imagePrefix: IMAGE_PREFIX,
    maxPayloadBytes: 256 * 1024,
    maxLinkChars: MAX_LINK_CHARS,
    caps: CAPS,
    launchUrl: API_BASE + '/2.2.0/launch/upcoming/?limit=1&mode=list&hide_recent_previous=true',
    isIsoUtc: isIsoUtc,
    parsesIsoMs: parseIsoMs,
    sanitizesLaunchImage: sanitizeLaunchImage,
    truncatesWithHonesty: truncateWithHonesty,
    describesCountdown: describeCountdown,
    parsesLaunch: parseLaunch,
    classifiesError: classifyLaunchError,
    fetchesLaunch: fetchLaunch
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkLaunch = api;

  function truncateWithHonesty(text, maxChars) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars), truncated: true };
  }

  function isDigit(character) {
    return character >= '0' && character <= '9';
  }

  // Launch Library 2 NET timestamps are ISO 8601 in UTC, in the exact shape
  // YYYY-MM-DDTHH:MM:SSZ. Anything looser is rejected outright.
  function isIsoUtc(value) {
    if (typeof value !== 'string' || value.length !== 20) return false;
    if (value.charAt(4) !== '-' || value.charAt(7) !== '-') return false;
    if (value.charAt(10) !== 'T' || value.charAt(19) !== 'Z') return false;
    if (value.charAt(13) !== ':' || value.charAt(16) !== ':') return false;
    var pieces = [
      value.slice(0, 4), value.slice(5, 7), value.slice(8, 10),
      value.slice(11, 13), value.slice(14, 16), value.slice(17, 19)
    ];
    for (var i = 0; i < pieces.length; i += 1) {
      var piece = pieces[i];
      if (!isDigit(piece.charAt(0)) || !isDigit(piece.charAt(1))) return false;
    }
    var month = Number(pieces[1]);
    var day = Number(pieces[2]);
    var hour = Number(pieces[3]);
    var minute = Number(pieces[4]);
    var second = Number(pieces[5]);
    if (month < 1 || month > 12) return false;
    if (day < 1 || day > 31) return false;
    if (hour > 23 || minute > 59 || second > 59) return false;
    return true;
  }

  function parseIsoMs(value) {
    if (!isIsoUtc(value)) return NaN;
    var year = Number(value.slice(0, 4));
    var month = Number(value.slice(5, 7));
    var day = Number(value.slice(8, 10));
    var hour = Number(value.slice(11, 13));
    var minute = Number(value.slice(14, 16));
    var second = Number(value.slice(17, 19));
    var ms = Date.UTC(year, month - 1, day, hour, minute, second);
    if (!isFinite(ms)) return NaN;
    // Reject round-trip drift so e.g. Feb 30 never produces a shifted date.
    var probe = new Date(ms);
    if (probe.getUTCFullYear() !== year
      || probe.getUTCMonth() !== month - 1
      || probe.getUTCDate() !== day) return NaN;
    return ms;
  }

  // Only the pinned thespacedevs media space is allowed to render.
  function sanitizeLaunchImage(value) {
    if (typeof value !== 'string') return { text: '', truncated: false };
    var trimmed = value.trim();
    if (trimmed.indexOf(IMAGE_PREFIX) !== 0 || trimmed.length <= IMAGE_PREFIX.length) {
      return { text: '', truncated: false };
    }
    var safe = truncateWithHonesty(trimmed, MAX_LINK_CHARS);
    return { text: safe.text, truncated: safe.truncated };
  }

  function describeCountdown(netMs, nowMs) {
    if (!isFinite(netMs) || !isFinite(nowMs)) return '';
    var deltaSeconds = Math.floor((netMs - nowMs) / 1000);
    if (deltaSeconds <= 0) return 'underway or complete';
    var days = Math.floor(deltaSeconds / 86400);
    var hours = Math.floor((deltaSeconds % 86400) / 3600);
    var minutes = Math.floor((deltaSeconds % 3600) / 60);
    if (days >= 2) return 'T-minus ' + days + ' days ' + hours + ' hours';
    if (days >= 1) return 'T-minus ' + days + ' day ' + hours + ' hours ' + minutes + ' minutes';
    if (hours >= 1) return 'T-minus ' + hours + ' hours ' + minutes + ' minutes';
    return 'T-minus ' + minutes + ' minutes';
  }

  function parseLaunch(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The launch response was malformed.');
    }
    if (!Array.isArray(payload.results) || payload.results.length !== 1) {
      throw new Error('The launch response was malformed.');
    }
    var record = payload.results[0];
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('The launch response was malformed.');
    }
    var name = truncateWithHonesty(requireCleanText(record.name, 1), CAPS.name);
    var status = record.status;
    if (!status || typeof status !== 'object' || Array.isArray(status)) {
      throw new Error('The launch response was malformed.');
    }
    var statusName = truncateWithHonesty(requireCleanText(status.name, 1), CAPS.status);
    var net = record.net;
    if (!isIsoUtc(net)) throw new Error('The launch response was malformed.');
    var netMs = parseIsoMs(net);
    if (!isFinite(netMs)) throw new Error('The launch response was malformed.');
    var lsp = optionalCleanText(record.lsp_name, CAPS.lsp);
    var mission = optionalCleanText(record.mission, CAPS.mission);
    var pad = optionalCleanText(record.pad, CAPS.pad);
    var location = optionalCleanText(record.location, CAPS.location);
    var image = sanitizeLaunchImage(record.image);
    return {
      name: name.text,
      nameTruncated: name.truncated,
      status: statusName.text,
      statusTruncated: statusName.truncated,
      lsp: lsp.text,
      lspTruncated: lsp.truncated,
      mission: mission.text,
      missionTruncated: mission.truncated,
      pad: pad.text,
      padTruncated: pad.truncated,
      location: location.text,
      locationTruncated: location.truncated,
      net: net,
      netMs: netMs,
      image: image.text,
      imageTruncated: image.truncated,
      siteUrl: SITE_URL
    };
  }

  function requireCleanText(value, minChars) {
    if (typeof value !== 'string') throw new Error('The launch response was malformed.');
    if (value.length < minChars) throw new Error('The launch response was malformed.');
    if (value !== value.trim()) throw new Error('The launch response was malformed.');
    for (var i = 0; i < value.length; i += 1) {
      var code = value.charCodeAt(i);
      if (code < 32 || code === 127) throw new Error('The launch response was malformed.');
    }
    return value;
  }

  function optionalCleanText(value, maxChars) {
    if (value === null || value === undefined) return { text: '', truncated: false };
    var clean = requireCleanText(value, 1);
    return truncateWithHonesty(clean, maxChars);
  }

  function classifyLaunchError(error) {
    var message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The launch library limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The launch endpoint could not be found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The launch library rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The launch library had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The launch response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The launch response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The launch glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchLaunch(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    var url = api.launchUrl;
    var response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The launch request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      var responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      var readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The launch response could not be read.');
      var text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The launch response was too large to read safely. Try again later.',
        malformedMessage: 'The launch response was malformed.',
        timeoutMessage: 'The launch request timed out.',
        streamRequiredMessage: 'The launch response could not be read.'
      });
      var payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The launch response was malformed.');
      }
      var record = parseLaunch(payload);
      record.url = url;
      return record;
    } catch (error) {
      var friendly = classifyLaunchError(error);
      if (friendly === null) throw error;
      var typed = new Error(friendly);
      typed.originalMessage = error && error.message ? String(error.message) : '';
      throw typed;
    } finally {
      if (response && response.body && typeof response.body.cancel === 'function') {
        try {
          var cancellation = response.body.cancel();
          if (cancellation && typeof cancellation.catch === 'function') cancellation.catch(function () {});
        } catch (error) {
          // the caller already has its answer; the stream cleanup is best-effort
        }
      }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
