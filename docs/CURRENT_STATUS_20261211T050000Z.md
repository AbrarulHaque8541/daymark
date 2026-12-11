# Daymark engineering status — 2026-12-11T05:00:00Z

- **Scope:** `feat(web)` — keyless Rick and Morty multiverse character glance card for the web prototype (issue #348 ladder follow-up), branch `feat/rnm-card-vibe-20261211`, base main `68f5ed83c1da9ef0d6ccbd865d1df4eb7d72f1ae`.
- **Feature:** `rnm-logic.js` (`DaymarkRnm`) + `rnm-ui.js` (`DaymarkRnmUi`), stateless keyless character spotlight on the public Rick and Morty API (`https://rickandmortyapi.com/api/character/{id}`, no API key, no account, no maintainer backend).
- **Behavior:** fail-closed parse (url must equal the pinned endpoint + requested id, clean name/status/species/gender, pinned avatar `.jpeg` shape, pinned location/episode links, dirty optional type or place dropped never invented, honest truncation flags name 100 / details 60 / type 60 / places 120, episode list bounded to 80), local random draw with injectable rng pinned to the verified 1..826 id range, labelled portrait rendered lazily with no-referrer, 256KB bounded read, `no-store`, `credentials: omit`, `referrerPolicy: no-referrer`, `redirect: error`, Accept JSON header, 10s AbortController + `clearTimeout` in `finally`, busy guard, `#rnm-card` inserted after `#rhyme-card`, zero timers, nothing saved on the device.
- **Wiring:** `index.html` +2 defer tags after `rhyme-ui.js`; `tests/REQUIRED_NODE_TEST_FILES.txt` +3 `rnm` lines after the rhyme lines.
- **Tests:** `tests/rnm-logic.test.js` (19) + `tests/rnm-ui.test.js` (16) + `tests/rnm-contract.test.js` (7) = 42 tests; sandbox harness 42/42 PASS on the exact authored bytes.
- **Live probe:** PASS — character 1 (Rick Sanchez) and 826 (Butter Robot) returned HTTP 200 over HTTPS; 827 returned 404, pinning the 1..826 range.
- **NOT RUN:** local `npm ci`, `npm test`, `sh android-app/tools/check-v1-source.sh`, `sh android-app/tools/run-core-tests.sh`, Gradle builds (no Android toolchain in this environment; covered by PR CI).
- **NOT TESTED:** browser and physical-device interaction with the card.
- **Agent:** Vibe / GLM 5.3 Flash, scheduled run without desktop-app access.
