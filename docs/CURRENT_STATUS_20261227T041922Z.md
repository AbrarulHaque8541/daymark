# Daymark current status snapshot

- Captured (UTC): 2026-12-27T04:19:22Z
- Main HEAD at branch time: 072e05a0 (a11y(web): announce Hogwarts character house in result for screen readers, Cycle A) — exact-head main CI verified green before branching (contracts #3604 + Android CI #4374).
- New in this run: keyless rocket-launch schedule glance card for the web prototype, powered by Launch Library 2 (https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=8&hide_recent_previous=true, free public API, no key, no account).
- Files: rockets-logic.js (DaymarkRockets), rockets-ui.js (DaymarkRocketsUi, card mounts after #hogwarts-card), tests/rockets-{logic,ui,contract}.test.js.
- Wiring: 2 defer script tags right after the hogwarts-ui.js tag in index.html; 3 REQUIRED lines after tests/hogwarts-contract.test.js in tests/REQUIRED_NODE_TEST_FILES.txt.
- Design notes: NO user text input (the request URL is one pinned constant); contract asserts encodeURIComponent ABSENT and ll.thespacedevs.com as the only network host. Fail-closed parse: a clean UUID-charset id, a clean bounded name (300) and a strictly calendar-checked 'YYYY-MM-DDTHH:MM:SSZ' net stamp (charCode-validated, no regex, real leap years, year 2000..2100) are the required core of each entry; status/provider/rocket/variant/pad/location degrade to null when dirty. Dirty entries are dropped with an honest count; zero survivors refuses the payload. Entries sort soonest-first locally; entry cap 8. 256KB bounded read, no-store/omit/no-referrer/redirect-error/Accept-JSON, 10s abort + clearTimeout finally, busy guard, nothing saved.
- Deliberately text-only card: the API serves mission artwork from a third-party CDN (thespacedevs-prod.nyc3.digitaloceanspaces.com), so no image URL is produced or rendered and the contract forbids an img element.
- Live probe: the pinned endpoint returned a well-formed upcoming-launches envelope (Electron | BlackSky Gen-3 7 first, 2026-12-27T12:15:00Z) via a direct fetch before implementation.
- Local checks: sandbox harness PASS 32/32 on the exact staged bytes (logic 11, UI 9, contract 12); npm test / check-v1-source / run-core-tests / Gradle NOT RUN locally (no toolchain in this environment; covered by CI on the exact head).
- Untouched: Android manifest, MainActivity.java, package id, signer pin; no new permissions, services, or storage keys.
