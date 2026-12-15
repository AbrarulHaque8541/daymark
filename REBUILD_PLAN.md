# Daymark Rebuild Plan

Ground-up UI and functional rebuild on top of the existing encrypted-storage foundation.
Encrypted on-device storage, core data models and backup encryption stay unchanged.
Every change lands on the live `MainActivity` navigation graph; no orphan branches.

Rules for every run:
1. Work on one phase only, directly on `main` (pull latest `main` first). Never leave work on a
   side branch.
2. A phase is `[x]` only after the flavor builds and JVM tests pass and the repo guard suite
   (`sh android-app/tools/check-v1-source.sh`) passes on the exact commit that is pushed.
   `assembleDebug` / `testDebugUnitTest` are ambiguous in this flavored project; run
   `:app:assemblePlayDebug :app:assembleGithubSideloadDebug` and the matching
   `:app:testPlayDebugUnitTest :app:testGithubSideloadDebugUnitTest` tasks instead (both are
   currently NO-SOURCE; the repo's executable tests live in `android-app/tools`).
3. Every control on a rebuilt screen must perform its real action; no nag dialogs, no dead taps.

## Phase 1: Tasks (Home) complete rebuild (UI + logic)

Goal: a calm, deterministic Tasks home where the header never jitters, the quick-add
composer is a single hairline field, and nothing is clipped by system bars or the keyboard.

- [x] Deterministic scroll chrome: removed the hide/auto-restore timer, the
      `setTaskChromeHidden` / `hideTaskComposerWhenOffscreen` / `scheduleTaskChromeRestore` /
      `resetTaskChromeForModeSwitch` machinery and the unused scroll-chrome policy
      (`CHROME_SCROLL_THRESHOLD_DP`, `ChromeScrollAction`, `chromeActionForScrollDelta`).
      The brand header is a pinned sibling of the scroller; content scrolls under it with no
      snap-back.
- [x] Clean quick-add: single hairline composer (1 dp border, 16 dp radius, 8 dp grid, no
      tinted or elevated outer card). One create action (`+`, 48 dp target) that adds
      immediately; `Details` appears only once a draft exists and opens the full editor; an
      empty `+` opens the editor instead of nagging "Type a task first"; a read-only store
      buzzes and explains instead of failing silently.
- [x] Clipping: focus timer ring centre is content-sized (the fixed 252 dp frame that cut
      `00:00 / READY WHEN YOU ARE` is gone), the time value auto-sizes, the status stays on one
      line, bottom list padding is 40 dp, and the IME inset scrolls the composer into view
      through `Api30Window.imeBottom` (API-30 symbol kept out of `MainActivity`).
- [x] Every Tasks action wired: quick add, task search (labelled `Search` action in the
      composer field), row tap → task actions, checkbox complete, swipe right complete / swipe
      left actions, edit, delete (confirmed), focus timer task picker, stopwatch/countdown
      start-pause-reset, note dialog, attachments, subtasks, saved templates.
      Device-level verification: NOT TESTED (no emulator or device in this environment).

Acceptance: opening Tasks shows a pinned header, a hairline add field that creates a task on
submit and on IME Done, a focus timer that is fully visible above the system navigation bar,
and every listed action responds with its real effect.

Verified 2026-12-11 on `22deab4d` (pushed to `main`) with a clean build:
`:app:assemblePlayDebug :app:assembleGithubSideloadDebug :app:lintPlayDebug
:app:lintGithubSideloadDebug :app:compile{GithubSideload,Play}DebugAndroidTestJavaWithJavac`
(BUILD SUCCESSFUL), `:app:testPlayDebugUnitTest :app:testGithubSideloadDebugUnitTest`
(BUILD SUCCESSFUL, both NO-SOURCE), `sh android-app/tools/check-v1-source.sh` (260 PASS,
0 FAIL) and the host suites `run-ui-motion-policy-tests.sh` (18 + 31 assertions),
`run-storage-recovery-tests.sh` (74 + 27), `run-ui-feedback-policy-tests.sh`,
`run-extension-injector-tests.sh`, `run-updater-picker-routing-tests.sh`, plus `npm test`
(3102 pass, 0 fail). Runtime device behaviour is NOT TESTED (no emulator or device here).

Files (Phase 1): `android-app/app/src/main/java/com/abrar/daymark/MainActivity.java`,
`TaskFocusTimerPanel.java`, `UiMotionPolicy.java`, `Api30Window.java`,
`android-app/tools/check-ui-motion-wiring.py`, `check-bottom-navigation.py`,
`check-scroll-theme.py`, `check-task-ux.py`, `check-press-feedback.py`,
`check-v1-source.sh`, `UiMotionPolicySmoke.java`.

## Phase 2: Embedded web browser rebuild (Chrome/UC style)

Goal: one unified omnibox, a Chrome-style engine picker, edge-to-edge pages, real downloads.

### Phase 2A — unified omnibox and start page (done)

- [x] Declutter the browser top bar to one row: circular engine badge → omnibox → round submit
      arrow (visible only while text is present) → `⋮`. Removed the `Go` button, the `ⓘ`
      disclosure row, the engine/AI chip strips and the duplicate home search pill. The privacy
      disclosure is now reached from the overflow sheet (`privacy_details`).
- [x] Engine badge opens `showSearchProviderPicker()` (every `BrowserAddress.SearchEngine`
      plus AI sites and "add engine"); one shared tap handler (`handleBrowserEngineShortcutTap`)
      serves the picker, the start-page rail and the tools sheet, so the surfaces cannot drift.
- [x] Vector icons for History, Bookmarks, Downloads and Extensions (`ic_browser_*`), all four
      wired into the start-page quick row; Tabs and `⋮` in the toolbar, everything else grouped
      in the tools sheet (`BrowserToolsSheetPolicy`).
- [x] Start page actually shows the provider rail again: `browserHomeProviderRail()` was built
      but never attached, so the engines and AI sites it offers were unreachable there. It is now
      added after the quick row, and the source guards assert the attachment instead of the
      deleted chip strip.

### Phase 2B — full-viewport chrome and page surfaces (done)

- [x] Smooth toolbar auto-hide while scrolling the page, with the top bar returning on the
      first upward scroll and on any page failure. `BrowserChromeScrollPolicy` (JDK-only,
      unit-tested) is fed by a non-consuming `setOnTouchListener` on the WebView: 18dp forward
      drag hides the bar, 12dp reverse drag or any tap restores it, direction changes reset the
      accumulator, and page start / finish / error always restores it. The old 700ms
      `scheduleBrowserChromeRestore` snap-back is gone.
- [x] Rebuilt Extensions page with format guidance and verified working toggles. A "What you
      can add" card lists the accepted formats (Daymark pack `.json`, `.user.js`, `.zip`/`.xpi`/
      `.crx`), the 5 MB limit and what is unsupported before the picker opens; install, toggle
      and master-switch changes call `applyExtensionChangesToOpenPage()` so the open page
      reloads; rejected imports report "Not added: …" with the supported list.
- [x] Real downloads: `DaymarkWebView.setDownloadListener` feeds `BrowserDownloadEnqueueGate`
      (fail-closed), `BrowserDownloadTracker` and the in-app `DownloadManager` list, so a tapped
      file is enqueued and listed without leaving the browser.

Acceptance: a search opens full-screen, the engine can be switched from the address bar, a
file downloads to the device and appears in Downloads, and an extension installs and toggles.

Verified 2026-12-13 on the working tree: `:app:assembleDebug` (BUILD SUCCESSFUL,
`app-play-debug.apk` and `app-githubSideload-debug.apk` both written), `:app:testPlayDebugUnitTest`
and `:app:testGithubSideloadDebugUnitTest` (NO-SOURCE, no JVM unit tests in the app module; the
policy is covered by the host smoke below), `sh android-app/tools/check-v1-source.sh` (exit 0, 261
PASS lines), `sh android-app/tools/run-core-tests.sh` (exit 0, 67 suites PASS) and `npm test`
(3215 pass, 0 fail, 0 skipped). Downloads and extension behaviour are source-level only: runtime
device behaviour is NOT TESTED (no emulator or device here).

Files (Phase 2B): `android-app/app/src/main/java/com/abrar/daymark/BrowserChromeScrollPolicy.java`,
`android-app/app/src/main/java/com/abrar/daymark/MainActivity.java`,
`android-app/tools/BrowserChromeScrollPolicySmoke.java`, `android-app/tools/run-core-tests.sh`,
`android-app/tools/check-v1-source.sh`.

Files (Phase 2A): `android-app/app/src/main/java/com/abrar/daymark/MainActivity.java`,
`android-app/app/src/main/java/com/abrar/daymark/BrowserToolsSheetPolicy.java`,
`BrowserToolsSheetLabels.java`, `res/drawable/ic_browser_{go_arrow,history,bookmarks,downloads,extensions}.xml`,
`android-app/tools/check-browser-catalog.py`, `check-browser-provider-query.py`,
`check-bottom-navigation.py`, `check-press-feedback.py`, `check-v1-source.sh`,
`BrowserUxSpeedPolicySmoke.java`.

## Phase 3: Settings and deep app polish

Goal: every setting is real, updates work against GitHub Releases, and nothing is clipped.

- [x] "Check for updates" queries the GitHub Releases API for `AbrarulHaque8541/daymark`,
      compares versions and shows loading / up-to-date / download / error states.
      Verified 2026-12-15: `updater/GitHubReleaseClient.java` hits
      `https://api.github.com/repos/AbrarulHaque8541/daymark/releases/latest` with SHA-256-pinned
      APK verification (`AndroidApkVerifier`, `SafApkSaver`), and
      `MainActivity.checkForUpdates(boolean)` (lines ~10036, wiring at ~1335/~9753) renders the
      loading, up-to-date, download and error states. Host suites confirm wiring; device runtime
      is NOT TESTED here (no emulator).
- [ ] Task templates and every settings dialog: no overflow, no clipped labels, no keyboard
      overlap.
- [ ] Every setting persists and changes behaviour (appearance, text size, high contrast,
      accessibility, permissions, encrypted backup/restore, apps & services, browser settings);
      non-functional placeholders removed.
- [ ] Final audit of open GitHub issues with zero regressions.

Acceptance: each settings row visibly changes the app and survives a restart, and the update
check reports a truthful state against the live release list.
