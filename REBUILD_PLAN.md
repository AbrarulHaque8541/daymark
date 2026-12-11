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

- [ ] Declutter the browser top bar: one omnibox, no Go button, no `i`/`!` duplicates, no
      second search bar; three-dot menu at the top-right of the address bar.
- [ ] Engine logo inside the address bar opens a picker (DuckDuckGo, Google, Bing, Brave,
      Startpage, Claude, Gemini, add engine); remove duplicated engine chip rows.
- [ ] Vector icons for History, Bookmarks, Downloads, Extensions; tabs/settings/AI in one bar
      or the overflow menu.
- [ ] Full-viewport WebView with smooth toolbar auto-hide and an optional quick engine strip.
- [ ] Real Android downloads (DownloadManager + DownloadListener) with a working Downloads
      list; rebuilt Extensions page with format guidance, validation and working toggles.

Acceptance: a search opens full-screen, the engine can be switched from the address bar, a
file downloads to the device and appears in Downloads, and an extension installs and toggles.

## Phase 3: Settings and deep app polish

Goal: every setting is real, updates work against GitHub Releases, and nothing is clipped.

- [ ] "Check for updates" queries the GitHub Releases API for `AbrarulHaque8541/daymark`,
      compares versions and shows loading / up-to-date / download / error states.
- [ ] Task templates and every settings dialog: no overflow, no clipped labels, no keyboard
      overlap.
- [ ] Every setting persists and changes behaviour (appearance, text size, high contrast,
      accessibility, permissions, encrypted backup/restore, apps & services, browser settings);
      non-functional placeholders removed.
- [ ] Final audit of open GitHub issues with zero regressions.

Acceptance: each settings row visibly changes the app and survives a restart, and the update
check reports a truthful state against the live release list.
