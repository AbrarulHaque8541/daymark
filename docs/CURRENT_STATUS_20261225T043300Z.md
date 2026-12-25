# Daymark status snapshot — 2026-12-25T04:30Z run (Vibe / GLM 5.3 Flash)

## What this run did

1. **Main red fix (PR #1044).** Live main `18f6b3c5` shipped `index.html` as a 23-byte
   placeholder (`FULL_INDEX_CONTENT_HERE`) after commit `7098c4a3` deleted all 889 lines
   and `18f6b3c5` replaced the single remaining line; contracts #3582 and Android CI #4352
   both failed on that head. PR #1044 restored the exact CI-green `afa5d8dd` bytes
   (63,992 B, 890 lines) and re-applied the intended Cycle A change as one focused line:
   `<link rel="stylesheet" href="final-space-polish.css">` right after
   `openalex-polish.css` (the `final-space-polish.css` file itself was already intact on
   main at 5,203 B). Staged fix: 64,048 B, 891 lines, byte-verified before push.
   Head `610696b8`. PR CI: contracts #3583 completed successfully (1m54s); Android CI
   #4353 and Android PR device-test validation #3162 monitored to conclusion (see the
   PR/merge report for their final state).

2. **Feature: keyless Yu-Gi-Oh! card spotlight glance card.** New `yugioh-logic.js`
   (DaymarkYugioh) + `yugioh-ui.js` (DaymarkYugiohUi, card mounts after #final-space-card)
   + `tests/yugioh-{logic,ui,contract}.test.js` (39 node tests: 14 + 14 + 11),
   2 defer tags right after `final-space-ui.js` in index.html, 3 REQUIRED lines after
   `tests/final-space-contract.test.js` in tests/REQUIRED_NODE_TEST_FILES.txt.

## Feature contract

- Single pinned constant endpoint `https://db.ygoprodeck.com/api/v7/randomcard.php`
  (Yu-Gi-Oh! Pro API, keyless, no account; LIVE PROBE PASS on the real random-card
  envelope: Wisdom-Eye Magician, id 72714461). NO user text input: the contract test
  asserts `encodeURIComponent` is ABSENT from the logic source and every network host
  literal is pinned to db.ygoprodeck.com / images.ygoprodeck.com / ygoprodeck.com.
- Fail-closed parse: `{data:[...]}` envelope 1..20 entries; per card REQUIRED integer id
  1..1e9, clean bounded name (<=80), clean type (<=80), clean bounded description
  (<=2000); OPTIONAL race, frameType, atk/def (0..100000), level (0..13) degrade to null
  (the real API serves the string `?` for spell/trap stats — accepted as null);
  set list caps at 5 clean "name - rarity" lines and degrades to null; artwork pinned to
  `https://images.ygoprodeck.com/img/cards/` with jpg/png only, no doubled slash, dirty
  artwork degrades to null. Dirty entries are DROPPED with an honest count; a payload
  with zero clean entries is refused. Deterministic local pick via injectable rng.
- 256KB bounded read via response-body-logic, no-store/omit/no-referrer/redirect-error/
  Accept-JSON, 10s abort + clearTimeout finally, busy guard, lazy no-referrer image,
  nothing saved on the device. Graceful offline behavior: typed friendly errors rendered
  in the status line, previous content stays untouched.

## Verification ledger for this run

- Local sandbox harness on the exact staged bytes: yugioh logic 14/14, ui 14/14,
  contract 11/11 = 39/39 PASS (one real test-fixture timing bug found and fixed
  pre-push: the submit-handler test awaited the fire-and-forget load).
- `npm ci` / `npm test` / `check-v1-source.sh` / `run-core-tests.sh` / Gradle: NOT RUN
  locally (no Android/Node toolchain in this environment; covered by PR CI).
- Browser/device: NOT TESTED.
- MainActivity untouched; no new permissions/services/storage; app identity untouched.
