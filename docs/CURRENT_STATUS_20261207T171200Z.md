# Daymark engineering status — 2026-12-07T17:12:00Z

Finishes the browser tools sheet (the good half of PR #962), and records where the v1.8 release
stands. Follows [the v1.8 release snapshot](CURRENT_STATUS_20261207T161220Z.md).

## Current state (verify live before acting)

- `main` = `91b13aa7` ("feat(web): keyless elevation glance card for the web prototype (#1001)").
- App identity/version in source: `com.abrar.daymark`, `versionName` = `1.9`, `versionCode` = `16`,
  `targetSdk` = 36, `minSdk` = 26.
- Published release: **v1.5**. **v1.8 is a verified draft** with the signed APK
  (SHA-256 `31dd1d35b28ea9689093fbb5cd6f7a277e46b62c8b0966bcfe72f53569e0d4e2`), pending the owner's
  device acceptance.
- Open PRs: **#1002** (this branch).

## The browser tools sheet (PR #962, finished here)

PR #962 was reviewed on merit and its idea was judged good — a **grouped** browser overflow sheet is a
real improvement over a flat 23-item list. The idea was adopted; the implementation was not.

What #962 actually shipped:

- `BrowserToolsSheetLabels.java` (labels) and `BrowserToolsSheetPolicy.java` (grouping),
- `check-browser-tools-sheet-wiring.py` (a guard),
- `android-app/tools/patches/MainActivity.browser-tools-sheet.diff` — the **actual** change, left as
  an unapplied patch file.

So `main` carried dead code and an orphan guard: `check-browser-tools-sheet-wiring.py` was invoked
by **no** suite and failed when run by hand ("MainActivity must reference BrowserToolsSheetPolicy"),
because `MainActivity.java` referenced neither the policy nor the labels.

This change finishes it:

1. **The overflow menu is a grouped sheet** — Page / Find / Library / Privacy & settings /
   Navigation — built from `BrowserToolsSheetPolicy.groupsInOrder()` and labelled by
   `BrowserToolsSheetLabels`.
2. **Group headers are labels, not actions.** They are dimmed and bold, reported as disabled to the
   list, and inert when tapped. A row that looks tappable but does nothing is precisely the dead
   end this repository's UI passes have been removing, so the new surface must not introduce one.
3. **All 23 actions still work**, dispatched by action id through `dispatchBrowserToolAction()`
   instead of by a positional index. Back / Forward / Reload keep the honest "there is nothing to go
   back to" feedback, and owner decision **#222** is unchanged: the compact toolbar still has only
   new-tab / tabs / overflow.
4. **The menu follows the app palette and the user's text scale** instead of the platform default, so
   it is correct in night mode and respects the text-size setting.

### Guards

- `check-browser-tools-sheet-wiring.py` is now **wired into `check-v1-source.sh`**, so the sheet
  cannot silently regress.
- Four guards pinned the old flat list — `check-browser-downloads-shortcut.py`,
  `check-browser-diagnostics.py`, `check-browser-site-info.py` and
  `check-bottom-navigation.py` (owner decision #222). They now pin the **whole chain** instead of
  one literal: the action id must be in the policy, it must have a visible label, the menu must
  build from the policy and the label layer, and the host must dispatch it to the right handler.
  That is **stricter** than the old positional check — an action can no longer be dropped from the
  policy, renamed out of the labels, or left undispatched.
- New removal tests in `run-check-guard-tests.sh` prove the guards fail when the policy wiring, the
  label wiring or a single action is removed.

## CI reliability note (issue #613)

The `Focus timer Android emulator lifecycle` check fails intermittently on API 36 with
`notificationPublished=true` but `observed=missing`. The cause is now pinned down: the
notification observers in `DaymarkPlatformInstrumentation.java` poll **20 times with a 100 ms
sleep**, i.e. a **2 second** window, which a loaded API 36 emulator regularly exceeds while API 29
passes consistently. The same assertion fails on heads from 2026-11-20 and 2026-11-21 that predate
any notification change, so it is not a product regression. The evidence and a fix that widens only
the observation window — no assertion weakened, no phase skipped, no blind retry — are recorded on
[issue #613](https://github.com/AbrarulHaque8541/daymark/issues/613). The fix itself is **not** in
this change: it is a shared, cross-cutting instrumentation file and deserves its own focused PR.

## Verification labels

- Host tests: **PASS** — `npm test` 2784/2784 on this head.
- Android host/source checks: **PASS** — `sh android-app/tools/check-v1-source.sh` exit 0 on this
  head, including the newly wired tools-sheet guard.
- Local Android build: **PASS** — `assembleGithubSideloadDebug` (official Gradle 8.13, API 36),
  `versionCode 16 / versionName 1.9`.
- Android CI: **see the checks on PR #1002**.
- Signed-artifact verification: **PASS for v1.8** (run `45954677286`); the v1.9 artifact is
  produced by its own production run.
- Physical-device / emulator acceptance: **NOT TESTED**.

---
Work by: MCode (minimax Code)
Model: MiniMax-M3.1-Flash
Tooling: git, Gradle 8.13, Android SDK API 36, JDK 17, Node 22, python3, GitHub REST API
Timestamp (UTC): 2026-12-07T17:12:00Z
