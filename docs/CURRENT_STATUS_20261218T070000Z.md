# Daymark engineering status - 20261218T070000Z

Keyless daily verse glance card (bible-api.com), branch feat/verse-card-vibe-20261218.

## Feature
- Added verse-logic.js (DaymarkVerse) + verse-ui.js (DaymarkVerseUi): a keyless daily verse card at #verse-card, mounted after #music-card.
- Endpoint: https://bible-api.com/{encodeURIComponent(reference)}?translation={web|kjv|bbe} (LIVE PROBE PASS on all three translations: John 3:16 default web, Psalms 23:1-2 kjv, John 1:1 bbe; unknown passages answer HTTP 404, classified honestly).
- On-device sanitize BEFORE fetch: control characters refused (never collapsed), whitespace collapsed, 1-60 chars letters/digits/space/basic punctuation, encodeURIComponent. Translation comes from a pinned 3-entry public-domain whitelist checked BEFORE the URL is built (non-whitelisted ids can never reach the request).
- Fail-closed parse: envelope must be an object with a clean bounded reference (1..120) and a non-empty verses array capped at 20; per verse book_id (1..8 A-Z/0-9), book_name (1..80), integer chapter 1..500 and verse 1..500, text (1..1500) are all REQUIRED (dirty entries reject the payload, fail-closed); translation_id/name REQUIRED; optional translation_note degrades to null when dirty.
- Honest rendering: reference line, per-verse book chapter:verse + text lines in passage order, translation name + public domain line, pinned bible-api.com source link; HTTP 404 = honest "passage could not be found" with an example reference; empty verse arrays are malformed, not a silent success.
- 256KB bounded read, no-store/credentials-omit/no-referrer/redirect-error/Accept-JSON, 10s abort + clearTimeout finally, busy guard, stateless, nothing saved.

## Files
- verse-logic.js, verse-ui.js (new), tests/verse-logic.test.js (19), tests/verse-ui.test.js (14), tests/verse-contract.test.js (10) = 43 tests, all registered in tests/REQUIRED_NODE_TEST_FILES.txt.
- index.html: 2 defer tags right after music-ui.js. docs/AGENT_STATUS.md: top entry. This snapshot.

## Check ledger (honest)
- Local sandbox harness (node:test/assert/fs/path shims on exact authored bytes): see AGENT_STATUS entry for the final count on pushed bytes.
- LIVE PROBE PASS via open_url (envelope shape default web + kjv + bbe translations; HTTP 404 verified for an unknown reference).
- Local npm test / check-v1-source.sh / run-core-tests.sh / Gradle: NOT RUN (no full toolchain in this environment; covered by CI).
- Browser/device: NOT TESTED. Physical device: NOT TESTED.
- MainActivity untouched; no new manifest permissions, services, or storage keys.

Work by: Vibe (autonomous feature engineer)
Model: GLM 5.3 Flash
Tooling: Mistral Vibe run_typescript + GitHub MCP connector
Timestamp (UTC): 2026-12-18T07:00:00.000Z
