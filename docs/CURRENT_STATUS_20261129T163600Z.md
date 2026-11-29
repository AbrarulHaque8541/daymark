# Daymark engineering status — 20261129T163600Z

## Summary

New keyless Qibla direction glance card for the web prototype (issue #348 browser UX ladder, glance-card batch).

## Shipped

- qibla-logic.js: DaymarkQibla — keyless https://api.aladhan.com/v1/qibla/{lat}/{lng} (no API key, no account, no maintainer backend); fail-closed normalizeCoords (lat -90..90, lng -180..180, finite, rounded to 4 dp); fixed offline 8-city reference table with Kanyakumari default (resolveCity: null/empty -> default, unknown -> null); parseQibla fail-closed (direction must be digits/dot/minus text, finite, 0 <= d < 360; 8-point compass label); classifyError taxonomy (403/404/4xx/5xx/timeout/malformed/too large/unavailable); fetchesQibla via response-body-logic readBoundedText 256KB, cache no-store, stream cleanup in finally.
- qibla-ui.js: DaymarkQiblaUi — self-injecting #qibla-card after #hijri-card (fallback prayer-times/space-news/iss/earthquake/country/weather), city <select> filled from the logic table, attachQiblaUi(env) fully injectable, busy guard, role=status aria-live line, nothing saved on device, zero timers/polling.
- index.html: 2 defer script tags after puppy-ui.js; tests/REQUIRED_NODE_TEST_FILES.txt: +2 lines; docs/AGENT_STATUS.md: top entry.
- Tests: tests/qibla-logic.test.js (12) + tests/qibla-ui.test.js (18). Fixtures use the real API direction value observed in the live probe (294.3737456818944 -> 294.4 / NW).

## Verification

- PASS: in-sandbox harness 30/30 (12 logic + 18 UI) on exact authored bytes.
- PASS: live probe api.aladhan.com/v1/qibla/8.0883/77.5385 -> HTTP 200, direction 294.3737456818944.
- NOT RUN: local npm test / check-v1-source.sh / run-core-tests.sh / Gradle (no toolchain in this environment; CI covers).
- NOT TESTED: on-browser card interaction, physical Android device.

## Constraints honored

- No new Android manifest permissions or <service> components; MainActivity untouched; package id and signer pin untouched.
- Offline-first: fixed offline city table; fetch failure degrades to a friendly status line.
- Accent untouched; no maintainer-paid backend; stateless, nothing saved.
