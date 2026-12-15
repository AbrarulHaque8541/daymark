# Daymark engineering status — 20261128T130000Z

Run: keyless boredom-buster activity glance card (issue #348 glance-card ladder), branch `feat/bored-card-vibe-20261128`, base main `b1e2697367e8d305c337bb658ba4645ea4def42c`.

## What shipped

- `bored-logic.js` — `DaymarkBoredom`: stateless keyless client for the App Brewery free Bored API (`https://bored-api.appbrewery.com/random`, optionally `?type=` with one of the 9 documented activity types). Fail-closed pieces:
  - `normalizeActivityType`: empty/absent = any category; the 9 documented types accepted case-insensitively; anything else rejected (the endpoint silently ignores unknown `?type=` values, so the card must reject them itself).
  - `parseActivity`: honest record with 200-char activity cap, HTTPS-only 200-char link cap (non-HTTPS links dropped, not rewritten), participants integer 1–20, price 0–1, boolean `kidFriendly` — malformed shapes throw "malformed".
  - `classifyBoredomError`: 403/404/4xx/5xx/timeout/malformed/too-large/type-not-recognized/fetch-unavailable taxonomy in plain words.
  - `fetchActivity`: bounded read via shared `response-body-logic.js` `readBoundedText` (256 KB), `cache: 'no-store'`, stream cleanup in `finally`.
- `bored-ui.js` — `DaymarkBoredomUi`: self-injecting `#bored-card` after `#quote-card` (fallback fact/joke/advice/xkcd/hijri/prayer-times/space-news/iss/earthquake/country/weather), injectable `attachBoredomUi(env)`, busy guard, `role=status` honest status lines, only-HTTPS links rendered, credit link to bored-api.appbrewery.com, zero timers/polling, nothing saved on device.
- `tests/bored-logic.test.js` (19) + `tests/bored-ui.test.js` (19), registered in `tests/REQUIRED_NODE_TEST_FILES.txt`.
- `index.html`: 2 defer script tags after `quotable-ui.js`.
- `docs/AGENT_STATUS.md`: top link-list entry.

## Constraints honored

No new Android manifest permissions, no new `<service>` components, no storage keys, no feature-flag changes, MainActivity.java untouched, accent untouched, no maintainer-paid backend.

## Verification this run

- Live endpoint probe: PASS (HTTP 200 clean JSON for `/random` and `?type=education`).
- Sandbox harness over exact authored bytes: PASS (38/38).
- Local npm test / check-v1-source.sh / run-core-tests.sh / Gradle: NOT RUN (no toolchain in this environment; exact-head CI covers them).
- Browser / physical device interaction: NOT TESTED.
