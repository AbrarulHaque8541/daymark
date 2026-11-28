(function (root) {
  'use strict';

  // Keyless boredom-buster glance card for the Daymark web prototype, powered
  // by the App Brewery's free public Bored API at bored-api.appbrewery.com
  // (no API key, no account, no maintainer backend). Stateless like
  // quotable-logic.js: no DOM, no storage, so it is directly unit-testable
  // and safe to reuse. Leave the type empty for a random pick from any
  // category, or name one activity type to narrow the suggestion.
  var MAX_ACTIVITY_CHARS = 200;
  var MAX_LINK_CHARS = 200;
  var MAX_TYPE_CHARS = 40;
  var API_BASE = 'https://bored-api.appbrewery.com';
  var SITE_URL = 'https://bored-api.appbrewery.com/';

  // The activity types the endpoint documents. The endpoint silently ignores
  // unknown type values, so the card must fail closed here instead.
  var ACTIVITY_TYPES = [
    'education', 'recreational', 'social', 'diy', 'charity',
    'cooking', 'relaxation', 'music', 'busywork'
  ];

  var api = {
    mechanism: 'bounded fetch',
    endpointBase: API_BASE,
    maxPayloadBytes: 256 * 1024,
    maxActivityChars: MAX_ACTIVITY_CHARS,
    maxLinkChars: MAX_LINK_CHARS,
    maxTypeChars: MAX_TYPE_CHARS,
    activityTypes: ACTIVITY_TYPES.slice(),
    siteUrl: SITE_URL,
    normalizesActivityType: normalizeActivityType,
    buildsActivityUrl: buildActivityUrl,
    parsesActivity: parseActivity,
    truncatesWithHonesty: truncateWithHonesty,
    classifiesError: classifyBoredomError,
    fetchesActivity: fetchActivity
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkBoredom = api;

  // Empty or absent means "any category". A present value must be one of the
  // documented activity types (case-insensitive, trimmed); anything else
  // fails closed with null.
  function normalizeActivityType(value) {
    if (value === null || value === undefined) return '';
    var text = String(value).trim().toLowerCase();
    if (!text) return '';
    for (var i = 0; i < ACTIVITY_TYPES.length; i += 1) {
      if (text === ACTIVITY_TYPES[i]) return text;
    }
    return null;
  }

  function truncateWithHonesty(text, maxChars) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars), truncated: true };
  }

  // Only validated HTTPS permalinks are surfaced; anything else degrades to
  // no link rather than a foreign-origin anchor.
  function sanitizeLink(value) {
    if (typeof value !== 'string') return { text: '', truncated: false };
    var trimmed = value.trim();
    if (trimmed.indexOf('https://') !== 0) return { text: '', truncated: false };
    return truncateWithHonesty(trimmed, MAX_LINK_CHARS);
  }

  function parseActivity(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The activity response was malformed.');
    }
    if (payload.error === true || payload.error === 'true') {
      throw new Error('The activity response was malformed.');
    }
    var activity = truncateWithHonesty(typeof payload.activity === 'string' ? payload.activity.trim() : '', MAX_ACTIVITY_CHARS);
    if (!activity.text) throw new Error('The activity response was malformed.');

    var type = normalizeActivityType(typeof payload.type === 'string' ? payload.type : null);
    if (typeof payload.type === 'string' && payload.type.trim() && type === null) {
      throw new Error('The activity response was malformed.');
    }

    var participants = null;
    if (typeof payload.participants === 'number' && isFinite(payload.participants)
      && payload.participants >= 1 && payload.participants <= 20
      && Math.floor(payload.participants) === payload.participants) {
      participants = payload.participants;
    } else if (payload.participants !== undefined && payload.participants !== null) {
      throw new Error('The activity response was malformed.');
    }

    var price = null;
    if (typeof payload.price === 'number' && isFinite(payload.price)
      && payload.price >= 0 && payload.price <= 1) {
      price = payload.price;
    } else if (payload.price !== undefined && payload.price !== null) {
      throw new Error('The activity response was malformed.');
    }

    var accessibility = truncateWithHonesty(typeof payload.accessibility === 'string' ? payload.accessibility.trim() : '', MAX_TYPE_CHARS);
    var duration = truncateWithHonesty(typeof payload.duration === 'string' ? payload.duration.trim() : '', MAX_TYPE_CHARS);
    var kidFriendly = null;
    if (typeof payload.kidFriendly === 'boolean') kidFriendly = payload.kidFriendly;
    else if (payload.kidFriendly !== undefined && payload.kidFriendly !== null) {
      throw new Error('The activity response was malformed.');
    }
    var link = sanitizeLink(payload.link);

    return {
      activity: activity.text,
      activityTruncated: activity.truncated,
      type: type || '',
      participants: participants,
      price: price,
      accessibility: accessibility.text,
      duration: duration.text,
      kidFriendly: kidFriendly,
      link: link.text,
      linkTruncated: link.truncated,
      siteUrl: SITE_URL
    };
  }

  function buildActivityUrl(value) {
    var normalized = normalizeActivityType(value);
    if (normalized === null) throw new Error('The activity type was not recognized.');
    if (!normalized) return API_BASE + '/random';
    return API_BASE + '/random?type=' + normalized;
  }

  function classifyBoredomError(error) {
    var message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1) {
      return 'The bored-api.appbrewery.com endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'That activity was not found at bored-api.appbrewery.com. Check the type and try again.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The bored-api.appbrewery.com endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The bored-api.appbrewery.com endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The activity response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The activity response was too large to read safely. Try again later.';
    }
    if (message.indexOf('activity type was not recognized') !== -1) {
      return 'Please enter one of the documented activity types, or leave it empty for any category.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The boredom-buster glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchActivity(fetch, type) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    var url;
    try {
      url = buildActivityUrl(type);
    } catch (error) {
      var friendlyOnBuild = classifyBoredomError(error);
      throw new Error(friendlyOnBuild === null
        ? (error && error.message ? String(error.message) : 'The activity type was not recognized.')
        : friendlyOnBuild);
    }
    var response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The activity request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      var responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      var readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The activity response could not be read.');
      var text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The activity response was too large to read safely. Try again later.',
        malformedMessage: 'The activity response was malformed.',
        timeoutMessage: 'The activity request timed out.',
        streamRequiredMessage: 'The activity response could not be read.'
      });
      var payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The activity response was malformed.');
      }
      var record = parseActivity(payload);
      record.requestedType = normalizeActivityType(type) || '';
      record.url = url;
      return record;
    } catch (error) {
      var friendly = classifyBoredomError(error);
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
