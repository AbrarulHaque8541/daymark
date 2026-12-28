'use strict';

// Temporary diagnostic for the marine abort-signal test failure on CI.
const marine = require('../marine-logic.js');

const info = {
  node: process.version,
  globalAbortController: typeof globalThis.AbortController,
  globalSetTimeout: typeof globalThis.setTimeout,
  exportedFetch: String(marine.fetchesForecast).slice(0, 0)
};

let signalSeen = false;
let optionKeys = null;
let optionSignalType = null;

const fetchImpl = async (url, options) => {
  signalSeen = Boolean(options && options.signal && typeof options.signal.abort === 'function');
  optionKeys = options ? Object.keys(options) : null;
  optionSignalType = options ? typeof options.signal : null;
  throw new Error('The marine request timed out.');
};

marine.fetchesForecast(fetchImpl, 'malibu', '').then(
  () => {
    info.result = 'resolved';
    process.stdout.write('DIAG ' + JSON.stringify(info) + '\n');
  },
  (error) => {
    info.signalSeen = signalSeen;
    info.optionKeys = optionKeys;
    info.optionSignalType = optionSignalType;
    info.message = error.message;
    info.validation = Boolean(signalSeen && error.message.indexOf('timed out') !== -1);
    process.stdout.write('DIAG ' + JSON.stringify(info) + '\n');
  }
);
