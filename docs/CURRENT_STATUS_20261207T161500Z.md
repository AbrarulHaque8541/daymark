# Daymark engineering status — 20261207T161500Z

Keyless next-rocket-launch glance card for the web prototype (branch feat/launch-card-vibe-20261207).

- New modules: launch-logic.js (DaymarkLaunch) + launch-ui.js (DaymarkLaunchUi), #launch-card inserted after #card-draw-card.
- Endpoint: https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=1&mode=list&hide_recent_previous=true (Launch Library 2, no API key, no account, family-safe).
- Fail-closed parse: object envelope with exactly one results entry; required clean non-empty name + status.name; NET must be exact ISO-8601 UTC (YYYY-MM-DDTHH:MM:SSZ) with calendar sanity (Feb 30 / month 13 / hour 25 rejected); optional lsp_name/mission/pad/location null-tolerant with disclosed caps 80/200/80/120; name cap 120; status cap 60.
- Images only from the pinned https://thespacedevs-prod.nyc3.digitaloceanspaces.com/media/ space, else no image renders; 300-char link cap.
- Countdown via describesCountdown (injectable now in UI): T-minus days/hours/minutes, underway-or-complete after T-0.
- 256KB bounded read via response-body-logic, no-store, stream cancel in finally, busy guard, zero timers, nothing saved on device.
- Tests: 15 logic + 17 UI + 5 contract = 37, all authored and harness-verified on exact bytes; registered in tests/REQUIRED_NODE_TEST_FILES.txt after tests/card-draw-contract.test.js.
- index.html: two defer script tags after card-draw-ui.js.
- MainActivity untouched; no new manifest permissions, services, or storage keys.

Local checks: NOT RUN (no toolchain in the scheduled environment; covered by CI). Browser/device: NOT TESTED.
