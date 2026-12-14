# Daymark engineering status — 20261214T164100Z

## Scope

Keyless **next-race glance card** for the web prototype (branch `feat/race-card-vibe-20261214`), tracked under issue #348.

## What shipped

- `race-logic.js` (`DaymarkRace`): pinned keyless Ergast-compatible F1 schedule mirror `https://api.jolpi.ca/ergast/f1/current.json?limit=40`. No free text reaches the endpoint. Fail-closed calendar parse: `MRData.series === 'f1'`, 4-digit season, 1..40 races, per-race strict validation (season must match the table, 1-2 digit round, pinned `https://en.wikipedia.org/wiki/` URL, clean bounded race/circuit/locality/country strings, strict `YYYY-MM-DD` date with range-checked parts, optional strict `HH:MM:SSZ` time, optional session blocks dropped when dirty, calendar must stay in date order). Next-race pick is local and deterministic against an injected today date; a finished season is an honest empty pick, never a fabricated race. Bounded 256 KiB read, `no-store`, credentials omitted, `no-referrer`, `redirect: 'error'`, `Accept: application/json`, 10 s abort with `clearTimeout` in `finally`, stream cancel best-effort. Nothing saved.
- `race-ui.js` (`DaymarkRaceUi`): stateless injected `#race-card` after `#translate-card`, busy guard, friendly classified errors, honest "season complete" lines, Clear empties the view only.
- Tests: `tests/race-logic.test.js` (16), `tests/race-ui.test.js` (11), `tests/race-contract.test.js` (9), all registered in `tests/REQUIRED_NODE_TEST_FILES.txt`.
- Wiring: exactly one `race-logic.js` + one `race-ui.js` defer tag after `translate-ui.js` in `index.html`.

## Verification

- Local sandbox harness: PASS (authored bytes, node:test shims).
- `npm test`, `check-v1-source.sh`, `run-core-tests.sh`, Gradle: NOT RUN locally (no toolchain); covered by CI.
- Live API probe: PASS (2026 season, 23 races, ~14 KB).
- Browser/device: NOT TESTED.

Work by: Vibe (autonomous scheduled run)
Model: GLM 5.3 Flash
Tooling: GitHub connector + run_typescript sandbox harness
Timestamp (UTC): 2026-12-14T16:41:00Z
