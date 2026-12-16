# Daymark engineering status — 20261216T164400Z

Keyless free-classics glance card for the web prototype, powered by the Gutendex catalog of Project Gutenberg books (`https://gutendex.com/books/`, no API key, no account, no maintainer backend). Branch `feat/gutenberg-card-vibe-20261216`, base main `98dab3eae5e15c9fc63372b0f981c0d44ab19d10` (exact-head green: Cross-platform contract tests #3449 + Android CI #4219).

## What landed

- `gutenberg-logic.js` (`DaymarkGutenberg`) + `gutenberg-ui.js` (`DaymarkGutenbergUi`): a stateless "Free classics" card. The user types search words; the words are sanitized on-device BEFORE any fetch (trim, inner whitespace collapsed, letters/digits/space and `' , - . : ; ! ?` only, 1-60 chars), then URL-encoded into the pinned keyless request `?search={words}&languages=en&sort=popular`.
- Fail-closed parse of the live-probed envelope `{ count, next, previous, results }`:
  - `count` bounded integer 0..1e8; `results` array 0..32; empty list is an honest "no matches", not an error.
  - Per book: bounded integer id 1..1e6, clean bounded title (raw 300 / display 120), clean bounded first author (raw 200 / display 80), optional author years as bounded integers -3000..2100 with death >= birth, `copyright` strictly boolean, bounded integer `download_count` 0..1e8, `languages` array of 2-3-letter lowercase tokens max 4.
  - Dirty OPTIONAL fields degrade instead of rejecting: `subjects` entries are dropped when dirty (max 8 kept, raw 120 / display 60), cover `image/jpeg` and plain-text `text/plain; charset=utf-8` links are kept only when they start with the pinned `https://www.gutenberg.org/` host and are <= 300 chars.
  - Honest `...` truncation flags for title/author/subjects.
- 256KB bounded read via `response-body-logic.js`, `no-store`, `credentials: omit`, `referrerPolicy: no-referrer`, `redirect: error`, `Accept: application/json`, 10s AbortController + clearTimeout in finally, busy guard, zero timers, nothing saved.
- Tests: `tests/gutenberg-logic.test.js` (19) + `tests/gutenberg-ui.test.js` (11) + `tests/gutenberg-contract.test.js` (10) = **40 node tests**, all registered in `tests/REQUIRED_NODE_TEST_FILES.txt`.
- `index.html`: the two `gutenberg` defer tags inserted directly after the `worldbank-ui.js` tag; no other markup touched.
- MainActivity untouched; no new permissions, services, storage, or Android files.

## Verification

- Live probe of `https://gutendex.com/books/?languages=en&sort=popular` PASS (63,390 works cataloged; "sherlock" search returns 209 matches with the documented envelope).
- Local sandbox harness: PASS on the exact authored bytes (see PR comment for the final tally).
- Local npm test / check-v1-source / run-core-tests / Gradle: NOT RUN (no toolchain in this environment; covered by PR CI).
- Browser/device: NOT TESTED.
