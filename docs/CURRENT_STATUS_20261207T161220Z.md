# Daymark engineering status — 2026-12-07T16:12:20Z

The **v1.8 production release exists and is verified**. This snapshot closes the notification
detailing work and the release path. It follows
[the notification-detailing snapshot](CURRENT_STATUS_20261125T170147Z.md).

## Release state (verify live before acting)

- `main` = `f93eee4e` ("polish(web): card-draw glass press + success flash + image polish (#999)").
- App identity/version in source: `com.abrar.daymark`, `versionName` = `1.8`, `versionCode` = `15`,
  `targetSdk` = 36, `minSdk` = 26.
- Tag `v1.8` → `7fb7f98b`, which is an ancestor of `main`.
- **GitHub Release `v1.8` exists as a DRAFT** (not published) with exactly one asset:
  `Daymark-v1.8-githubSideload.apk`, 1 492 127 bytes,
  SHA-256 `31dd1d35b28ea9689093fbb5cd6f7a277e46b62c8b0966bcfe72f53569e0d4e2`.
- Published release is still **v1.5** (2026-10-23). The owner publishes the v1.8 draft after
  physical-device acceptance, which is the repository's standing policy.

## The release that the workflow could previously never create

Production run `45954677286` (tag `v1.8`, commit `7fb7f98b`) is **`success`**, and every step
in it passed:

| step | result |
|---|---|
| Check out exact tag / Verify production tag is on main | success |
| Install locked Node dependencies and run repository tests before signing | success |
| Run source and host regression checks before signing | success |
| Validate signing secrets / Restore production keystore | success |
| Build signed production APK and AAB | success |
| Verify package, version, and signing identity | success |
| Cold-launch signed production APK on Android 10 (API 29) emulator | success |
| Cold-launch signed production APK on Android 16 (API 36) emulator | success |
| Upload verified release payload | success |
| **Create or verify draft release for owner-device acceptance** | **success** |

This is the first successful production run in the repository's history: the v1.4, v1.5, v1.6 and
v1.7 runs all ended at or before this last step.

**Root cause (now fixed).** `fetch_release_by_tag()` ends with
`jq -e '[.[] | select(.tag_name == $tag)][0] // empty'`. `jq -e` exits **4** when the expression
produces no result at all, which is exactly the "no release carries this tag" case. The function
documents that it returns **1** for "not found", and the caller treats only 1 as "not found", so
the `gh release create --draft --verify-tag` branch was unreachable and every first release died
with "Could not query existing releases (exit 4)". The bug had been present since `37a2895d`.
The fix maps jq's status explicitly (`0` → found, `4` → not found/reported as 1, anything else →
a genuinely failed query/reported as 2) and leaves the duplicate-tag guard, the draft-only policy
and every other gate untouched. It landed as **PR #969** (`5cbbe448`) and is functionally identical
to the fix that was prepared locally as `1550fb90` — only the local variable name and the comment
wording differ.

## Independent verification of the released APK

The asset was downloaded and checked outside the workflow:

- SHA-256 = `31dd1d35b28ea9689093fbb5cd6f7a277e46b62c8b0966bcfe72f53569e0d4e2` — **matches the
  release notes, the release body and the asset digest** `sha256:31dd1d35…`.
- Size = 1 492 127 bytes — matches the asset size.
- `aapt2 dump badging`: `package: name='com.abrar.daymark' versionCode='15' versionName='1.8'`,
  `minSdkVersion:'26'`, `targetSdkVersion:'36'`, launchable activity
  `com.abrar.daymark.SplashActivity`.
- `apksigner verify --print-certs`: signer certificate SHA-256 =
  `ad6be60bd89c076c2d3985ec20c30533dd9ff10e07418d64ad1d825418030580` — **the pinned production
  signer**, unchanged. APK Signature Scheme v2 verified; v1/v3/v4 not used.

## Notification-panel detailing (PR #964 → `4696f743`, in the released build)

- **Tapping a reminder notification opens that exact task.** The notification carries the task ID;
  the action is routed like the other shade actions, so a cold start from the shade waits for the
  encrypted store and then opens the task instead of an empty editor.
- **The row says what is due** — a subtext with the due day (`Due today`, `Overdue Nov 3`,
  `Due Nov 5`), the due time when the task has one, and the priority. The expanded text names the
  task and explains what tapping does.
- **A locked screen shows a readable row.** The reminder and the focus-session notification both
  carry a neutral public version, so a private notification is not an empty row and the task text
  stays private. `NotificationManager.getActiveNotifications()` calls
  `getAppActiveNotifications()`, which returns the notification **as the app posted it** with its
  private extras intact; the public version is substituted only in SystemUI at display time, and
  the server-side redaction path applies only to untrusted notification listeners. The app's own
  reconciliation (`EXTRA_TASK_ID`, `EXTRA_FIRE_INSTANT`) and the focus presentation signature
  therefore read exactly what they read before.
- **The snooze copy cannot drift** — the choices named in the text come from the same
  `ReminderSchedulePolicy` that builds the buttons.
- **The channel explains itself** in Android's system settings.
- **The app stops promising what it cannot deliver** — the task editor and
  `Settings → Notifications` report the live notification state and link to the system settings.
- **A test notification** (`Settings → Notifications → Send a test notification`) posts one sample
  reminder through the user's own channel and sound. It never touches a task or an alarm.

Guards were updated in the same change and are **stricter, not weaker**: the reminder-lifecycle
guard pins the task-routing action, the subtext, the public version, the policy-derived snooze copy,
the channel description, the notification-state helpers and the Settings entries, and it forbids
the old hardcoded snooze strings; the focus guard pins the focus public version. Every new pin has
a matching removal test in `run-check-guard-tests.sh`.

## CI note: the "Focus runtime API 36" flake

That check failed three times on the notification branch and once on PR #960, always with
`notificationPublished=true` but `observed=missing`. It is a **pre-existing flake**, not a
regression: the same assertion fails on `feat/search-filters-verticals-vibe-20261121`
(`44852653224`) and `feat/browser-feedback-privacy-20261120` (`44807671831`), both of which
predate this work. The instrumentation helpers `awaitNotificationState` / `awaitNotificationTitle`
poll **20 times with a 100 ms sleep** — a **2 second** window — which a loaded API 36 emulator
regularly exceeds; API 29 passes consistently. **Recommended follow-up (not done here, because it
is a shared cross-cutting test):** widen that await window so the notification-observation race
stops blocking merges. It is a timing fix, not a weakening of the assertion.

## Verification labels

- Host tests: **PASS** — `npm test` 1987/1987 on the notification head.
- Android host/source checks: **PASS** — `sh android-app/tools/check-v1-source.sh` exit 0 on the
  exact head, including the updated notification guards.
- Local Android build: **PASS** — `assembleGithubSideloadDebug` (official Gradle 8.13, API 36),
  `versionCode 15 / versionName 1.8`.
- Android CI: **PASS** — 8/8 workflows green on the notification head once the flaky emulator check
  was re-run on the same tree.
- Production release workflow: **PASS** — run `45954677286`, all steps success, including the
  signer/identity gate, the API 29 and API 36 cold-launch gates and the draft-release step.
- Signed-artifact verification: **PASS** — SHA-256, size, package, version, minSdk/targetSdk,
  launcher activity and signer certificate re-checked outside the workflow.
- Physical-device / emulator acceptance by the owner: **NOT TESTED**.

## Still open for the owner

1. Install the v1.8 draft asset on a real device, check the reminder notification (tap → the right
   task, the due/priority subtext, the locked-screen placeholder) and the focus-session
   notification, then publish the draft.
2. Consider widening the focus-notification await window in the emulator instrumentation so CI stops
   failing intermittently on unrelated branches.
3. `v1.6` and `v1.7` still exist as tags without releases. They are harmless, but they are the
   two tags whose runs died at the release step that now works.

---
Work by: MCode (minimax Code)
Model: MiniMax-M3.1-Flash
Tooling: git, Gradle 8.13, Android SDK API 36 (build-tools 36.0.0), JDK 17, Node 22, python3, curl, aapt2, apksigner, GitHub REST API
Timestamp (UTC): 2026-12-07T16:12:20Z
