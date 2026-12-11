# Daymark engineering status — 2026-12-11T16:27:00Z

## feat(web): keyless asteroid close-approach glance card for the web prototype

Branch: feat/asteroid-card-vibe-20261211 (base main aeaefa7420a912e8cfe5ddd0386f5e8a2e731040, the PR #1010 RnM merge, exact-head CI verified 6/6 green by the merge run).

Refs #348.

### What shipped

- asteroid-logic.js (DaymarkAsteroid) + asteroid-ui.js (DaymarkAsteroidUi): stateless keyless asteroid close-approach glance card on the public NASA/JPL SBDB Close Approach Data API (ssd-api.jpl.nasa.gov/cad.api, no API key, no account, no maintainer backend; live probes PASS: dist-max=0.05 returned count 69 with the pinned 11-field envelope, Mars/le-systeme and other candidates were probed and rejected or unreachable).
- Fail-closed parse: the fields header must be exactly the pinned 11 names (des, orbit_id, jd, cd, dist, dist_min, dist_max, v_rel, v_inf, t_sigma_f, h) in order; count must be an integer 0..500 equal to data.length; every row must have 11 columns with a clean designation (raw <= 40, display cap 20), digit orbit id, Julian date in 2400000..2600000, a pinned YYYY-Mon-DD HH:MM timestamp (char-code validated, real month names, minute/hour bounds), strict numeric strings in physical bands (AU 0..1, velocities 0..200 km/s, H 0..40 or empty string as the honest unknown), and a clean time sigma. Any dirty value rejects the whole payload.
- Request hardening: the only query parameter is dist-max from a pinned whitelist (0.05 / 0.1 / 0.2 AU, default 0.05); garbage choices throw before any fetch; no user free text ever reaches the endpoint. 256KB bounded read via response-body-logic, cache no-store, credentials omit, referrerPolicy no-referrer, redirect error, Accept application/json, 10s AbortController + clearTimeout in finally, stream cancel best-effort, honest classified error copy.
- Ranking is local: rows are sorted nearest-first on device and capped at 5 shown with an honest omitted-count line; distance is shown in AU (4dp, half-away-from-zero) and whole km at 149597870.7 km/AU; velocity 1dp; per-record SBDB lookup links are pinned to https://ssd.jpl.nasa.gov/ with encodeURIComponent.
- UI: injected #asteroid-card after #rnm-card (same ensureCard/attach lifecycle as rnm-ui.js), labelled 3-option distance select, busy guard with disabled button + select, aria-live status, zero timers, nothing saved (no storage keys anywhere).

### Tests

- tests/asteroid-logic.test.js (16), tests/asteroid-ui.test.js (12), tests/asteroid-contract.test.js (8): 36/36 PASS in the sandbox harness on the exact bytes pushed, with the real response-body-logic.js from main and the modified index.html + REQUIRED_NODE_TEST_FILES.txt in memory.
- Sandbox harness notes: node:test/assert shims + TinyDecoder TextDecoder shim; backslash-free regex handling.

### Wiring

- index.html: 2 defer script tags right after rnm-ui.js.
- tests/REQUIRED_NODE_TEST_FILES.txt: 3 asteroid lines right after tests/rnm-contract.test.js.

Work by: Vibe
Model: GLM 5.3 Flash
Tooling: GitHub connector (github_app MCP), run_typescript sandbox harness
Timestamp (UTC): 2026-12-11T16:27:00Z
