# Daymark engineering status — 20261217T121500Z

Keyless Cleveland Museum of Art CC0 artwork spotlight glance card for the web prototype, branch `feat/cma-card-vibe-20261217`.

## Current main

- Exact head before this feature: `93123b37ead87418bf1b3aad0d5ea3657d3eeadd` (fix(web): link gutenberg-polish.css in full index.html, Cycle B).
- Open PRs at branch time: none.
- Source identity unchanged (`com.abrar.daymark`). Accent #16705f untouched.
- Network-first policy preserved. No new storage, permissions, services, or Android changes. MainActivity untouched.

## This cycle

New keyless glance card: `cma-logic.js` (DaymarkCma) + `cma-ui.js` (DaymarkCmaUi), mounted after the free classics (Gutenberg) card.

- API: `https://openaccess-api.clevelandart.org/api/artworks/?q={words}&has_image=1&limit=24` — no key, no account, LIVE PROBE PASS ("monet" → info.total 18, data rows with id/accession_number/share_license_status/title/creators/creation_date/type/culture/technique/tombstone/images.web.url; empty query → `info.total 0, data []`).
- On-device sanitize BEFORE fetch (control chars refused BEFORE `\s+` collapsing; only letters/digits/space/basic punctuation, 1-60 chars; `encodeURIComponent`).
- Fail-closed parse: object envelope with `info.total` int 0..1e9, `data` array 0..24, per-artwork strict id int 1..1e9 and accession `^[0-9A-Za-z._-]{1,40}$` (safe for a pinned `https://www.clevelandart.org/art/` + encodeURIComponent link), title raw 300/display 120. Dirty OPTIONAL creator/date/type/culture/technique/tombstone/image DROP per-entry, not reject. Artworks whose `share_license_status` is not exactly `CC0` are DROPPED (never rendered) with an honest "Dropped N results that are not CC0-licensed" line. Empty results = honest no-matches. Honest `...` truncation.
- 256KB bounded read via response-body-logic, no-store/credentials-omit/no-referrer/redirect-error/Accept-JSON, 10s abort + clearTimeout finally, busy guard, stateless (nothing saved).
- Tests: tests/cma-logic.test.js + tests/cma-ui.test.js + tests/cma-contract.test.js, all registered in tests/REQUIRED_NODE_TEST_FILES.txt (3 new lines after tests/gutenberg-contract.test.js).
- index.html: exactly 2 new defer tags (`cma-logic.js`, `cma-ui.js`) right after `gutenberg-ui.js`.
- Existing shared classes only (briefing-card, briefing-input, feed-list, button); no new CSS, no new storage keys, no timers.

Local sandbox harness: run on the exact authored/pushed bytes (results in the PR description). Local npm test / check-v1-source.sh / run-core-tests.sh / Gradle NOT RUN (no toolchain in this environment; covered by PR CI). Physical device / browser: NOT TESTED.

Work by: Vibe
Model: GLM 5.3 Flash
Tooling: GitHub connector (get_file_contents, push_files, pull_request_read, merge_pull_request), run_typescript sandbox harness, web_search.open_url live probe
Timestamp (UTC): 2026-12-17T12:15:00Z
