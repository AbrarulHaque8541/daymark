# Daymark engineering status — 20261213T162500Z

Keyless research paper spotlight glance card (Crossref) for the web prototype.

Branch: `feat/crossref-card-vibe-20261213` (based on main `ff9e60bb`).
Tracking: issue #348 (Browser UX ladder).

## What shipped

- `crossref-logic.js` (`DaymarkCrossref`): keyless
  `https://api.crossref.org/works` research paper spotlight. The topic is
  drawn locally from a curated, family-safe 8-entry table (astronomy,
  marine biology, machine learning, climate, nutrition, seismology, public
  health, materials science) and the page slot from a shallow-paging window
  (offset 0..380, rows 20, `filter=type:journal-article`, pinned
  `select` list), so no user free text ever reaches the endpoint. Live
  probe of the endpoint shape PASSED via direct HTTPS read of
  `?query=fruit&rows=2` (status ok, items envelope confirmed); the full
  browser render was NOT TESTED in a real browser this run (no browser in
  the automation environment).
  Fail-closed parse: `status === 'ok'`, `message.items` array 1..20, every
  item needs a whitespace-free `10.xxxx/...` DOI (7..100 chars), a clean
  non-empty title, a URL that equals `https://doi.org/` + the DOI exactly,
  and an integer issued year 1400..2100; dirty optional `container-title`
  and dirty author entries are DROPPED (an all-dirty author list degrades to
  an honest "no readable author list" line, never a rendered lie). Honest
  caps: title raw <= 500 / display 200, journal raw <= 200 / display 120,
  authors shown 3 + omitted count, DOI <= 100. Injectable rng (non-function
  falls back to Math.random, malformed roll throws). 256 KiB bounded read
  via `response-body-logic.js`, `cache: 'no-store'`, `credentials: 'omit'`,
  `referrerPolicy: 'no-referrer'`, `redirect: 'error'`, `Accept:
  application/json`, 10 s `AbortController` + `clearTimeout` in `finally`,
  stream cancel best-effort. Zero timers, nothing saved.
- `crossref-ui.js` (`DaymarkCrossrefUi`): stateless card `#crossref-card`,
  markup injected at boot after the newest existing glance card (anchor
  chain ends at `#weather-card`), labelled form with Spotlight + Clear, a
  `role="status"` line and a `feed-list` result region. Internal busy guard
  (`aria-busy` + disabled submit); Clear only empties the view.
- Tests: `tests/crossref-logic.test.js` (15), `tests/crossref-ui.test.js`
  (8), `tests/crossref-contract.test.js` (9) — 32 tests total, all
  registered in `tests/REQUIRED_NODE_TEST_FILES.txt`.
- `index.html`: exactly two new defer script tags
  (`crossref-logic.js`, `crossref-ui.js`) right after `nobel-ui.js`.

## Check ledger (honest)

- npm test: NOT RUN locally (no Node toolchain in the automation
  environment); the 32-test suite was executed in the sandbox harness on
  the exact pushed bytes: 32/32 PASS.
- sh android-app/tools/check-v1-source.sh: NOT RUN (no shell toolchain;
  covered by repo CI).
- sh android-app/tools/run-core-tests.sh: NOT RUN (same).
- Gradle assembleGithubSideloadDebug: NOT RUN (no Android toolchain; no
  Android files are touched by this change).
- CI on the PR head: monitored to green before merge (see PR).
- No new Android manifest permissions, no new `<service>` components, no
  maintainer-paid backend, package id and signer pin untouched,
  MainActivity.java untouched.
