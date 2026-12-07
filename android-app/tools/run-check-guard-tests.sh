#!/usr/bin/env sh
# Regression test for issue #196: source guards must fail when required wiring is absent.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
ACTIVITY="$ROOT/app/src/main/java/com/abrar/daymark/MainActivity.java"
PROVIDER="$ROOT/app/src/main/java/com/abrar/daymark/AttachmentContentProvider.java"
RECEIVER="$ROOT/app/src/main/java/com/abrar/daymark/TaskReminderReceiver.java"
SCHEDULER="$ROOT/app/src/main/java/com/abrar/daymark/TaskReminderScheduler.java"
POLICY="$ROOT/app/src/main/java/com/abrar/daymark/ReminderSchedulePolicy.java"
MANIFEST="$ROOT/app/src/main/AndroidManifest.xml"
RENDER_GATE="$ROOT/app/src/main/java/com/abrar/daymark/TaskListRenderGate.java"
FOCUS_PANEL="$ROOT/app/src/main/java/com/abrar/daymark/TaskFocusTimerPanel.java"
PLATFORM_TEST="$ROOT/app/src/androidTest/java/com/abrar/daymark/DaymarkPlatformInstrumentation.java"
REPEAT_HELPER="$ROOT/tools/platform-instrumentation-repeat.sh"
BACKUP=$(mktemp)
cp "$ACTIVITY" "$BACKUP"
PROVIDER_BACKUP=$(mktemp)
cp "$PROVIDER" "$PROVIDER_BACKUP"
RENDER_GATE_BACKUP=$(mktemp)
cp "$RENDER_GATE" "$RENDER_GATE_BACKUP"
restore() {
  cp "$BACKUP" "$ACTIVITY"
  cp "$PROVIDER_BACKUP" "$PROVIDER"
  cp "$RENDER_GATE_BACKUP" "$RENDER_GATE"
  rm -f "$BACKUP" "$PROVIDER_BACKUP" "$RENDER_GATE_BACKUP"
}
trap restore EXIT INT TERM

expect_fail_after_removal() {
  checker="$1"
  marker="$2"
  target="${3:-$ACTIVITY}"
  checker_arg="${4:-}"
  target_backup=$(mktemp)
  cp "$target" "$target_backup"
  MARKER="$marker" TARGET="$target" python3 - <<'PY'
import os
from pathlib import Path
p = Path(os.environ["TARGET"])
s = p.read_text(encoding="utf-8")
marker = os.environ["MARKER"]
if marker not in s:
    raise SystemExit(f"required marker not found in {p.name}: {marker}")
p.write_text(s.replace(marker, "REMOVED_BY_META_TEST"), encoding="utf-8")
PY
  if [ -n "$checker_arg" ]; then
    checker_ok=1
    python3 "$ROOT/tools/$checker" "$checker_arg" >/dev/null 2>&1 && checker_ok=0
  else
    checker_ok=1
    python3 "$ROOT/tools/$checker" >/dev/null 2>&1 && checker_ok=0
  fi
  cp "$target_backup" "$target"
  rm -f "$target_backup"
  if [ "$checker_ok" -eq 0 ]; then
    echo "FAIL: $checker exited 0 after removing required marker: $marker" >&2
    return 1
  fi
  echo "PASS meta: $checker fails when marker is missing"
}

expect_fail_after_removal check-text-scale.py "TextScalePolicy.combined("
WINDOW="$ROOT/app/src/main/java/com/abrar/daymark/Api30Window.java"
if [ -f "$WINDOW" ]; then
  expect_fail_after_removal check-window-insets.py "WindowInsets.Type.ime()" "$WINDOW"
  expect_fail_after_removal check-window-insets.py "Api29Window.relaxBarContrast(window);" "$ACTIVITY"
else
  expect_fail_after_removal check-window-insets.py "WindowInsets.Type.ime()"
fi
expect_fail_after_removal check-web-mode-state.py "STATE_WEB_MODE"
expect_fail_after_removal check-silent-catch.py "StartupDiagnostics.record("
# Press feedback, haptics and easing must fail closed if the wiring is removed (issue #160 UI work).
expect_fail_after_removal check-press-feedback.py "setInterpolator(MOTION_ENTER)"
expect_fail_after_removal check-press-feedback.py "android.R.attr.state_focused"
expect_fail_after_removal check-press-feedback.py "PressSurface.pressedFill(labelColors"
expect_fail_after_removal check-press-feedback.py "hapticToggle(button, checked);"
expect_fail_after_removal check-press-feedback.py "android.view.MotionEvent.ACTION_DOWN) setPressed(true);"
expect_fail_after_removal check-press-feedback.py "palette.text, palette.muted, palette.warning, palette.danger"
expect_fail_after_removal check-press-feedback.py "int... labelColors"
expect_fail_after_removal check-press-feedback.py "Build.VERSION.SDK_INT >= 29"
# Tag filtering, note formatting and keyboard shortcuts must fail closed too.
expect_fail_after_removal check-task-ux.py "renderTagFilters();"
expect_fail_after_removal check-task-ux.py "TaskLogic.filter(tasks, selectedFilter, selectedQuery, selectedTag, today)"
expect_fail_after_removal check-task-ux.py "renderTaskCount(renderTaskList(today));"
expect_fail_after_removal check-task-ux.py "searchInput.setMinimumHeight(dp(48));"
expect_fail_after_removal check-task-ux.py "checkBox.setMinimumHeight(dp(48));"
expect_fail_after_removal check-task-ux.py "more.setMinimumHeight(dp(48));"
expect_fail_after_removal check-task-ux.py "quickCaptureInput.setMinimumHeight(dp(48));"
expect_fail_after_removal check-task-ux.py "NoteFormat.spans(task.notes)"
expect_fail_after_removal check-task-ux.py "KeyShortcuts.actionFor(event.getKeyCode()"
expect_fail_after_removal check-task-ux.py "BrowserAddress.isAllowedWebUrl(url)"
expect_fail_after_removal check-task-ux.py "ShareIntake.parse("
expect_fail_after_removal check-task-ux.py "Intent.ACTION_PROCESS_TEXT.equals(intent.getAction())"
expect_fail_after_removal check-task-ux.py 'if (task != iterator.next()) return false;' "$RENDER_GATE"
# A clip is review-only until the user saves it through the encrypted task pipeline.
expect_fail_after_removal check-web-clip.py "setPendingWebClipDraft(WebClip.fromReader(" "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-web-clip.py 'saveTasksAsync("Saving offline clip…");' "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-web-clip.py "saveWebClipDraftState(outState, pendingWebClip);" "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-web-clip.py "WebClip.restoreDraft(" "$ACTIVITY" "$ROOT"
# Reminder notification must retain the per-duration action labels and only re-arm its alarm slot.
expect_fail_after_removal check-reminder-lifecycle.py '"Snooze " + minutes + " min"' "$RECEIVER" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, snoozeFire.toEpochMilli()," "$SCHEDULER" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "android.intent.action.TIME_SET" "$POLICY" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "android.intent.action.TIMEZONE_CHANGED" "$POLICY" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "android.intent.action.TIME_SET" "$MANIFEST" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "android.intent.action.TIMEZONE_CHANGED" "$MANIFEST" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "ReminderSchedulePolicy.shouldRescheduleForSystemChange(action)" "$RECEIVER" "$ROOT"
# A reminder notification must keep pointing at its own task and stay readable on a lock screen.
expect_fail_after_removal check-reminder-lifecycle.py ".setAction(ACTION_OPEN_TASK)" "$RECEIVER" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py ".setPublicVersion(publicVersion(context))" "$RECEIVER" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py ".setSubText(subTextFor(task))" "$RECEIVER" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "static String snoozeChoicesSummary()" "$RECEIVER" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "handleReminderNotificationIntent(getIntent());" "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-reminder-lifecycle.py "static boolean notificationsAllowed(Context context)" "$SCHEDULER" "$ROOT"
expect_fail_after_removal check-focus-timer-notification.py "setPublicVersion(publicVersion(context))" "$ROOT/app/src/main/java/com/abrar/daymark/TaskFocusTimerNotification.java" "$ROOT"
expect_fail_after_removal check-focus-coordinate-translation.py "bounds[0].offset(rootLocation[0], rootLocation[1]);" "$ROOT/app/src/androidTest/java/com/abrar/daymark/DaymarkPlatformInstrumentation.java" "$ROOT"
# Site history search and single-site removal must fail closed.
python3 "$ROOT/tools/check-browser-history.py" "$ROOT" >/dev/null
echo "PASS meta: check-browser-history.py passes on current source"
expect_fail_after_removal check-browser-history.py "BrowserHistory.filter(history, query)" "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-browser-history.py "BrowserHistory.remove(" "$ACTIVITY" "$ROOT"
# The browser overflow must stay a grouped, policy-driven sheet: dropping the policy wiring,
# the label wiring or a single action must fail the guards that protect discoverability.
expect_fail_after_removal check-browser-tools-sheet-wiring.py "BrowserToolsSheetPolicy" "$ACTIVITY"
expect_fail_after_removal check-browser-tools-sheet-wiring.py "BrowserToolsSheetLabels" "$ACTIVITY"
expect_fail_after_removal check-browser-downloads-shortcut.py '"downloads"' "$ROOT/app/src/main/java/com/abrar/daymark/BrowserToolsSheetPolicy.java" "$ROOT"
expect_fail_after_removal check-browser-site-info.py '"site_info"' "$ROOT/app/src/main/java/com/abrar/daymark/BrowserToolsSheetPolicy.java" "$ROOT"
expect_fail_after_removal check-browser-diagnostics.py '"diagnostics"' "$ROOT/app/src/main/java/com/abrar/daymark/BrowserToolsSheetPolicy.java" "$ROOT"
# The HTTP warning must be runtime-wired, not merely defined by a policy helper.
expect_fail_after_removal check-browser-http-policy.py "BrowserHttpPolicy.isHttp(url)" "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-browser-http-policy.py "Not encrypted: this HTTP page has no transport security." "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-browser-http-policy.py "browserSecurityMarker.setVisibility(pageNotEncrypted ? View.VISIBLE : View.GONE)" "$ACTIVITY" "$ROOT"
expect_fail_after_removal check-browser-http-policy.py "updateBrowserSecurityMarker(url)" "$ACTIVITY" "$ROOT"
# Focus gestures must suppress ancestor interception without suppressing the selector itself.
python3 "$ROOT/tools/check-focus-emulator-repeat.py" "$ROOT" >/dev/null
echo "PASS meta: check-focus-emulator-repeat.py passes on current source"
expect_fail_after_removal check-focus-emulator-repeat.py "getParent().requestDisallowInterceptTouchEvent(disallow);" "$FOCUS_PANEL" "$ROOT"
expect_fail_after_removal check-focus-emulator-repeat.py 'while [ "$attempt" -le 20 ]' "$ROOT/tools/run-platform-instrumentation-on-emulator.sh" "$ROOT"
expect_fail_after_removal check-focus-emulator-repeat.py "parse_platform_instrumentation_component()" "$REPEAT_HELPER" "$ROOT"
expect_fail_after_removal check-focus-emulator-repeat.py "vertical drag delivers touchscreen events to target" "$PLATFORM_TEST" "$ROOT"
expect_fail_after_removal check-focus-emulator-repeat.py "parent Tasks ScrollView scrolls after a vertical Focus-mode drag" "$PLATFORM_TEST" "$ROOT"
expect_fail_after_removal check-focus-emulator-repeat.py "check(capturedTouchTrace[0] != null && !capturedTouchTrace[0].isEmpty()" "$PLATFORM_TEST" "$ROOT"
# The attachment streaming contract must fail closed if the reliable pipe is lost.
expect_fail_after_removal check-attachment-source.py "ParcelFileDescriptor.createReliablePipe()" "$PROVIDER" "$ROOT"
expect_fail_after_removal check-attachment-source.py "closeWithError(" "$PROVIDER" "$ROOT"
expect_fail_after_removal check-attachment-source.py "openReliablePipeHelper(" "$PROVIDER" "$ROOT"

for checker in check-text-scale.py check-window-insets.py check-web-mode-state.py check-silent-catch.py check-press-feedback.py check-task-ux.py; do
  python3 "$ROOT/tools/$checker" >/dev/null
  echo "PASS meta: $checker passes on current source"
done
python3 "$ROOT/tools/check-attachment-source.py" "$ROOT" >/dev/null
echo "PASS meta: check-attachment-source.py passes on current source"

python3 "$ROOT/tools/check-focus-coordinate-translation.py" "$ROOT" >/dev/null
echo "PASS meta: check-focus-coordinate-translation.py passes on current source"

echo "PASS source-check guard regression tests"
