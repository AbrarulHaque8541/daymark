#!/usr/bin/env sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BUILD_DIR=$(mktemp -d "daymark-core-tests.XXXXXX")
trap 'rm -rf "$BUILD_DIR"' EXIT HUP INT TERM
python3 "$ROOT/tools/check-backup-rules.py"
python3 "$ROOT/tools/check-task-template-source.py" "$ROOT"
python3 "$ROOT/tools/check-splash-source.py" "$ROOT"
python3 "$ROOT/tools/check-task-open-export.py" "$ROOT"
python3 "$ROOT/tools/check-browser-provider-query.py" "$ROOT"
python3 "$ROOT/tools/check-browser-bookmark-shortcuts.py" "$ROOT"
python3 "$ROOT/tools/check-browser-intent-links.py" "$ROOT"
javac -encoding UTF-8 --release 17 -d "$BUILD_DIR" \
  "$ROOT/tools/host-stubs/android/content/Context.java" \
  "$ROOT/tools/host-stubs/org/json/JSONObject.java" \
  "$ROOT/tools/host-stubs/org/json/JSONArray.java" \
  "$ROOT/tools/host-stubs/org/json/JsonWriter.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/AttachmentRef.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/AttachmentLogic.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskWebhookPayload.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskWebhookClient.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/GitHubPublicIssuesClient.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/CalendarEventDraft.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/OAuthCredential.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/OAuthCredentialCodec.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/OAuthPkce.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/IntegrationCatalog.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskShareText.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/SharedAttachmentPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/ActivityCallbackGate.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/EncryptedBlobStore.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/WebClip.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/ScrollThemeColor.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/PressSurface.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/NoteFormat.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/KeyShortcuts.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/CommandPalette.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/ShareIntake.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/Task.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/NaturalLanguageTaskParse.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskLogic.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskSearch.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/ReminderSchedulePolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskListRenderGate.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskDuePresets.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskTemplate.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskTemplateLogic.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskSnapshotSchema.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskSnapshotCodec.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TaskOpenExport.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/Subtask.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserExtension.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserHttpPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserAddress.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserUriRoutingPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserDownloadFilenamePolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserDownloadProgress.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserDownloadEnqueueGate.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserDownloadFailClosedPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserIntentLinkPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserIntentHandoffPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserHistory.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserBookmarkShortcuts.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserLogPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserNetworkPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserOfflineEnforcement.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserMediaPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserTabPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserSettingsPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserViewportPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserChromeScrollPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserSelfHealingPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserDiagnostics.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/ExtensionPackageParser.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/BrowserCookieImport.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/CosmeticFilterToCss.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/TasksHomeLayoutPolicy.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/updater/UpdaterCore.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/updater/UpdaterRecoveryStore.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/updater/PendingSaveTransaction.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/updater/SafApkSaver.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/StrictJsonParser.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/updater/GitHubReleaseClient.java" \
  "$ROOT/app/src/main/java/com/abrar/daymark/updater/GitHubApkDownloader.java" \
  "$ROOT/tools/TaskWebhookClientSmoke.java" \
  "$ROOT/tools/GitHubPublicIssuesClientSmoke.java" \
  "$ROOT/tools/IntegrationCatalogSmoke.java" \
  "$ROOT/tools/SharedAttachmentPolicySmoke.java" \
  "$ROOT/tools/TaskShareTextSmoke.java" \
  "$ROOT/tools/WebClipSmoke.java" \
  "$ROOT/tools/OAuthPkceSmoke.java" \
  "$ROOT/tools/CalendarEventDraftSmoke.java" \
  "$ROOT/tools/OAuthCredentialCodecSmoke.java" \
  "$ROOT/tools/TaskLogicSmoke.java" \
  "$ROOT/tools/ReminderSchedulePolicySmoke.java" \
  "$ROOT/tools/ScrollThemeColorSmoke.java" \
  "$ROOT/tools/PressSurfaceSmoke.java" \
  "$ROOT/tools/TaskFilterSmoke.java" \
  "$ROOT/tools/TaskSearchSmoke.java" \
  "$ROOT/tools/NoteFormatSmoke.java" \
  "$ROOT/tools/KeyShortcutsSmoke.java" \
  "$ROOT/tools/CommandPaletteSmoke.java" \
  "$ROOT/tools/ShareIntakeSmoke.java" \
  "$ROOT/tools/NaturalLanguageTaskParseSmoke.java" \
  "$ROOT/tools/TaskListRenderGateSmoke.java" \
  "$ROOT/tools/TaskSnapshotCodecSmoke.java" \
  "$ROOT/tools/TaskOpenExportSmoke.java" \
  "$ROOT/tools/BrowserExtensionSmoke.java" \
  "$ROOT/tools/BrowserHistorySmoke.java" \
  "$ROOT/tools/BrowserBookmarkShortcutsSmoke.java" \
  "$ROOT/tools/ActivityCallbackGateSmoke.java" \
  "$ROOT/tools/UpdaterSmoke.java" \
  "$ROOT/tools/GitHubTransportSmoke.java" \
  "$ROOT/tools/BrowserIntentLinkPolicySmoke.java" \
  "$ROOT/tools/BrowserIntentHandoffPolicySmoke.java" \
  "$ROOT/tools/BrowserAddressSmoke.java" \
  "$ROOT/tools/BrowserDownloadFilenamePolicySmoke.java" \
  "$ROOT/tools/BrowserDownloadProgressSmoke.java" \
  "$ROOT/tools/BrowserDownloadEnqueueGateSmoke.java" \
  "$ROOT/tools/BrowserDownloadFailClosedPolicySmoke.java" \
  "$ROOT/tools/BrowserExternalLinkPolicySmoke.java" \
  "$ROOT/tools/BrowserLogPolicySmoke.java" \
  "$ROOT/tools/BrowserNetworkPolicySmoke.java" \
  "$ROOT/tools/BrowserOfflineEnforcementSmoke.java" \
  "$ROOT/tools/BrowserMediaPolicySmoke.java" \
  "$ROOT/tools/BrowserTabPolicySmoke.java" \
  "$ROOT/tools/BrowserSettingsPolicySmoke.java" \
  "$ROOT/tools/BrowserViewportPolicySmoke.java" \
  "$ROOT/tools/BrowserChromeScrollPolicySmoke.java" \
  "$ROOT/tools/BrowserSelfHealingPolicySmoke.java" \
  "$ROOT/tools/BrowserDiagnosticsSmoke.java" \
  "$ROOT/tools/ExtensionPackageParserSmoke.java" \
  "$ROOT/tools/BrowserCookieImportSmoke.java" \
  "$ROOT/tools/CosmeticFilterToCssSmoke.java" \
  "$ROOT/tools/TasksHomeLayoutPolicySmoke.java"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.SharedAttachmentPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.IntegrationCatalogSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskShareTextSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.WebClipSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.OAuthPkceSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.CalendarEventDraftSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.OAuthCredentialCodecSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.GitHubPublicIssuesClientSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskWebhookClientSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskLogicSmoke "$ROOT/../contracts/task-date-validation.tsv" "$ROOT/../contracts/task-recurrence.tsv" "$ROOT/../contracts/task-repeat-validation.tsv" "$ROOT/../contracts/task-instant-validation.tsv"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.ReminderSchedulePolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.ScrollThemeColorSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.PressSurfaceSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskFilterSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskSearchSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.NoteFormatSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.KeyShortcutsSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.CommandPaletteSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.ShareIntakeSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.NaturalLanguageTaskParseSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskListRenderGateSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskSnapshotCodecSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TaskOpenExportSmoke "$ROOT/../contracts/task-export-fixture.json"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserExtensionSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserHistorySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserBookmarkShortcutsSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.ActivityCallbackGateSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.UpdaterSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.updater.GitHubTransportSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserExternalLinkPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserIntentLinkPolicySmoke "$ROOT/../contracts/intent-uri-validation.tsv"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserIntentHandoffPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserAddressSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserDownloadFilenamePolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserDownloadProgressSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserDownloadEnqueueGateSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserDownloadFailClosedPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserLogPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserOfflineEnforcementSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserNetworkPolicySmoke "$ROOT/../contracts/browser-network-policy.tsv"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserMediaPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserTabPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserSettingsPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserViewportPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserChromeScrollPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserSelfHealingPolicySmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserDiagnosticsSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.ExtensionPackageParserSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.BrowserCookieImportSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.CosmeticFilterToCssSmoke
java -ea -cp "$BUILD_DIR" com.abrar.daymark.TasksHomeLayoutPolicySmoke

# Platform touch sequence builder used by Android gesture instrumentation.
javac -encoding UTF-8 --release 17 -d "$BUILD_DIR" \
  "$ROOT/app/src/androidTest/java/com/abrar/daymark/PlatformTouchSequence.java" \
  "$ROOT/tools/PlatformTouchSequenceSmoke.java"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.PlatformTouchSequenceSmoke

# Focus timer engine, lifecycle coordinator and encrypted snapshot codec.
sh "$ROOT/tools/run-focus-timer-tests.sh"
sh "$ROOT/tools/run-focus-session-coordinator-tests.sh"
sh "$ROOT/tools/run-focus-timer-persistence-tests.sh"

# UI feedback timing policy (cherry-picked from feat/ui-feedback-policy-20261031).
javac -encoding UTF-8 --release 17 -d "$BUILD_DIR" \
  "$ROOT/app/src/main/java/com/abrar/daymark/UiFeedbackPolicy.java" \
  "$ROOT/tools/UiFeedbackPolicySmoke.java"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.UiFeedbackPolicySmoke

# Splash (opening) screen timing policy: brand hold, entrance motion, reduced-motion handling.
javac -encoding UTF-8 --release 17 -d "$BUILD_DIR" \
  "$ROOT/app/src/main/java/com/abrar/daymark/SplashPolicy.java" \
  "$ROOT/tools/SplashPolicySmoke.java"
java -ea -cp "$BUILD_DIR" com.abrar.daymark.SplashPolicySmoke

# Browser UX speed policies (home / tools sheet / downloads filters / settings hierarchy).
sh "$ROOT/tools/run-browser-ux-speed-policy-tests.sh"
