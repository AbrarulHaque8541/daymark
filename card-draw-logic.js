(function (root) {
  'use strict';

  // Keyless card-draw glance card for the Daymark web prototype, powered by
  // the free public deckofcardsapi.com API (no API key, no account, no
  // maintainer backend). Stateless like duck-logic.js: no DOM, no storage,
  // so it is directly unit-testable and safe to reuse. One tap draws one
  // random playing card from a fresh shuffled deck for a short mental reset.
  //
  // The parser is fail-closed: only a success-envelope payload with exactly
  // one card whose value, suit, code and image all match the documented
  // deckofcardsapi shapes is accepted. Only images hosted on the
  // deckofcardsapi.com /static/img/ space render; anything else degrades to
  // a rejected draw. Nothing foreign-origin ever renders.
  var MAX_LINK_CHARS = 300;
  var API_BASE = 'https://deckofcardsapi.com';
  var SITE_URL = 'https://deckofcardsapi.com/';

  var VALUES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var SUITS = ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS'];
  var SUIT_LABELS = { SPADES: 'Spades', HEARTS: 'Hearts', DIAMONDS: 'Diamonds', CLUBS: 'Clubs' };
  var VALUE_CODES = { A: 'A', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '10': '0', J: 'J', Q: 'Q', K: 'K' };

  var api = {
    mechanism: 'bounded fetch',
    endpointBase: API_BASE,
    endpointUrl: API_BASE,
    siteUrl: SITE_URL,
    maxPayloadBytes: 256 * 1024,
    maxLinkChars: MAX_LINK_CHARS,
    drawUrl: API_BASE + '/api/deck/new/draw/?count=1',
    values: VALUES,
    suits: SUITS,
    describeCard: describeCard,
    sanitizesCardImage: sanitizeCardImage,
    parsesCardDraw: parseCardDraw,
    truncatesWithHonesty: truncateWithHonesty,
    classifiesError: classifyCardDrawError,
    fetchesCardDraw: fetchCardDraw
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  root.DaymarkCardDraw = api;

  function truncateWithHonesty(text, maxChars) {
    if (typeof text !== 'string') return { text: '', truncated: false };
    if (text.length <= maxChars) return { text: text, truncated: false };
    return { text: text.slice(0, maxChars), truncated: true };
  }

  // Only the documented deckofcardsapi static image space is allowed, and
  // the file name must be exactly the validated card code plus .png.
  function sanitizeCardImage(value, code) {
    if (typeof value !== 'string' || typeof code !== 'string' || !code) {
      return { text: '', truncated: false };
    }
    var prefix = 'https://deckofcardsapi.com/static/img/';
    var trimmed = value.trim();
    if (trimmed.indexOf(prefix) !== 0) {
      return { text: '', truncated: false };
    }
    if (trimmed !== prefix + code + '.png') {
      return { text: '', truncated: false };
    }
    var safe = truncateWithHonesty(trimmed, MAX_LINK_CHARS);
    return { text: safe.text, truncated: safe.truncated };
  }

  function describeCard(value, suit) {
    var suitLabel = SUIT_LABELS[suit];
    if (value === 'A') return 'Ace of ' + suitLabel;
    if (value === 'J') return 'Jack of ' + suitLabel;
    if (value === 'Q') return 'Queen of ' + suitLabel;
    if (value === 'K') return 'King of ' + suitLabel;
    return value + ' of ' + suitLabel;
  }

  function parseCardDraw(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('The card draw response was malformed.');
    }
    if (payload.success !== true) {
      throw new Error('The card draw response was malformed.');
    }
    if (!Array.isArray(payload.cards) || payload.cards.length !== 1) {
      throw new Error('The card draw response was malformed.');
    }
    var card = payload.cards[0];
    if (!card || typeof card !== 'object' || Array.isArray(card)) {
      throw new Error('The card draw response was malformed.');
    }
    var value = card.value;
    var suit = card.suit;
    if (typeof value !== 'string' || VALUES.indexOf(value) === -1) {
      throw new Error('The card draw response was malformed.');
    }
    if (typeof suit !== 'string' || SUITS.indexOf(suit) === -1) {
      throw new Error('The card draw response was malformed.');
    }
    var code = card.code;
    if (typeof code !== 'string' || code.length !== 2) {
      throw new Error('The card draw response was malformed.');
    }
    if (code !== VALUE_CODES[value] + suit.charAt(0)) {
      throw new Error('The card draw response was malformed.');
    }
    var image = sanitizeCardImage(card.image, code);
    if (!image.text) throw new Error('The card draw response was malformed.');
    // deckofcardsapi reports the deck's remaining count at the payload top
    // level, not on the card record.
    var remaining = payload.remaining;
    if (typeof remaining !== 'number' || !isFinite(remaining)
      || Math.floor(remaining) !== remaining || remaining < 0 || remaining > 52) {
      throw new Error('The card draw response was malformed.');
    }
    return {
      value: value,
      suit: suit,
      label: describeCard(value, suit),
      code: code,
      image: image.text,
      imageTruncated: image.truncated,
      remaining: remaining,
      siteUrl: SITE_URL
    };
  }

  function classifyCardDrawError(error) {
    var message = error && error.message ? String(error.message) : '';
    if (message.indexOf('HTTP 403') !== -1 || message.indexOf('HTTP 429') !== -1) {
      return 'The deckofcardsapi endpoint limited this request. Try again in a moment.';
    }
    if (message.indexOf('HTTP 404') !== -1) {
      return 'The card draw endpoint could not be found. Try again in a moment.';
    }
    if (message.indexOf('HTTP 4') === 0) {
      return 'The deckofcardsapi endpoint rejected the request (' + message + ')';
    }
    if (message.indexOf('HTTP 5') === 0) {
      return 'The deckofcardsapi endpoint had a server problem. Try again in a moment.';
    }
    if (message.indexOf('timed out') !== -1) {
      return 'The request timed out. Check your connection and try again.';
    }
    if (message.indexOf('malformed') !== -1) {
      return 'The card draw response could not be read. Try again in a moment.';
    }
    if (message.indexOf('too large') !== -1) {
      return 'The card draw response was too large to read safely. Try again later.';
    }
    if (message.indexOf('unavailable in this environment') !== -1) {
      return 'The card draw glance is unavailable in this environment.';
    }
    return null;
  }

  async function fetchCardDraw(fetch) {
    if (typeof fetch !== 'function') throw new Error('fetch is unavailable in this environment.');
    var url = api.drawUrl;
    var response = null;
    try {
      response = await fetch(url, { cache: 'no-store' });
      if (!response || typeof response !== 'object') {
        throw new Error('The card draw request returned no response.');
      }
      if (!response.ok) throw new Error('HTTP ' + String(response.status));
      var responseBodyModule = (typeof require === 'function')
        ? require('./response-body-logic.js')
        : (root.DaymarkResponseBody || null);
      var readBoundedText = responseBodyModule && typeof responseBodyModule.readBoundedText === 'function'
        ? responseBodyModule.readBoundedText
        : null;
      if (!readBoundedText) throw new Error('The card draw response could not be read.');
      var text = await readBoundedText(response, {
        maxBytes: api.maxPayloadBytes,
        tooLargeMessage: 'The card draw response was too large to read safely. Try again later.',
        malformedMessage: 'The card draw response was malformed.',
        timeoutMessage: 'The card draw request timed out.',
        streamRequiredMessage: 'The card draw response could not be read.'
      });
      var payload;
      try { payload = JSON.parse(text); } catch (error) {
        throw new Error('The card draw response was malformed.');
      }
      var record = parseCardDraw(payload);
      record.url = url;
      return record;
    } catch (error) {
      var friendly = classifyCardDrawError(error);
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
