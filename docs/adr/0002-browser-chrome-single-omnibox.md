# ADR 0002: Browser chrome as one omnibox with a grouped overflow sheet

- Status: Accepted for Phase 2A of the UI rebuild; Phase 2B (toolbar auto-hide, extensions pass) open.
- Date: 2026-12-11
- Related: `REBUILD_PLAN.md` Phase 2, owner rebuild brief (2026-12-11), `BrowserToolsSheetPolicy`,
  `BrowserAddress.SearchEngine`, `AiSiteCatalog`.
- Scope: the Android browser chrome in `MainActivity.java`. It does not change storage,
  network policy, the updater or the app identity.

## Context

The pre-rebuild browser workspace had grown three competing navigations inside one screen: a
`Go` button next to an editable address field, an `ⓘ` privacy disclosure row, a bottom strip of
search-engine chips, an AI-site chip strip, a duplicate search pill on the start page, and a
toolbar holding further actions. `check-v1-source.sh` and its sibling Python guards pinned each
of those surfaces by literal string, so the chrome could not shrink without failing the guard
suite, and a shrinking chrome left orphaned helpers (`browserSiteButton`,
`browserSearchShortcutButton`, `browserHomeSearchPill`) that still compiled but were never
called. During the same change the start page's provider rail was built by
`browserHomeProviderRail()` but never attached to the view tree, so engines and AI sites were
unreachable from home.

Requirements that drove the decision:

- One, and only one, text field in the browser workspace; it must be the real address input
  (IME, selection, autofill behave normally), not a look-alike that forwards taps.
- Every engine and AI destination stays reachable in at most two taps from the browser.
- No control may be duplicated on screen, and no helper may be left unreferenced.
- The guard suite must keep pinning the contract, not a layout that the rebuild intends to change.
- Offline/online policy, HTTP labelling and the HTTPS-only updater are out of scope and must not
  move.

## Options considered

| Option | Strengths | Costs and risks | Disposition |
|---|---|---|---|
| Keep the chip strips and add the new controls | Nothing is lost; guards stay untouched | Chrome keeps growing on a phone; duplicated entry points; the exact clutter the owner asked to remove | Rejected |
| One omnibox plus a flat `⋮` list of ~15 actions | Smallest code change | Long unscannable menu; destructive and everyday actions sit side by side | Rejected |
| One omnibox plus a grouped tools sheet driven by a pure policy (`BrowserToolsSheetPolicy`) | Scannable groups, one action id space, testable without Android, wording in one place | One new indirection; group order becomes a contract the smokes must pin | Accepted |
| Bottom navigation for browser actions | Familiar on tablets | Collides with the app's own `bottomNavigationBar` and with gesture navigation insets | Rejected |

Engine selection was considered separately: a `Spinner` (already present, invisible, kept only
for state sync), a dialog picker, and a chip strip. The dialog picker won because the spinner is
unusable at 12 sp on a phone and the chip strip was the clutter being removed. The picker, the
start-page rail and the tools sheet all call one handler, `handleBrowserEngineShortcutTap`, so
they cannot diverge.

## Decision

1. The browser top bar is a single row: circular engine badge → omnibox → round submit arrow
   (visible only while the field has text) → `⋮`. The `Go` button, the `ⓘ` row, both chip strips
   and the duplicate home search pill are removed.
2. The privacy disclosure is no longer a chrome button; it is stored in
   `browserPrivacyDisclosure` and opened from the sheet's `privacy_details` action.
3. The overflow menu is generated from `BrowserToolsSheetPolicy` groups
   (AI sites, Page, Find, Library, Privacy & settings, Navigation) with labels from
   `BrowserToolsSheetLabels`.
4. The engine badge opens `showSearchProviderPicker()`. Engine taps go through
   `handleBrowserEngineShortcutTap(engine)`; AI-site taps go through
   `handleBrowserSiteShortcutTap(entry)`, which uses the shared `AiSiteCatalog`.
5. The start page is a wordmark, one hairline search affordance that focuses the real omnibox,
   one quick-access row with vector icons (History, Bookmarks, Downloads, Extensions) and the
   provider rail attached after it.
6. Guards describe the contract, not the removed chrome: exact tool-group order
   (`BrowserUxSpeedPolicySmoke`), the shared handlers (`check-browser-catalog.py`,
   `check-v1-source.sh`), the rail being attached (`check-v1-source.sh`,
   `check-browser-catalog.py`), the disclosure reached from the sheet
   (`check-bottom-navigation.py`, `check-v1-source.sh`) and the nav-button press background
   pinned by region (`check-press-feedback.py`). A removed surface is asserted *absent* so it
   cannot creep back.

## Consequences

- Positive: one text field and one overflow; every engine and AI site stays within two taps;
  sheet wording and grouping are unit-testable host-side without an emulator; the guard suite now
  fails when a surface is removed *and* when it silently returns.
- Negative: the group order and the action ids are a compatibility contract — adding a group
  fails `BrowserUxSpeedPolicySmoke` until the expected list is updated deliberately. That is
  intended, but it means any future menu addition is a two-file change.
- Neutral: the legacy `Spinner` stays constructed but hidden so existing state restoration keeps
  working; it is not a user-facing control.
- Not covered: scroll-driven toolbar auto-hide and the extensions-page guidance pass (Phase 2B),
  and any runtime/device verification — none of it ran here (no emulator or device).

## Verification

Source-level only, on the working tree of 2026-12-11: `./gradlew assembleDebug` (BUILD
SUCCESSFUL), `:app:testPlayDebugUnitTest` (NO-SOURCE — the app module has no JVM unit tests),
`sh android-app/tools/check-v1-source.sh` (exit 0, all host smokes PASS) and `npm test`
(3102 pass, 0 fail, 0 skipped). Device behaviour: NOT TESTED.

Work by: ML AI Code agent
Model: Opus 5.5R
Tooling: Bash, Edit, Write, Gradle wrapper, npm
Timestamp (UTC): 2026-12-11T19:36:08Z
