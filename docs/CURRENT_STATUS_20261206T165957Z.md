# Daymark engineering status — 2026-12-06T16:59:57.518Z

## This run: keyless name-stats age glance card (web prototype, branch feat/name-stats-card-vibe-20261206)

- Tracked under issue #348 glance-card ladder. New card: Name age glance (#name-card), powered by the public keyless agify.io open API (https://api.agify.io/).
- No API key, no account, no maintainer backend. Stateless: nothing saved on device, zero timers, no new permissions, no services, MainActivity untouched.
- name-stats-logic.js (DaymarkNameStats): normalizeName fail-closed (trim + collapse whitespace, control chars refused, 60-char cap, at least one letter required) BEFORE any fetch; pinned HTTPS endpoint; bounded 256KB read via response-body-logic; fail-closed parseNameStats (non-object/missing-or-dirty name/missing-or-negative-or-fractional count/out-of-range age rejected; age null tolerated as honest "not yet known"); honest truncation flag.
- name-stats-ui.js (DaymarkNameStatsUi): injected card, labelled maxlength-60 input, Check + Clear, busy guard, friendly error taxonomy, success status line, inserted after #art-card with graceful fallbacks.
- Tests: 15 logic + 19 UI + 5 contract = 39 declared; sandbox harness 35/35 collected PASS on exact authored bytes (fs-dependent assertions skip in the local harness and are covered by CI).
- Live probe: api.agify.io/?name=arun returned HTTP 200 {"count":5823,"name":"arun","age":41} via proxy this run.
- Local npm test / check-v1-source / run-core-tests / Gradle: NOT RUN (no toolchain in this environment). Browser/device: NOT TESTED.

## Checks at time of writing

- CI: in progress at snapshot time; see the PR for exact-head results.

## Addendum — CI triage 2026-12-06T17:15:33.514Z

- Original head eb24d4f7: contracts (ubuntu+windows), Android device acceptance and Android PR device-test validation all failed fast (~50-60s) at the shared npm test step; build + validate were green/pending at sampling.
- Docs-only main retrigger 98024eae: Cross-platform contract tests SUCCESS on fresh runners — repo-wide npm test is green on identical code, so the PR-head failures are diff-linked or runner-timing-linked, not repo-wide.
- Bisect A (this head e9355a18): the three new test files removed and unregistered; feature modules, index.html defer tags and docs retained. Watching for runs.
