package com.abrar.daymark;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.app.DownloadManager;
import android.app.NotificationManager;
import android.Manifest;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.text.Editable;
import android.text.InputFilter;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.TextPaint;
import android.text.TextWatcher;
import android.text.method.LinkMovementMethod;
import android.text.style.ClickableSpan;
import android.text.style.TypefaceSpan;
import android.util.Log;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.Interpolator;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.ArrayAdapter;
import android.widget.AdapterView;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.URLUtil;
import android.annotation.SuppressLint;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.text.NumberFormat;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.abrar.daymark.updater.AndroidApkVerifier;
import com.abrar.daymark.updater.GitHubApkDownloader;
import com.abrar.daymark.updater.GitHubReleaseClient;
import com.abrar.daymark.updater.PendingSaveTransaction;
import com.abrar.daymark.updater.SafApkSaver;
import com.abrar.daymark.updater.UpdaterActivityResultRouter;
import com.abrar.daymark.updater.UpdaterCore;
import com.abrar.daymark.updater.UpdaterPublisherConfig;
import com.abrar.daymark.updater.UpdaterRecoveryStore;

// Browser workspace + task workspace share one Activity but never share visible controls.
public final class MainActivity extends Activity {
    private static final int REQUEST_ATTACH_DOCUMENT = 7341;
    private static final String ACTION_SHORTCUT_NEW_TASK = "com.abrar.daymark.action.SHORTCUT_NEW_TASK";
    private static final String ACTION_SHORTCUT_TASK_DETAILS = "com.abrar.daymark.action.SHORTCUT_TASK_DETAILS";
    private static final String ACTION_SHORTCUT_OPEN_BROWSER = "com.abrar.daymark.action.SHORTCUT_OPEN_BROWSER";
    private static final String ACTION_FOCUS_OPEN = "com.abrar.daymark.action.FOCUS_OPEN";
    private static final String ACTION_FOCUS_PAUSE = "com.abrar.daymark.action.FOCUS_PAUSE";
    private static final String ACTION_FOCUS_RESUME = "com.abrar.daymark.action.FOCUS_RESUME";
    private static final String ACTION_FOCUS_FINISH = "com.abrar.daymark.action.FOCUS_FINISH";
    private static final String REMINDER_HINT_ALLOWED =
            "Daymark schedules a best-effort Android notification for this reminder and also shows it in-app when you open the app. Alarms are inexact, so Doze or battery saver may delay them.";
    private static final String REMINDER_HINT_BLOCKED =
            "Android notifications are blocked for Daymark, so this reminder will only appear inside the app. Allow notifications in system settings to also get a system reminder. Alarms are inexact, so Doze or battery saver may delay them.";
    private String pendingLauncherShortcutAction;
    private String pendingFocusNotificationAction;
    private String pendingReminderTaskId;
    private static final int REQUEST_IMPORT_EXTENSION = 7812;
    private static final int REQUEST_EXPORT_EXTENSION = 7813;
    private static final int REQUEST_PORTABLE_EXPORT = 7342;
    private static final int REQUEST_PORTABLE_IMPORT = 7343;
    private static final int REQUEST_REMINDER_SOUND = 7345;
    private static final String STATE_PENDING_ATTACHMENT_TASK = "pending_attachment_task";
    private static final String STATE_SHARED_ATTACHMENT_URIS = "shared_attachment_uris";
    private static final String STATE_SHARED_TASK_TITLE = "shared_task_title";
    private static final String STATE_SHARED_TASK_NOTES = "shared_task_notes";
    private static final String STATE_PENDING_PORTABLE_IMPORT_URI = "pending_portable_import_uri";
    private static final String STATE_PENDING_PORTABLE_IMPORT_TOKEN = "pending_portable_import_token";
    private static final String STATE_WEB_MODE = WebModeState.KEY;
    private static final String STATE_TASK_DRAFT = "state_task_draft";
    private static final String STATE_WEB_CLIP_DRAFT_PRESENT = "state_web_clip_draft_present";
    private static final String STATE_WEB_CLIP_DRAFT_TITLE = "state_web_clip_draft_title";
    private static final String STATE_WEB_CLIP_DRAFT_NOTES = "state_web_clip_draft_notes";
    private static final String STATE_WEB_CLIP_DRAFT_SHORTENED = "state_web_clip_draft_shortened";
    private static final String STATE_WEB_CLIP_DRAFT_SOURCE_TREATMENT = "state_web_clip_draft_source_treatment";
    private static final String STATE_WEB_CLIP_DRAFT_TOKEN = "state_web_clip_draft_token";
    private static final String PREFERENCES = "daymark.preferences.v1";
    private static final String WEB_CLIP_ACTIVE_TOKEN_KEY = "web_clip.active_state_token.v1";
    private static final String THEME_KEY = "theme_mode";
    private static final int THEME_SYSTEM = 0;
    private static final int THEME_LIGHT = 1;
    private static final int THEME_DARK = 2;
    private static final String POWER_MODE_KEY = "power_mode";
    private static final String TEXT_SIZE_KEY = "text_size_mode";
    private static final String HIGH_CONTRAST_KEY = "high_contrast";
    private static final String LAST_UPDATE_CHECK_KEY = "updater.last_check_at";
    private static final String DISMISSED_UPDATE_TAG_KEY = "updater.dismissed_release_tag";
    private static final int REQUEST_SAVE_VERIFIED_APK = UpdaterActivityResultRouter.REQUEST_CODE;
    private static final String PENDING_SAVE_STATE_KEY = "updater.pending_save_transaction.v1";
    private static final String BROWSER_PREFERENCES = "daymark.browser.local.v1";
    private static final String BROWSER_HISTORY_KEY = "history_urls";
    private static final String BROWSER_BOOKMARKS_KEY = "bookmarked_origins";
    private static final String SEARCH_ENGINE_KEY = "search_engine";
    private static final String BROWSER_ONLINE_ENABLED_KEY = "online_browsing_enabled";
    private static final String BROWSER_ONLINE_EXPLICIT_OPT_IN_KEY = "online_browsing_explicit_opt_in_v1";
    private static final String SAFE_BROWSING_ENABLED_KEY = "safe_browsing_enabled";
    private static final String BROWSER_BLOCK_IMAGES_KEY = "block_network_images";
    private static final String BROWSER_DESKTOP_DEFAULT_KEY = "desktop_site_default";
    private static final String SEARCH_FILTERS_ENABLED_KEY = "search_filters_enabled";
    private static final String BROWSER_DISCLOSURE_ACK_KEY = "browser_disclosure_acknowledged_v1";
    private static final String BROWSER_LAST_URL_KEY = "last_validated_url";
    private static final String STATE_BROWSER_WEBVIEW = "state_browser_webview";
    private static final String STATE_BROWSER_LAST_URL = "state_browser_last_url";

    // Chrome that leaves the viewport accelerates away; chrome that arrives decelerates into
    // place. These chrome moves are short (a few tens of dp), so a linear ramp reads as a
    // mechanical slide rather than an object settling. The system animator scale still divides
    // the duration and these curves, so reduced-motion settings keep working unchanged.
    private static final Interpolator MOTION_ENTER = new DecelerateInterpolator(1.6f);
    private static final Interpolator MOTION_EXIT = new AccelerateInterpolator(1.4f);

    private final List<Task> tasks = new ArrayList<>();
    private final List<Task> lastSavedTasks = new ArrayList<>();
    private final List<TaskTemplate> taskTemplates = new ArrayList<>();
    private final List<String> filterKeys = Arrays.asList(
            TaskLogic.FILTER_ALL, TaskLogic.FILTER_TODAY,
            TaskLogic.FILTER_UPCOMING, TaskLogic.FILTER_OVERDUE,
            TaskLogic.FILTER_NO_DATE, TaskLogic.FILTER_COMPLETED);
    private final List<Button> filterButtons = new ArrayList<>();
    private final List<View> powerOnlyViews = new ArrayList<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ActivityCallbackGate activityCallbackGate = new ActivityCallbackGate();
    // API 33 callback lives in Api33Back. A framework type here crashes Android 8–12 at class load.
    private Object daymarkBackHandle;
    private final TaskListRenderGate taskListRenderGate = TaskListRenderGate.create();
    private Runnable searchDebounceRunnable;

    private ExecutorService storageExecutor;
    private ExecutorService updaterExecutor;
    private UpdaterRecoveryStore updaterRecoveryStore;
    private EncryptedTaskStore taskStore;
    private AndroidAttachmentStore attachmentStore;
    private PortableBackupManager portableBackupManager;
    private boolean attachmentBusy;
    private volatile boolean portableBusy;
    private volatile boolean portableCanCancel;
    private volatile boolean portableCancelRequested;
    private volatile boolean portableRestoreWorkerActive;
    private volatile byte[] pendingRecoveryKey;
    private File pendingExportArchive;
    private Uri pendingPortableImportUri;
    private String pendingPortableImportOperationToken;
    private Uri activePortableImportUri;
    private String activePortableImportOperationToken;
    private boolean pendingPortableImportNeedsRepick;
    private boolean portableImportCleanupActive;
    private final Object attachmentCancelLock = new Object();
    private volatile boolean attachmentCancelRequested;
    private boolean attachmentCanCancel;
    private String pendingAttachmentTaskId;
    private String pendingExtensionExportId;
    private String pendingMalformedExtensionExportFileName;
    private String pendingMalformedExtensionExportSha256;
    private AlertDialog browserExtensionsDialog;
    private Uri pendingPickedAttachmentUri;
    private String pendingPickedAttachmentTaskId;
    private final List<Uri> stagedSharedAttachmentUris = new ArrayList<>();
    private final List<Uri> pendingSharedAttachmentUris = new ArrayList<>();
    private String pendingSharedTaskTitle;
    private String pendingSharedTaskNotes;
    private String pendingSharedAttachmentTaskId;
    private int pendingSharedAttachmentIndex;
    private boolean storageReady;
    private boolean storageLoading = true;
    private boolean storageLoadFailed;
    private boolean storageSaveFailed;
    private String storageFailureDetails;
    private long saveRevision;
    private int themeMode;
    private int textSizeMode;
    private boolean powerMode;
    /** Signatures of the last rendered tag row, suggestion list and browser filter chips. */
    private String renderedTagFilterSignature;
    private String renderedSuggestionSignature;
    private String renderedSearchFilterSignature;
    /** The reminder set the alarms were last armed for; see reminderScheduleFingerprint(). */
    private String lastReminderScheduleFingerprint;
    private boolean highContrast;
    private boolean updateCheckRunning;
    private boolean updateTransferRunning;
    private boolean verifiedSaveRunning;
    private boolean recoveryCheckRunning;
    private boolean recoveryPromptShowing;
    private boolean activityResumed;
    private GitHubApkDownloader activeUpdateDownloader;
    private AlertDialog updateDownloadDialog;
    private File pendingVerifiedApk;
    private UpdaterCore.Release pendingVerifiedRelease;
    private PendingSaveTransaction pendingSaveTransaction;
    private boolean webMode;
    private final BrowserDownloadTracker browserDownloadTracker = new BrowserDownloadTracker();
    private BrowserNetworkPolicy browserNetworkPolicy = new BrowserNetworkPolicy();
    private BrowserSettingsPolicy browserSettingsPolicy = new BrowserSettingsPolicy();
    private boolean browserImagesBlocked;
    private boolean browserDesktopDefault;
    private BrowserAddress.SearchVertical activeSearchVertical;
    /** Owner opt-in (2026-11-21): filter chips above web search results; default off. */
    private boolean searchFiltersEnabled;
    private HorizontalScrollView browserSearchFiltersScroll;
    private LinearLayout browserSearchFiltersRow;
    private boolean suppressBrowserOnlineToggleListener;
    private boolean suppressSafeBrowsingToggleListener;
    private String taskDraft = "";
    private float textScale = 1.0f;
    private SharedPreferences browserPreferences;
    private BrowserAddress.SearchEngine searchEngine = BrowserAddress.SearchEngine.DUCKDUCKGO;
    private ExtensionRuntime extensionRuntime;
    private String activeFilter = TaskLogic.FILTER_ALL;
    private String searchQuery = "";
    /** Exact tag chip selected under the search field; empty means no tag filter. */
    private String activeTag = "";
    private Task pendingDeletedTask;
    private int pendingDeletedIndex;
    private Task pendingAttachmentCleanupTask;
    private boolean pendingAttachmentCleanupSaved;
    private boolean pendingAttachmentCleanupExpired;
    private Runnable undoDismissal;
    private Palette palette;
    private WebClip.Draft pendingWebClip;
    private AlertDialog webClipDialog;
    private TaskFocusSessionRuntime focusSessionRuntime;
    private TaskFocusTimerPanel focusTimerPanel;
    private TaskFocusSessionCoordinator.Snapshot focusSnapshot;
    private String selectedFocusTaskId;
    private boolean focusActionInProgress;
    private boolean focusStorageUnavailable;
    private boolean focusTimerTickScheduled;
    private boolean focusExpiryRefreshPending;
    private final Runnable focusTimerTick = this::tickFocusTimer;

    private LinearLayout root;
    private View appTopBar;
    private View sharedComposer;
    private LinearLayout taskList;
    private LinearLayout suggestionList;
    private LinearLayout undoBar;
    private TextView undoMessage;
    private Button undoButton;
    private TextView dateHeading;
    private TextView openCount;
    private TextView dueTodayCount;
    private TextView taskCount;
    private TextView storageStatus;
    private Button cancelAttachmentButton;
    private TextView emptyTitle;
    private TextView emptyCopy;
    private Button addTaskButton;
    private Button addDetailsButton;
    private Button pathButton;
    private EditText quickCaptureInput;
    private TextView captureFeedback;
    private EditText searchInput;
    private TextView searchClear;
    private HorizontalScrollView tagFilterScroll;
    private LinearLayout tagFilterRow;
    private View suggestionCard;
    private View filterControlView;
    private View searchControlView;
    private View taskScreen;
    private ScrollView taskScrollView;
    private LinearLayout taskActions;
    private LinearLayout webActions;
    private EditText browserAddressInput;
    private Spinner browserSearchEngineSpinner;
    private LinearLayout browserScreen;
    private FrameLayout browserViewport;
    private View browserHomeView;
    private View browserAddressBarView;
    private BrowserAddressNoticeView browserAddressNoticeView;
    private HorizontalScrollView browserToolbarScroll;
    private Runnable browserChromeRestoreRunnable;
    private boolean browserChromeHidden;
    private Runnable taskChromeRestoreRunnable;
    private boolean taskChromeHidden;
    private DaymarkWebView browserWebView;
    private final List<DaymarkWebView> browserTabs = new ArrayList<>();
    private final Map<DaymarkWebView, String> browserTabQueries = new HashMap<>();
    private Button browserTabButton;
    private View browserFullscreenView;
    private WebChromeClient.CustomViewCallback browserFullscreenCallback;
    private int browserPreviousSystemUiVisibility;
    private Button taskModeButton;
    private Button webModeButton;
    private Button webGoButton;
    private LinearLayout bottomNavigationBar;
    private View navTasksTab;
    private View navWebTab;
    private View navTemplatesTab;
    private View navSettingsTab;
    private TextView navTasksIcon;
    private TextView navTasksLabel;
    private TextView navWebIcon;
    private TextView navWebLabel;
    private TextView navTemplatesIcon;
    private TextView navTemplatesLabel;
    private TextView navSettingsIcon;
    private TextView navSettingsLabel;
    private Button browserHomeButton;
    private Button browserHistoryButton;
    private Button browserSettingsButton;
    private Button browserOverflowButton;
    private Button browserMediaButton;
    private Button browserExpandButton;
    private Button browserReaderButton;
    private LinearLayout browserReaderActionRow;
    private android.app.Dialog fullScreenWebDialog;
    private FrameLayout fullScreenWebContainer;
    private Spinner searchEngineSpinner;
    private CheckBox browserOnlineToggle;
    private TextView browserStatus;
    private TextView browserSecurityMarker;
    private Button browserRetryButton;
    private Runnable browserStatusHideRunnable;
    private View browserLoadProgressBar;
    private Runnable browserLoadProgressRunnable;
    private View browserProviderRow;
    private LinearLayout browserSavedSitesContainer;
    private TextView browserPrivacyButton;
    private String browserPrivacyDisclosure;
    private Button browserProviderPickerButton;
    private String browserLastSearchQuery = "";
    private String lastBrowserAddress;
    private Runnable browserLoadWatchdog;
    private BrowserLoadWatchdog stagedLoadWatchdog;
    private boolean browserLoadFailed;
    private String browserAddressNoticeId;
    private long browserAddressNoticeSequence;
    private boolean browserPageLoading;
    private Bundle pendingBrowserWebViewState;
    private long browserNavigationGeneration;
    private final BrowserSelfHealingPolicy browserSelfHealingPolicy = new BrowserSelfHealingPolicy();
    private final BrowserDiagnostics browserDiagnostics = new BrowserDiagnostics();
    private static final String BROWSER_LOG_TAG = "DaymarkBrowser";
    private static final long BROWSER_LOAD_WATCHDOG_MS = 15_000L;

    private static final String STARTUP_CRASH_LOG_NAME = "startup-crash-log.txt";
    private static final int STARTUP_CRASH_REPORT_MAX_CHARS = 12000;

    // v1.1: capture cold-launch crashes to a file so the owner can report them.
    private void installStartupCrashCapture() {
        final Thread.UncaughtExceptionHandler previousHandler = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override
            public void uncaughtException(Thread crashedThread, Throwable throwable) {
                try {
                    StringBuilder crashReport = new StringBuilder();
                    crashReport.append("app: ").append(BuildConfig.VERSION_NAME)
                            .append(" (").append(BuildConfig.VERSION_CODE).append(")\n");
                    crashReport.append("android: ").append(Build.VERSION.RELEASE)
                            .append(" sdk ").append(Build.VERSION.SDK_INT).append("\n");
                    crashReport.append("device: ").append(Build.MANUFACTURER)
                            .append(" ").append(Build.MODEL).append("\n");
                    crashReport.append("thread: ").append(crashedThread.getName()).append("\n");
                    java.io.StringWriter stackWriter = new java.io.StringWriter();
                    throwable.printStackTrace(new java.io.PrintWriter(stackWriter));
                    crashReport.append(stackWriter.toString());
                    File crashLogFile = new File(getNoBackupFilesDir(), STARTUP_CRASH_LOG_NAME);
                    try (OutputStream crashLogOut = new FileOutputStream(crashLogFile, false)) {
                        crashLogOut.write(crashReport.toString().getBytes("UTF-8"));
                        crashLogOut.flush();
                    }
                } catch (Throwable reportCaptureFailure) {
                    Log.e("DaymarkStartup", "failed to persist startup crash report", reportCaptureFailure);
                } finally {
                    if (previousHandler != null) {
                        previousHandler.uncaughtException(crashedThread, throwable);
                    }
                }
            }
        });
    }

    // v1.1: if the previous launch crashed, surface the captured report to the user.
    private void showPendingStartupCrashReportIfAny() {
        File crashLogFile = new File(getNoBackupFilesDir(), STARTUP_CRASH_LOG_NAME);
        if (!crashLogFile.exists()) {
            return;
        }
        String reportText = "";
        try {
            ByteArrayOutputStream reportBuffer = new ByteArrayOutputStream();
            try (InputStream reportIn = new FileInputStream(crashLogFile)) {
                byte[] chunk = new byte[4096];
                int read;
                while ((read = reportIn.read(chunk)) > 0) {
                    reportBuffer.write(chunk, 0, read);
                }
            }
            reportText = new String(reportBuffer.toByteArray(), "UTF-8").trim();
        } catch (IOException reportReadFailure) {
            reportText = "Previous crash report could not be read: " + reportReadFailure;
            Log.e("DaymarkStartup", "failed to read startup crash report", reportReadFailure);
        }
        if (!crashLogFile.delete()) {
            Log.w("DaymarkStartup", "startup crash report file was not deleted");
        }
        if (reportText.isEmpty()) {
            return;
        }
        if (reportText.length() > STARTUP_CRASH_REPORT_MAX_CHARS) {
            reportText = reportText.substring(0, STARTUP_CRASH_REPORT_MAX_CHARS) + "\n... (report truncated)";
        }
        final String copyableReport = reportText;
        new AlertDialog.Builder(this)
                .setTitle("Previous launch crashed")
                .setMessage(copyableReport)
                .setPositiveButton("Copy report", new android.content.DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(android.content.DialogInterface dialog, int which) {
                        try {
                            ClipboardManager clipboard = (ClipboardManager)
                                    getSystemService(Context.CLIPBOARD_SERVICE);
                            if (clipboard != null) {
                                clipboard.setPrimaryClip(ClipData.newPlainText("Daymark crash report", copyableReport));
                                Toast.makeText(getApplicationContext(), "Crash report copied", Toast.LENGTH_SHORT).show();
                            }
                        } catch (Throwable copyFailure) {
                            Log.e("DaymarkStartup", "failed to copy crash report", copyFailure);
                        }
                    }
                })
                .setNegativeButton("Close", null)
                .setCancelable(true)
                .show();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        Throwable preStartupFailure = null;
        try {
            installStartupCrashCapture();
            SharedPreferences preferences = getApplicationContext()
                    .getSharedPreferences(PREFERENCES, MODE_PRIVATE);
            themeMode = Math.max(THEME_SYSTEM, Math.min(THEME_DARK, preferences.getInt(THEME_KEY, THEME_SYSTEM)));
            powerMode = preferences.getBoolean(POWER_MODE_KEY, false);
            textSizeMode = Math.max(0, Math.min(2, preferences.getInt(TEXT_SIZE_KEY, 1)));
            textScale = TextScalePolicy.combined(
                    textSizeMode == 0 ? 0.9f : textSizeMode == 2 ? 1.25f : 1.0f,
                    getResources().getConfiguration().fontScale);
            highContrast = preferences.getBoolean(HIGH_CONTRAST_KEY, false);
            setTheme(themeResource(themeMode));
        } catch (Throwable failure) {
            preStartupFailure = failure;
        }
        super.onCreate(savedInstanceState);
        if (preStartupFailure != null) {
            Log.e("Daymark-ColdStart", "Crash details", preStartupFailure);
            showStartupFailureScreen(preStartupFailure);
            return;
        }
        try {
            showPendingStartupCrashReportIfAny();
            GitHubApkDownloader.cleanupPartialDownloads(getApplicationContext());
            updaterRecoveryStore = new UpdaterRecoveryStore(getNoBackupFilesDir());
            restorePendingSaveTransaction(savedInstanceState);
            palette = Palette.from(this, themeMode, highContrast);
            storageExecutor = Executors.newSingleThreadExecutor();
            updaterExecutor = Executors.newSingleThreadExecutor();
            taskStore = new EncryptedTaskStore(this);
            focusSessionRuntime = new TaskFocusSessionRuntime(getApplicationContext());
            attachmentStore = new AndroidAttachmentStore(getApplicationContext());
            extensionRuntime = ExtensionRuntime.create(this);
            portableBackupManager = new PortableBackupManager(getApplicationContext());
            Object retained = getLastNonConfigurationInstance();
            if (retained instanceof WebClip.Draft) pendingWebClip = (WebClip.Draft) retained;
            if (savedInstanceState != null) {
                WebClip.Draft restoredWebClip = restoreWebClipDraftState(savedInstanceState,
                        activeWebClipDraftToken(getSharedPreferences(PREFERENCES, MODE_PRIVATE)));
                if (restoredWebClip != null) pendingWebClip = restoredWebClip;
                pendingAttachmentTaskId = savedInstanceState.getString(STATE_PENDING_ATTACHMENT_TASK);
                ArrayList<Uri> restoredSharedUris =
                        savedInstanceState.getParcelableArrayList(STATE_SHARED_ATTACHMENT_URIS);
                if (restoredSharedUris != null) stagedSharedAttachmentUris.addAll(restoredSharedUris);
                pendingSharedTaskTitle = savedInstanceState.getString(STATE_SHARED_TASK_TITLE);
                pendingSharedTaskNotes = savedInstanceState.getString(STATE_SHARED_TASK_NOTES);
                String savedDraft = savedInstanceState.getString(STATE_TASK_DRAFT);
                if (savedDraft != null) {
                    taskDraft = savedDraft;
                }
                String savedPortableUri = savedInstanceState.getString(STATE_PENDING_PORTABLE_IMPORT_URI);
                String savedPortableToken = savedInstanceState.getString(STATE_PENDING_PORTABLE_IMPORT_TOKEN);
                if (savedPortableUri != null || savedPortableToken != null) {
                    try {
                        PortableImportGrantRecovery.Selection restored = portableBackupManager
                                .restorePendingPortableImportSelection(savedPortableUri, savedPortableToken);
                        if (restored != null) {
                            pendingPortableImportUri = Uri.parse(restored.uri);
                            pendingPortableImportOperationToken = restored.operationToken;
                        } else {
                            pendingPortableImportNeedsRepick = true;
                        }
                    } catch (IOException invalidSavedSelection) {
                        pendingPortableImportNeedsRepick = true;
                    }
                }
                webMode = WebModeState.restore(savedInstanceState.getBoolean(STATE_WEB_MODE, false));
                pendingBrowserWebViewState = savedInstanceState.getBundle(STATE_BROWSER_WEBVIEW);
                lastBrowserAddress = savedInstanceState.getString(STATE_BROWSER_LAST_URL);
            }
            browserPreferences = getSharedPreferences(BROWSER_PREFERENCES, MODE_PRIVATE);
            if (lastBrowserAddress == null) lastBrowserAddress = readPersistedBrowserAddress();
            searchEngine = BrowserAddress.SearchEngine.fromName(
                    browserPreferences.getString(SEARCH_ENGINE_KEY, BrowserAddress.SearchEngine.DUCKDUCKGO.name()));
            browserNetworkPolicy = new BrowserNetworkPolicy(readBrowserOnlinePreference());
            browserSettingsPolicy = new BrowserSettingsPolicy(readSafeBrowsingPreference());
            registerDaymarkBackCallback();
            browserImagesBlocked = readBrowserImagesBlockedPreference();
            browserDesktopDefault = readBrowserDesktopDefaultPreference();
            searchFiltersEnabled = readSearchFiltersEnabledPreference();
            sanitizeStoredBrowserHistory();
            buildInterface();
            loadEncryptedTasks();
            handleShareInIntent(getIntent());
            handleShortcutIntent(getIntent());
            handleFocusNotificationIntent(getIntent());
            handleReminderNotificationIntent(getIntent());
        } catch (Throwable startupFailure) {
            Log.e("Daymark-ColdStart", "Crash details", startupFailure);
            showStartupFailureScreen(startupFailure);
        }
    }

    /** Keeps the process open with a safe, actionable error instead of an instant close. */
    private void showStartupFailureScreen(Throwable startupFailure) {
        try {
            new AlertDialog.Builder(this)
                    .setTitle("Daymark could not start")
                    .setMessage("App initialization failed. Please restart the app. Do not clear app data or reinstall; that can remove your encrypted tasks. Seek support if restarting does not help.")
                    .setPositiveButton("Close", null)
                    .setCancelable(false)
                    .show();
        } catch (Throwable dialogFailure) {
            Log.e("Daymark-ColdStart", "Unable to show startup error dialog", dialogFailure);
            TextView message = new TextView(this);
            message.setText("App initialization failed. Please restart the app. Do not clear app data or reinstall; that can remove your encrypted tasks.");
            int pad = Math.round(18 * getResources().getDisplayMetrics().density);
            message.setPadding(pad, pad, pad, pad);
            setContentView(message);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareInIntent(intent);
        handleShortcutIntent(intent);
        handleFocusNotificationIntent(intent);
        handleReminderNotificationIntent(intent);
    }

    // Android launcher app shortcuts appear when the user long-presses the Daymark icon.
    // Actions only navigate to an app surface; they never create a task or open a website
    // without the user's next explicit action.
    private void handleShortcutIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!isDaymarkShortcutAction(action)) return;
        intent.setAction(null);
        if ((ACTION_SHORTCUT_NEW_TASK.equals(action) || ACTION_SHORTCUT_TASK_DETAILS.equals(action))
                && !canEdit()) {
            // Encrypted storage loads asynchronously. Defer task actions until its result is known,
            // instead of opening a disabled composer/editor during cold start.
            pendingLauncherShortcutAction = action;
            return;
        }
        dispatchLauncherShortcut(action);
    }

    // Focus-session notification actions (tap, Pause, Resume, Finish) arrive here from the shade.
    private void handleFocusNotificationIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!isFocusNotificationAction(action)) return;
        intent.setAction(null);
        if (!canEdit()) {
            // Encrypted storage loads asynchronously; defer until its result is known.
            pendingFocusNotificationAction = action;
            return;
        }
        dispatchFocusNotificationAction(action);
    }

    /**
     * A reminder notification carries the ID of the task that raised it, so tapping the shade row
     * opens that exact task instead of the generic home screen.
     */
    private void handleReminderNotificationIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!TaskReminderReceiver.ACTION_OPEN_TASK.equals(action)) return;
        intent.setAction(null);
        String taskId = intent.getStringExtra(TaskReminderReceiver.EXTRA_TASK_ID);
        if (taskId == null) return;
        pendingReminderTaskId = taskId;
        if (!canEdit()) {
            // Encrypted storage loads asynchronously; defer until its result is known.
            return;
        }
        dispatchPendingReminderTask();
    }

    private void dispatchPendingReminderTask() {
        String taskId = pendingReminderTaskId;
        if (taskId == null) return;
        if (!canEdit()) return;
        pendingReminderTaskId = null;
        Task task = findTaskIn(tasks, taskId);
        if (task == null) {
            showToast("That task is no longer available. Nothing was changed.");
            return;
        }
        setWebMode(false);
        showTaskEditor(task);
    }

    private boolean isFocusNotificationAction(String action) {
        return ACTION_FOCUS_OPEN.equals(action)
                || ACTION_FOCUS_PAUSE.equals(action)
                || ACTION_FOCUS_RESUME.equals(action)
                || ACTION_FOCUS_FINISH.equals(action);
    }

    private void dispatchPendingFocusNotificationAction() {
        String action = pendingFocusNotificationAction;
        if (action == null) return;
        pendingFocusNotificationAction = null;
        if (!canEdit()) return;
        dispatchFocusNotificationAction(action);
    }

    private void dispatchFocusNotificationAction(String action) {
        if (ACTION_FOCUS_OPEN.equals(action)) {
            setWebMode(false);
            renderFocusTimerPanel();
            return;
        }
        if (ACTION_FOCUS_PAUSE.equals(action)) {
            pauseFocusSession();
            return;
        }
        if (ACTION_FOCUS_RESUME.equals(action)) {
            resumeFocusSession();
            return;
        }
        if (ACTION_FOCUS_FINISH.equals(action)) {
            finishFocusSession();
        }
    }

    private boolean isDaymarkShortcutAction(String action) {
        return ACTION_SHORTCUT_NEW_TASK.equals(action)
                || ACTION_SHORTCUT_TASK_DETAILS.equals(action)
                || ACTION_SHORTCUT_OPEN_BROWSER.equals(action);
    }

    private void dispatchPendingLauncherShortcut() {
        String action = pendingLauncherShortcutAction;
        if (action == null) {
            dispatchPendingFocusNotificationAction();
            return;
        }
        pendingLauncherShortcutAction = null;
        if (!canEdit()) {
            showToast("Saved tasks are unavailable. Task shortcuts are paused to protect your data.");
            return;
        }
        dispatchLauncherShortcut(action);
        dispatchPendingFocusNotificationAction();
    }

    private void dispatchLauncherShortcut(String action) {
        if (ACTION_SHORTCUT_NEW_TASK.equals(action)) {
            setWebMode(false);
            if (quickCaptureInput != null) {
                quickCaptureInput.requestFocus();
                quickCaptureInput.post(() -> {
                    quickCaptureInput.requestFocus();
                    android.view.inputmethod.InputMethodManager inputMethodManager =
                            (android.view.inputmethod.InputMethodManager)
                                    getSystemService(INPUT_METHOD_SERVICE);
                    if (inputMethodManager != null) {
                        inputMethodManager.showSoftInput(quickCaptureInput,
                                android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
                    }
                });
            }
            showToast("Ready for a new task. Review it before adding.");
            return;
        }
        if (ACTION_SHORTCUT_TASK_DETAILS.equals(action)) {
            setWebMode(false);
            showTaskEditor(null);
            return;
        }
        if (ACTION_SHORTCUT_OPEN_BROWSER.equals(action)) {
            setWebMode(true);
            if (browserStatus != null) {
                showBrowserStatus(browserNetworkPolicy.isOnlineEnabled()
                        ? "Browser ready. Tap a site or enter a search; nothing opened automatically."
                        : "Browser ready in Offline mode. Enable Online before opening a site.");
            }
        }
    }

    // Android share target: text and content:// attachments are staged for explicit review.
    // Files are copied into the encrypted attachment store only after the user saves a task.
    @SuppressWarnings("deprecation")
    private void handleShareInIntent(Intent intent) {
        if (intent == null) return;
        boolean send = Intent.ACTION_SEND.equals(intent.getAction());
        boolean sendMultiple = Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction());
        boolean processText = Intent.ACTION_PROCESS_TEXT.equals(intent.getAction());
        if (!send && !sendMultiple && !processText) return;

        CharSequence shared = processText
                ? intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)
                : intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        List<Uri> sharedUris = collectSharedAttachmentUris(intent, send, sendMultiple);
        ShareIntake.Draft draft = ShareIntake.parse(
                intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT), shared);

        // Consume every payload surface so rotation/re-entry cannot import it twice.
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_PROCESS_TEXT);
        intent.removeExtra(Intent.EXTRA_SUBJECT);
        intent.removeExtra(Intent.EXTRA_STREAM);
        intent.setClipData(null);

        if (!sharedUris.isEmpty()) {
            if (!SharedAttachmentPolicy.isValidBatchSize(sharedUris.size())) {
                showToast("Share up to " + SharedAttachmentPolicy.MAX_FILES + " files at a time.");
                return;
            }
            stagedSharedAttachmentUris.clear();
            stagedSharedAttachmentUris.addAll(sharedUris);
            pendingSharedTaskTitle = draft.isEmpty()
                    ? SharedAttachmentPolicy.defaultTaskTitle(sharedUris.size())
                    : draft.title;
            pendingSharedTaskNotes = draft.notes;
            setWebMode(false);
            if (canEdit()) {
                dispatchPendingSharedTaskEditor();
            } else {
                showToast("Shared files are waiting while encrypted tasks open. Nothing has been imported yet.");
            }
            return;
        }

        if (draft.isEmpty()) return;
        setWebMode(false);
        if (draft.openEditor) {
            showTaskEditor(null, draft.title, draft.notes);
            showToast("Shared text is in the task editor. Review it, then save.");
            return;
        }
        taskDraft = draft.title;
        quickCaptureInput.setText(draft.title);
        quickCaptureInput.setSelection(Math.min(draft.title.length(), ShareIntake.MAX_QUICK_ADD));
        quickCaptureInput.requestFocus();
        showToast("Shared text is in your task draft. Review it, then add the task.");
    }

    @SuppressWarnings("deprecation")
    private List<Uri> collectSharedAttachmentUris(Intent intent, boolean send, boolean sendMultiple) {
        List<Uri> result = new ArrayList<>();
        ClipData clip = intent.getClipData();
        if (clip != null) {
            for (int index = 0; index < clip.getItemCount(); index++) {
                addSharedAttachmentUri(result, clip.getItemAt(index).getUri());
            }
        }
        if (send) {
            Uri stream = Build.VERSION.SDK_INT >= 33
                    ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                    : (Uri) intent.getParcelableExtra(Intent.EXTRA_STREAM);
            addSharedAttachmentUri(result, stream);
        } else if (sendMultiple) {
            ArrayList<Uri> streams = Build.VERSION.SDK_INT >= 33
                    ? intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class)
                    : intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (streams != null) {
                for (Uri stream : streams) addSharedAttachmentUri(result, stream);
            }
        }
        return result;
    }

    private void addSharedAttachmentUri(List<Uri> result, Uri uri) {
        if (uri == null || !SharedAttachmentPolicy.isSupportedUriScheme(uri.getScheme())
                || result.contains(uri)) return;
        result.add(uri);
    }

    private void dispatchPendingSharedTaskEditor() {
        if (!canEdit() || stagedSharedAttachmentUris.isEmpty() || pendingSharedTaskTitle == null) return;
        String title = pendingSharedTaskTitle;
        String notes = pendingSharedTaskNotes == null ? "" : pendingSharedTaskNotes;
        // Keep the draft metadata through dialog display so Android can restore it after rotation.
        showTaskEditor(null, title, notes);
        showToast("Review the task and shared files, then save to encrypt and attach them.");
    }

    private void importNextSharedAttachment() {
        if (pendingSharedAttachmentTaskId == null) return;
        if (pendingSharedAttachmentIndex >= pendingSharedAttachmentUris.size()) {
            pendingSharedAttachmentUris.clear();
            pendingSharedAttachmentTaskId = null;
            pendingSharedAttachmentIndex = 0;
            showToast("All shared files were imported into the task.");
            return;
        }
        Task target = findTask(pendingSharedAttachmentTaskId);
        if (!canEdit() || target == null || !AttachmentLogic.canAddToTask(target, tasks)) {
            clearPendingSharedAttachments();
            showToast("The remaining shared files could not be attached because a task limit was reached.");
            return;
        }
        Uri next = pendingSharedAttachmentUris.get(pendingSharedAttachmentIndex);
        importAttachment(pendingSharedAttachmentTaskId, next);
    }

    private void clearPendingSharedAttachments() {
        pendingSharedAttachmentUris.clear();
        pendingSharedAttachmentTaskId = null;
        pendingSharedAttachmentIndex = 0;
    }

    @SuppressWarnings("deprecation")
    private void restorePendingSaveTransaction(Bundle savedInstanceState) {
        if (savedInstanceState == null) return;
        Object saved = savedInstanceState.getSerializable(PENDING_SAVE_STATE_KEY);
        if (!(saved instanceof PendingSaveTransaction)) return;
        PendingSaveTransaction transaction = (PendingSaveTransaction) saved;
        try {
            UpdaterRecoveryStore.PendingUpdate retained = updaterRecoveryStore.readPending();
            if (retained != null && transaction.isValidFor(retained.release)
                    && retained.verifiedApk.isFile()
                    && retained.verifiedApk.length() == retained.release.apkSizeBytes) {
                pendingSaveTransaction = transaction;
                pendingVerifiedApk = retained.verifiedApk;
                pendingVerifiedRelease = retained.release;
            }
        } catch (Exception ignored) {
            // Invalid state is never trusted; any stale returned URI is handled narrowly in the result callback.
        }
    }

    private boolean readBrowserOnlinePreference() {
        try {
            return browserPreferences.getBoolean(BROWSER_ONLINE_ENABLED_KEY,
                    BrowserNetworkPolicy.DEFAULT_ONLINE_ENABLED);
        } catch (ClassCastException invalidPreference) {
            browserPreferences.edit().remove(BROWSER_ONLINE_ENABLED_KEY)
                    .remove(BROWSER_ONLINE_EXPLICIT_OPT_IN_KEY).apply();
            return BrowserNetworkPolicy.DEFAULT_ONLINE_ENABLED;
        }
    }

    private boolean readSafeBrowsingPreference() {
        try {
            return browserPreferences.getBoolean(SAFE_BROWSING_ENABLED_KEY,
                    BrowserSettingsPolicy.DEFAULT_SAFE_BROWSING_ENABLED);
        } catch (ClassCastException invalidPreference) {
            browserPreferences.edit().remove(SAFE_BROWSING_ENABLED_KEY).apply();
            return BrowserSettingsPolicy.DEFAULT_SAFE_BROWSING_ENABLED;
        }
    }

    private boolean readBrowserImagesBlockedPreference() {
        try {
            return browserPreferences.getBoolean(BROWSER_BLOCK_IMAGES_KEY, false);
        } catch (ClassCastException invalidPreference) {
            browserPreferences.edit().remove(BROWSER_BLOCK_IMAGES_KEY).apply();
            return false;
        }
    }

    private boolean readBrowserDesktopDefaultPreference() {
        try {
            return browserPreferences.getBoolean(BROWSER_DESKTOP_DEFAULT_KEY, false);
        } catch (ClassCastException invalidPreference) {
            browserPreferences.edit().remove(BROWSER_DESKTOP_DEFAULT_KEY).apply();
            return false;
        }
    }

    /** The search filters row is opt-in: absent or corrupt preferences fail to off. */
    private boolean readSearchFiltersEnabledPreference() {
        try {
            return browserPreferences.getBoolean(SEARCH_FILTERS_ENABLED_KEY, false);
        } catch (ClassCastException invalidPreference) {
            browserPreferences.edit().remove(SEARCH_FILTERS_ENABLED_KEY).apply();
            return false;
        }
    }

    /** Persists the filter-row choice; returns false when the preference could not be saved. */
    private boolean setSearchFiltersEnabled(boolean enabled) {
        try {
            browserPreferences.edit().putBoolean(SEARCH_FILTERS_ENABLED_KEY, enabled).apply();
        } catch (Exception unavailableStorage) {
            showToast("Search filters setting could not be saved.");
            return false;
        }
        searchFiltersEnabled = enabled;
        updateSearchFiltersRow();
        return true;
    }

    private void sanitizeStoredBrowserHistory() {
        String existing;
        try {
            existing = browserPreferences.getString(BROWSER_HISTORY_KEY, "");
        } catch (ClassCastException invalidHistoryPreference) {
            existing = "";
        }
        String sanitized = BrowserHistory.sanitizeSerialized(existing);
        if (!sanitized.equals(existing)) {
            browserPreferences.edit().putString(BROWSER_HISTORY_KEY, sanitized).apply();
        }
    }

    // AndroidX lint cannot model this app's direct framework OnBackInvokedCallback;
    // retain the legacy Activity hook only for API 32 and lower.
    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        handleDaymarkBackNavigation();
    }

    /**
     * Hardware-keyboard entry point. Only unmodified single chords are considered, and the
     * mapping lives in {@link KeyShortcuts} so it can be tested without an Activity. Dialogs own
     * their own window, so Escape still closes an open dialog first; this only sees keys the
     * Activity itself would handle.
     */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
            int shortcut = KeyShortcuts.actionFor(event.getKeyCode(), event.isCtrlPressed(),
                    event.isShiftPressed(), event.isAltPressed(), webMode);
            if (shortcut != KeyShortcuts.NONE && handleShortcut(shortcut)) return true;
        }
        return super.dispatchKeyEvent(event);
    }

    private boolean handleShortcut(int shortcut) {
        switch (shortcut) {
            case KeyShortcuts.QUICK_ADD:
                setWebMode(false);
                if (quickCaptureInput == null) return false;
                quickCaptureInput.requestFocus();
                return true;
            case KeyShortcuts.SEARCH:
                if (searchInput == null || storageLoading || storageLoadFailed) return false;
                searchInput.requestFocus();
                return true;
            case KeyShortcuts.FIND_IN_PAGE:
                showFindInPageDialog();
                return true;
            case KeyShortcuts.NEW_TAB:
                requestNewBrowserTab();
                return true;
            case KeyShortcuts.CLOSE_TAB:
                closeCurrentBrowserTab();
                return true;
            case KeyShortcuts.RELOAD_PAGE:
                if (browserWebView == null) return false;
                browserWebView.reload();
                return true;
            case KeyShortcuts.COMMAND_PALETTE:
                showCommandPalette();
                return true;
            case KeyShortcuts.ADDRESS_BAR:
                if (browserAddressInput == null) return false;
                browserAddressInput.requestFocus();
                browserAddressInput.selectAll();
                return true;
            case KeyShortcuts.CLEAR_SEARCH:
                if (webMode || searchInput == null) return false;
                if (searchQuery.isEmpty() && activeTag.isEmpty()) return false;
                searchInput.setText("");
                searchQuery = "";
                activeTag = "";
                // render() also repaints the chip row, whose selected state just changed.
                render();
                return true;
            default:
                return false;
        }
    }

    private void registerDaymarkBackCallback() {
        if (Build.VERSION.SDK_INT < 33 || daymarkBackHandle != null) return;
        daymarkBackHandle = Api33Back.register(this, this::handleDaymarkBackNavigation);
    }

    private void unregisterDaymarkBackCallback() {
        if (Build.VERSION.SDK_INT < 33 || daymarkBackHandle == null) return;
        Api33Back.unregister(this, daymarkBackHandle);
        daymarkBackHandle = null;
    }

    private void handleDaymarkBackNavigation() {
        if (browserFullscreenView != null) {
            if (browserWebView != null) browserWebView.hideCustomView();
            else exitBrowserFullscreen();
            return;
        }
        if (fullScreenWebDialog != null && fullScreenWebDialog.isShowing()) {
            closeFullScreenWebReader();
            return;
        }
        if (browserWebView != null && browserWebView.canGoBack()) {
            browserWebView.goBack();
            syncBrowserButtons();
            return;
        }
        if (webMode && browserTabs.size() > 1) {
            closeCurrentBrowserTab();
            return;
        }
        if (webMode) {
            setWebMode(false);
            return;
        }
        finish();
    }

    @Override
    protected void onPause() {
        if (browserWebView != null) {
            if (browserWebView.getUrl() != null) lastBrowserAddress = browserWebView.getUrl();
            persistLastBrowserAddress();
            cancelBrowserLoadWatchdog();
            if (stagedLoadWatchdog != null) stagedLoadWatchdog.pause();
            Log.i(BROWSER_LOG_TAG, "backgrounded; pausing WebView session: "
                    + BrowserLogPolicy.redactedOrigin(lastBrowserAddress));
            for (DaymarkWebView tab : new ArrayList<>(browserTabs)) {
                try {
                    tab.onPause();
                } catch (RuntimeException ignored) {
                    // Renderer may already be gone; do not destroy other tabs during pause.
                }
            }
            // WebView timers are process-wide. Pause them once while the Activity is backgrounded.
            try {
                browserWebView.pauseTimers();
            } catch (RuntimeException ignored) {
                // A renderer may already be gone; onResume's recovery path remains available.
            }
        }
        activityResumed = false;
        stopFocusTimerTick();
        super.onPause();
    }

    private boolean isActivityCallbackCurrent() {
        return activityCallbackGate.isOpen() && !isFinishing() && !isDestroyed();
    }

    private void postActivityCallback(Runnable callback) {
        mainHandler.post(activityCallbackGate.guard(() -> {
            if (!isActivityCallbackCurrent()) return;
            callback.run();
        }));
    }

    @Override
    protected void onDestroy() {
        if (browserChromeRestoreRunnable != null) mainHandler.removeCallbacks(browserChromeRestoreRunnable);
        if (taskChromeRestoreRunnable != null) mainHandler.removeCallbacks(taskChromeRestoreRunnable);
        unregisterDaymarkBackCallback();
        activityCallbackGate.close();
        if (undoDismissal != null) mainHandler.removeCallbacks(undoDismissal);
        if (searchDebounceRunnable != null) mainHandler.removeCallbacks(searchDebounceRunnable);
        if (webClipDialog != null && webClipDialog.isShowing()) {
            webClipDialog.setOnDismissListener(null);
            webClipDialog.dismiss();
        }
        webClipDialog = null;
        portableCancelRequested = true;
        if (!portableRestoreWorkerActive) {
            PortableBackupCodec.clear(pendingRecoveryKey);
            pendingRecoveryKey = null;
        }
        if (pendingExportArchive != null && pendingExportArchive.exists()) pendingExportArchive.delete();
        if (!isChangingConfigurations()) discardPendingPortableImport();
        if (activeUpdateDownloader != null) activeUpdateDownloader.cancel();
        if (updateDownloadDialog != null && updateDownloadDialog.isShowing()) updateDownloadDialog.dismiss();
        // Recovery metadata and the verified cache file outlive this Activity/process instance.
        pendingVerifiedApk = null;
        pendingVerifiedRelease = null;
        pendingSaveTransaction = null;
        if (storageExecutor != null) storageExecutor.shutdown();
        if (updaterExecutor != null) updaterExecutor.shutdownNow();
        if (browserAddressNoticeView != null) browserAddressNoticeView.dispose();
        stopFocusTimerTick();
        if (focusTimerPanel != null) focusTimerPanel.close();
        if (browserWebView != null) discardBrowserWebView();
        super.onDestroy();
    }

    /** Keep only the unsaved clip draft in memory through a configuration change. */
    @Override
    public Object onRetainNonConfigurationInstance() {
        return pendingWebClip;
    }

    static void saveWebClipDraftState(Bundle outState, WebClip.Draft draft) {
        WebClip.Draft bounded = draft == null ? null : WebClip.restoreDraft(
                draft.title, draft.notes, draft.excerptShortened, draft.sourceTreatment.name(), draft.stateToken);
        if (bounded == null) {
            outState.remove(STATE_WEB_CLIP_DRAFT_PRESENT);
            outState.remove(STATE_WEB_CLIP_DRAFT_TITLE);
            outState.remove(STATE_WEB_CLIP_DRAFT_NOTES);
            outState.remove(STATE_WEB_CLIP_DRAFT_SHORTENED);
            outState.remove(STATE_WEB_CLIP_DRAFT_SOURCE_TREATMENT);
            outState.remove(STATE_WEB_CLIP_DRAFT_TOKEN);
            return;
        }
        outState.putBoolean(STATE_WEB_CLIP_DRAFT_PRESENT, true);
        outState.putString(STATE_WEB_CLIP_DRAFT_TITLE, bounded.title);
        outState.putString(STATE_WEB_CLIP_DRAFT_NOTES, bounded.notes);
        outState.putBoolean(STATE_WEB_CLIP_DRAFT_SHORTENED, bounded.excerptShortened);
        outState.putString(STATE_WEB_CLIP_DRAFT_SOURCE_TREATMENT, bounded.sourceTreatment.name());
        outState.putString(STATE_WEB_CLIP_DRAFT_TOKEN, bounded.stateToken);
    }

    static WebClip.Draft restoreWebClipDraftState(Bundle savedInstanceState, String activeStateToken) {
        if (savedInstanceState == null || activeStateToken == null
                || !savedInstanceState.getBoolean(STATE_WEB_CLIP_DRAFT_PRESENT, false)) return null;
        try {
            WebClip.Draft restored = WebClip.restoreDraft(
                    savedInstanceState.getString(STATE_WEB_CLIP_DRAFT_TITLE),
                    savedInstanceState.getString(STATE_WEB_CLIP_DRAFT_NOTES),
                    savedInstanceState.getBoolean(STATE_WEB_CLIP_DRAFT_SHORTENED, false),
                    savedInstanceState.getString(STATE_WEB_CLIP_DRAFT_SOURCE_TREATMENT),
                    savedInstanceState.getString(STATE_WEB_CLIP_DRAFT_TOKEN));
            return restored != null && activeStateToken.equals(restored.stateToken) ? restored : null;
        } catch (ClassCastException malformedState) {
            return null;
        }
    }

    static boolean commitWebClipDraftToken(SharedPreferences.Editor editor, String stateToken) {
        try {
            if (stateToken == null) editor.remove(WEB_CLIP_ACTIVE_TOKEN_KEY);
            else editor.putString(WEB_CLIP_ACTIVE_TOKEN_KEY, stateToken);
            return editor.commit();
        } catch (RuntimeException persistenceFailure) {
            return false;
        }
    }

    static String activeWebClipDraftToken(SharedPreferences preferences) {
        try {
            return preferences.getString(WEB_CLIP_ACTIVE_TOKEN_KEY, null);
        } catch (ClassCastException malformedPreference) {
            return null;
        }
    }

    private boolean setPendingWebClipDraft(WebClip.Draft draft) {
        if (draft != null) pendingWebClip = draft;
        final SharedPreferences.Editor editor;
        try {
            editor = getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit();
        } catch (RuntimeException persistenceFailure) {
            Log.w("Daymark-WebClip", "Could not open draft lifecycle token storage");
            return false;
        }
        if (!commitWebClipDraftToken(editor, draft == null ? null : draft.stateToken)) {
            Log.w("Daymark-WebClip", "Could not persist the transient draft lifecycle token");
            return false;
        }
        pendingWebClip = draft;
        return true;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (pendingAttachmentTaskId != null) {
            outState.putString(STATE_PENDING_ATTACHMENT_TASK, pendingAttachmentTaskId);
        }
        if (!stagedSharedAttachmentUris.isEmpty()) {
            outState.putParcelableArrayList(STATE_SHARED_ATTACHMENT_URIS,
                    new ArrayList<>(stagedSharedAttachmentUris));
            if (pendingSharedTaskTitle != null) outState.putString(STATE_SHARED_TASK_TITLE, pendingSharedTaskTitle);
            if (pendingSharedTaskNotes != null) outState.putString(STATE_SHARED_TASK_NOTES, pendingSharedTaskNotes);
        }
        outState.putBoolean(STATE_WEB_MODE, webMode);
        if (!webMode && quickCaptureInput != null && quickCaptureInput.getText() != null) {
            taskDraft = quickCaptureInput.getText().toString();
        }
        if (taskDraft != null && !taskDraft.isEmpty()) {
            outState.putString(STATE_TASK_DRAFT, taskDraft);
        }
        saveWebClipDraftState(outState, pendingWebClip);
        PortableImportGrantRecovery.Selection pendingSelection = pendingPortableImportSelection();
        if (pendingSelection != null) {
            try {
                PortableImportGrantRecovery.ActivityState saved = portableBackupManager
                        .activityStateForSelection(pendingSelection);
                if (saved != null) {
                    outState.putString(STATE_PENDING_PORTABLE_IMPORT_URI, saved.uri);
                    outState.putString(STATE_PENDING_PORTABLE_IMPORT_TOKEN, saved.operationToken);
                }
            } catch (IOException ignored) {
                // An incomplete or unreadable journal is recovered conservatively on startup.
            }
        }
        if (pendingSaveTransaction != null) {
            outState.putSerializable(PENDING_SAVE_STATE_KEY, pendingSaveTransaction);
        }
        if (browserWebView != null) {
            try {
                Bundle browserState = new Bundle();
                browserWebView.saveState(browserState);
                outState.putBundle(STATE_BROWSER_WEBVIEW, browserState);
                String currentUrl = browserWebView.getUrl();
                if (BrowserAddress.isAllowedWebUrl(currentUrl)) {
                    lastBrowserAddress = currentUrl;
                }
            } catch (RuntimeException stateFailure) {
                Log.w(BROWSER_LOG_TAG, "WebView state could not be saved; URL fallback will be used", stateFailure);
            }
        }
        if (BrowserAddress.isAllowedWebUrl(lastBrowserAddress)) {
            outState.putString(STATE_BROWSER_LAST_URL, lastBrowserAddress);
            persistLastBrowserAddress();
        }
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        activityResumed = true;
        if (storageReady) refreshFocusSessionAfterResume();
        dispatchPendingReminderTask();
        if (browserWebView != null) {
            try {
                browserWebView.resumeTimers();
            } catch (RuntimeException ignored) {
                Log.w(BROWSER_LOG_TAG, "WebView timers could not resume cleanly");
            }
            for (DaymarkWebView tab : new ArrayList<>(browserTabs)) {
                try {
                    tab.onResume();
                } catch (RuntimeException ignored) {
                    // A tab with a gone renderer will be handled by its renderer callback.
                }
            }
            Log.i(BROWSER_LOG_TAG, "resumed; retained WebView session");
            if (browserPageLoading && lastBrowserAddress != null
                    && browserNetworkPolicy != null && browserNetworkPolicy.allowsRemoteLoads()
                    && BrowserAddress.isAllowedWebUrl(lastBrowserAddress)) {
                scheduleBrowserLoadWatchdog(lastBrowserAddress);
            }
        } else if (webMode && browserNetworkPolicy != null
                && browserNetworkPolicy.allowsRemoteLoads()) {
            restoreBrowserSessionOrLastUrl();
        }
        if (!updateTransferRunning && !verifiedSaveRunning && pendingSaveTransaction == null
                && pendingVerifiedApk == null
                && !recoverPendingVerifiedUpdate()) {
            checkForUpdates(false);
        }
        checkDueReminders();
        showPendingWebClip();
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_EXPORT_EXTENSION) {
            String malformedFileName = pendingMalformedExtensionExportFileName;
            String malformedSha256 = pendingMalformedExtensionExportSha256;
            pendingMalformedExtensionExportFileName = null;
            pendingMalformedExtensionExportSha256 = null;
            if (malformedFileName != null) {
                if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
                if (extensionRuntime == null || malformedSha256 == null) {
                    showToast("The recovery file could not be exported.");
                    return;
                }
                try {
                    byte[] raw = extensionRuntime.store().readMalformedUserPackBytes(
                            malformedFileName, malformedSha256);
                    try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                        if (out == null) throw new IOException("Could not write the recovery file.");
                        out.write(raw);
                    }
                    showToast("Raw extension recovery bytes exported.");
                } catch (Exception exception) {
                    showToast("The file changed or could not be exported. Refresh Extensions and try again.");
                }
                return;
            }
            String exportId = pendingExtensionExportId;
            pendingExtensionExportId = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            if (extensionRuntime == null || exportId == null) return;
            String json = extensionRuntime.store().userPackJson(exportId);
            if (json == null) {
                showToast("This extension could not be exported.");
                return;
            }
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new IOException("Could not write the extension file.");
                out.write(json.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                showToast("Extension exported.");
            } catch (Exception exception) {
                showToast("Extension could not be exported.");
            }
            return;
        }
        if (requestCode == REQUEST_IMPORT_EXTENSION) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            byte[] bytes;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IOException("Could not open extension file.");
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    if (out.size() + read > 5 * 1024 * 1024) throw new IOException("Extension file is too large.");
                    out.write(buffer, 0, read);
                }
                bytes = out.toByteArray();
            }
            BrowserExtension parsed;
            String raw = new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
            String trimmed = raw.trim();
            String lowerName = uri.toString().toLowerCase(Locale.ROOT);
            if (trimmed.startsWith("{")) {
                org.json.JSONObject probe = new org.json.JSONObject(trimmed);
                parsed = (probe.has("content_scripts") || probe.has("manifest_version"))
                        ? ExtensionPackageParser.parseWebExtensionManifest(trimmed)
                        : ExtensionPackageParser.parseDaymarkJson(trimmed, false);
            } else if (trimmed.contains("==UserScript==")) {
                parsed = ExtensionPackageParser.parseUserScript(raw);
            } else if (lowerName.endsWith(".zip") || lowerName.endsWith(".xpi") || lowerName.endsWith(".crx")
                    || (bytes.length >= 2 && bytes[0] == 'P' && bytes[1] == 'K')
                    || (bytes.length >= 4 && bytes[0] == 'C' && bytes[1] == 'r' && bytes[2] == '2' && bytes[3] == '4')) {
                parsed = ExtensionPackageParser.parseWebExtensionArchive(bytes);
            } else {
                throw new IllegalArgumentException("Unsupported extension format.");
            }

            String warning = parsed.warnings == null || parsed.warnings.isEmpty()
                    ? "No unsupported API warnings."
                    : parsed.warnings;
            String summary = "Name: " + parsed.name + "\nVersion: " + parsed.version +
                    "\nMatches: " + parsed.matches.size() +
                    "\nCSS: " + parsed.css.length() + " chars · JS: " + parsed.js.length() +
                    "\n\n" + warning +
                    "\n\nDaymark will keep this pack local and will not provide privileged browser APIs.";
            new AlertDialog.Builder(this)
                    .setTitle("Review extension")
                    .setMessage(summary)
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Install", (d, w) -> {
                        try {
                            extensionRuntime.store().installUserPack(parsed);
                            showToast("Extension installed.");
                            showBrowserExtensionsManager();
                        } catch (Exception exception) {
                            showToast("Extension could not be installed.");
                        }
                    }).show();
        } catch (Exception exception) {
            showToast("Invalid or unsupported extension file.");
        }
            return;
        }

        UpdaterActivityResultRouter.Route updaterRoute = UpdaterActivityResultRouter.route(
                requestCode, resultCode == RESULT_OK, data != null && data.getData() != null);
        if (updaterRoute != UpdaterActivityResultRouter.Route.NOT_UPDATER) {
            PendingSaveTransaction transaction = pendingSaveTransaction;
            File verifiedApk = pendingVerifiedApk;
            UpdaterCore.Release release = pendingVerifiedRelease;
            pendingSaveTransaction = null;
            pendingVerifiedApk = null;
            pendingVerifiedRelease = null;
            if (transaction == null || verifiedApk == null || release == null
                    || !transaction.isValidFor(release)) {
                if (updaterRoute == UpdaterActivityResultRouter.Route.SELECTED) {
                    cleanStalePickerResult(data.getData());
                }
                recoverPendingVerifiedUpdate();
                return;
            }
            if (updaterRoute == UpdaterActivityResultRouter.Route.CANCELLED) {
                if (!recoverPendingVerifiedUpdate()) {
                    showSaveFailureChoices(release, verifiedApk,
                            "No save location was selected. The verified update remains in app-private storage.");
                }
                return;
            }
            Uri destination = data.getData();
            verifiedSaveRunning = true;
            updaterExecutor.execute(() -> {
                boolean saved = false;
                String failureMessage = null;
                try {
                    revalidatePendingSaveTransaction(transaction, verifiedApk, release);
                    copyVerifiedApkToDocument(verifiedApk, destination, release, transaction);
                    saved = true;
                } catch (Exception exception) {
                    failureMessage = "The verified APK could not be saved safely. The source is revalidated before copying, the destination is read back before finalization, and interrupted copies use a .daymark-incomplete marker; if the provider failed during finalization, check the chosen folder before retrying. The verified source remains in app-private storage for retry or explicit discard.";
                }
                final boolean savedResult = saved;
                final String saveFailure = failureMessage;
                mainHandler.post(() -> {
                    verifiedSaveRunning = false;
                    if (!activityResumed || isFinishing() || isDestroyed()) return;
                    if (savedResult) {
                        showInfo("Verified APK saved", "A copy was saved to your chosen location. Daymark did not open an installer or install it. The verified app-private copy remains available until you explicitly discard it; open the saved copy yourself from Files if you choose to continue.");
                    } else {
                        showSaveFailureChoices(release, verifiedApk, saveFailure);
                    }
                });
            });
            return;
        }
        if (requestCode == REQUEST_REMINDER_SOUND) {
            if (resultCode != RESULT_OK || data == null) return;
            Uri picked = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
            TaskReminderScheduler.applySound(this, picked);
            showToast(picked == null
                    ? "Task reminders will use the default notification sound."
                    : "Task reminders will use the chosen notification sound.");
            return;
        }
        if (requestCode == REQUEST_ATTACH_DOCUMENT) {
            String taskId = pendingAttachmentTaskId;
            pendingAttachmentTaskId = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            if (taskId == null) {
                showToast("The task was no longer available. Choose it again to attach this file.");
                return;
            }
            if (!storageReady && storageLoading) {
                pendingPickedAttachmentUri = data.getData();
                pendingPickedAttachmentTaskId = taskId;
                showToast("Opening encrypted tasks; the selected file will be read after they are ready.");
                return;
            }
            importAttachment(taskId, data.getData());
            return;
        }
        if (requestCode == REQUEST_PORTABLE_EXPORT) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                finishPortableExport("Backup export cancelled. No task data was changed.");
                return;
            }
            if (pendingRecoveryKey == null || pendingExportArchive == null) {
                finishPortableExport("The recovery key was cleared before export finished. Start a new export.");
                return;
            }
            writePortableExport(data.getData(), pendingExportArchive);
            return;
        }
        if (requestCode == REQUEST_PORTABLE_IMPORT) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            if (!retainPortableImportUri(data.getData(), data.getFlags())) return;
            showPortableImportKeyDialog();
        }
    }

    private void cleanStalePickerResult(Uri destination) {
        // This callback is only for our ACTION_CREATE_DOCUMENT request. Rename/delete the returned
        // newly-created URI itself; never search for, or delete, a document by display name.
        Uri cleanupUri = destination;
        String orphanName = "Daymark-orphaned-save-"
                + UUID.randomUUID().toString().replace("-", "").toLowerCase(Locale.ROOT) + ".tmp";
        try {
            Uri marked = DocumentsContract.renameDocument(getContentResolver(), cleanupUri, orphanName);
            if (marked != null) cleanupUri = marked;
        } catch (Exception ignored) {
            // Providers may not support rename; still attempt deletion of this exact returned URI.
        }
        try {
            DocumentsContract.deleteDocument(getContentResolver(), cleanupUri);
        } catch (Exception ignored) {
            // If cleanup is unsupported, a successful rename leaves a conspicuous orphan marker.
        }
    }

    private void revalidatePendingSaveTransaction(PendingSaveTransaction transaction,
            File verifiedApk, UpdaterCore.Release release) throws Exception {
        UpdaterRecoveryStore.PendingUpdate retained = updaterRecoveryStore.readPending();
        if (retained == null || !transaction.isValidFor(retained.release)
                || !transaction.isValidFor(release)
                || !verifiedApk.getCanonicalFile().equals(retained.verifiedApk.getCanonicalFile())
                || !verifiedApk.isFile()) {
            throw new IOException("The pending picker transaction no longer matches the retained verified update.");
        }
        AndroidApkVerifier verifier = new AndroidApkVerifier(getApplicationContext());
        UpdaterCore.verifyDownloadedArtifact(release, verifiedApk, getPackageName(), currentVersionCode(),
                Build.VERSION.SDK_INT, verifier.installedSignerSha256(),
                UpdaterPublisherConfig.PUBLISHER_SIGNER_SHA256, verifier);
    }

    private int themeResource(int mode) {
        if (mode == THEME_LIGHT) return R.style.AppThemeLight;
        if (mode == THEME_DARK) return R.style.AppThemeDark;
        return R.style.AppTheme;
    }

    private void buildInterface() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(palette.background);
        root.setClipToPadding(false);

        appTopBar = buildTopBar();
        root.addView(appTopBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        sharedComposer = buildSharedComposer();

        ScrollView scrollView = new ScrollView(this);
        scrollView.setFillViewport(false);
        scrollView.setClipToPadding(false);
        taskScrollView = scrollView;
        taskScrollView.setOnScrollChangeListener((View view, int x, int y, int oldX, int oldY) -> {
            if (webMode) return;
            UiMotionPolicy.ChromeScrollAction action = UiMotionPolicy.chromeActionForScrollDelta(
                    y - oldY, dp(UiMotionPolicy.CHROME_SCROLL_THRESHOLD_DP));
            if (action == UiMotionPolicy.ChromeScrollAction.HIDE) {
                setTaskChromeHidden(true);
            } else if (action == UiMotionPolicy.ChromeScrollAction.SHOW) {
                setTaskChromeHidden(false);
            } else if (taskChromeHidden) {
                hideTaskComposerWhenOffscreen();
            }
            scheduleTaskChromeRestore();
        });
        LinearLayout.LayoutParams scrollParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        taskScreen = scrollView;
        root.addView(scrollView, scrollParams);

        int screenWidthDp = getResources().getConfiguration().screenWidthDp;
        TasksHomeLayoutPolicy.Layout homeLayout = TasksHomeLayoutPolicy.forWidthDp(screenWidthDp);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(homeLayout.horizontalPaddingDp), dp(14),
                dp(homeLayout.horizontalPaddingDp), dp(24));
        // Content-sized gradient reveals a gentle color blend naturally during scrolling.
        // It avoids per-frame allocations, timers, and changes to the existing scroll listener.
        content.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                ScrollThemeColor.gradientColors(
                        palette.background, palette.accentSoft, palette.surfaceAlt, highContrast)));
        android.widget.FrameLayout contentFrame = new android.widget.FrameLayout(this);
        contentFrame.setClipChildren(false);
        contentFrame.setClipToPadding(false);
        int contentWidth = homeLayout.maxContentWidthDp <= 0
                ? ViewGroup.LayoutParams.MATCH_PARENT
                : dp(Math.min(screenWidthDp, homeLayout.maxContentWidthDp));
        android.widget.FrameLayout.LayoutParams contentParams =
                new android.widget.FrameLayout.LayoutParams(contentWidth,
                        ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        contentFrame.addView(content, contentParams);
        scrollView.addView(contentFrame, new ScrollView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        content.addView(sharedComposer, bottomMargin(dp(8)));

        addDashboardHeading(content);
        addPrivacyCard(content);
        // DEMO SUGGESTION home card removed (#225); ranking still available in task list.
        // addSuggestionCard(content);
        addTaskSection(content);

        browserScreen = buildBrowserScreen();
        browserScreen.setVisibility(View.GONE);
        root.addView(browserScreen, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        addUndoBar();
        bottomNavigationBar = buildBottomNavigationBar();
        root.addView(bottomNavigationBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        applySystemBarsAndInsets();
        setContentView(root);
        root.requestApplyInsets();
        syncModeUi();
        render();
    }

    private LinearLayout buildBottomNavigationBar() {
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setBackgroundColor(palette.surface);

        View topDivider = new View(this);
        topDivider.setBackgroundColor(palette.line);
        container.addView(topDivider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(4), dp(3), dp(4), dp(3));

        LinearLayout.LayoutParams tabParams = new LinearLayout.LayoutParams(0, dp(50), 1f);

        navTasksTab = buildNavTab("✓", "Tasks", "View your tasks and dashboard", view -> setWebMode(false));
        navWebTab = buildNavTab("🌐", "Web", "Open web browser and search", view -> setWebMode(true));
        navSettingsTab = buildNavTab("⚙", "Settings", "Open Daymark settings", view -> showSettingsDialog());

        bar.addView(navTasksTab, tabParams);
        bar.addView(navWebTab, tabParams);
        bar.addView(navSettingsTab, tabParams);

        container.addView(bar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return container;
    }


    /** Subtle scale press feedback on navigation tabs; skipped under reduced motion. */
    private void applyPressFeedback(View tab) {
        if (tab == null) return;
        tab.setOnTouchListener((v, event) -> {
            if (WorkspaceMotion.isReducedMotionPublic(v)) return false;
            switch (event.getAction()) {
                case android.view.MotionEvent.ACTION_DOWN:
                    v.animate().scaleX(0.96f).scaleY(0.96f).setDuration(80).start();
                    break;
                case android.view.MotionEvent.ACTION_UP:
                case android.view.MotionEvent.ACTION_CANCEL:
                    v.animate().scaleX(1f).scaleY(1f).setDuration(120).start();
                    break;
            }
            return false;
        });
    }

    private View buildNavTab(String symbol, String label, String contentDesc, View.OnClickListener listener) {
        LinearLayout tab = new LinearLayout(this);
        tab.setOrientation(LinearLayout.VERTICAL);
        tab.setGravity(Gravity.CENTER);
        tab.setClickable(true);
        tab.setFocusable(true);
        tab.setContentDescription(contentDesc);
        tab.setOnClickListener(listener);
        applyPressFeedback(tab);

        TextView iconView = text(symbol, 16, palette.muted, Typeface.NORMAL);
        iconView.setGravity(Gravity.CENTER);
        TextView labelView = text(label, 11, palette.muted, Typeface.NORMAL);
        labelView.setGravity(Gravity.CENTER);

        if ("Tasks".equals(label)) {
            navTasksIcon = iconView;
            navTasksLabel = labelView;
        } else if ("Web".equals(label)) {
            navWebIcon = iconView;
            navWebLabel = labelView;
        } else if ("Templates".equals(label)) {
            navTemplatesIcon = iconView;
            navTemplatesLabel = labelView;
        } else if ("Settings".equals(label)) {
            navSettingsIcon = iconView;
            navSettingsLabel = labelView;
        }

        tab.addView(iconView);
        tab.addView(labelView);
        return tab;
    }

    private void syncBottomNavSelection() {
        if (navTasksTab == null || navWebTab == null) return;
        boolean inWeb = webMode;

        // Tasks tab
        if (navTasksIcon != null && navTasksLabel != null) {
            navTasksIcon.setTextColor(inWeb ? palette.muted : palette.accent);
            navTasksIcon.setTypeface(Typeface.create("sans-serif", inWeb ? Typeface.NORMAL : Typeface.BOLD));
            navTasksLabel.setTextColor(inWeb ? palette.muted : palette.accent);
            navTasksLabel.setTypeface(Typeface.create("sans-serif", inWeb ? Typeface.NORMAL : Typeface.BOLD));
            navTasksTab.setBackground(inWeb ? null : shape(palette.accentSoft, 16, palette.accentSoft));
            navTasksTab.setContentDescription(inWeb
                    ? "Tasks page. Switch to tasks and dashboard."
                    : "Tasks page, selected.");
        }

        // Web tab
        if (navWebIcon != null && navWebLabel != null) {
            navWebIcon.setTextColor(inWeb ? palette.accent : palette.muted);
            navWebIcon.setTypeface(Typeface.create("sans-serif", inWeb ? Typeface.BOLD : Typeface.NORMAL));
            navWebLabel.setTextColor(inWeb ? palette.accent : palette.muted);
            navWebLabel.setTypeface(Typeface.create("sans-serif", inWeb ? Typeface.BOLD : Typeface.NORMAL));
            navWebTab.setBackground(inWeb ? shape(palette.accentSoft, 16, palette.accentSoft) : null);
            navWebTab.setContentDescription(inWeb
                    ? "Web browser page, selected."
                    : "Web browser page. Switch to web browser and search.");
        }

        // Templates & Settings tabs
        if (navSettingsIcon != null && navSettingsLabel != null) {
            navSettingsIcon.setTextColor(palette.muted);
            navSettingsLabel.setTextColor(palette.muted);
        }
    }

    private View buildTopBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(18), dp(12), dp(18), dp(8));

        LinearLayout mark = new LinearLayout(this);
        mark.setGravity(Gravity.CENTER);
        TextView markText = text("d", 20, Color.WHITE, Typeface.BOLD);
        mark.setBackground(shape(palette.accent, 22, palette.accent));
        mark.addView(markText);
        LinearLayout.LayoutParams markParams = new LinearLayout.LayoutParams(dp(38), dp(38));
        bar.addView(mark, markParams);

        LinearLayout brand = new LinearLayout(this);
        brand.setOrientation(LinearLayout.VERTICAL);
        brand.setPadding(dp(10), 0, 0, 0);
        TextView brandName = text("daymark", 16, palette.text, Typeface.BOLD);
        TextView brandCaption = text("PERSONAL SPACE", 9, palette.muted, Typeface.BOLD);
        brandCaption.setLetterSpacing(0.13f);
        brand.addView(brandName);
        brand.addView(brandCaption);
        bar.addView(brand, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        pathButton = plainButton(powerMode ? "Simple mode" : "Power mode");
        pathButton.setContentDescription(powerMode
                ? "Switch to Simple mode. Your tasks will stay the same."
                : "Switch to Power mode for search, filters, and suggestions. Your tasks will stay the same.");
        pathButton.setOnClickListener(view -> toggleExperienceMode());
        // Keep the main header focused; advanced task mode remains available from More.
        pathButton.setVisibility(View.GONE);
        // Settings live in the bottom navigation; avoid a duplicate top-right More button.
        return bar;
    }

    private void addDashboardHeading(LinearLayout content) {
        // Compact heading: maximize task-list viewport (owner feedback).
        dateHeading = text("YOUR DAY", 9, palette.muted, Typeface.BOLD);
        dateHeading.setLetterSpacing(0.12f);
        content.addView(dateHeading, bottomMargin(dp(4)));

        TextView heading = text("What do you want to get done?", 22, palette.text, Typeface.BOLD);
        heading.setLineSpacing(0, 1.0f);
        content.addView(heading, bottomMargin(dp(8)));

        LinearLayout stats = horizontalCard(palette.surface);
        addStat(stats, "Open", openCount = text("0", 18, palette.accent, Typeface.BOLD));
        addStat(stats, "Today", dueTodayCount = text("0", 18, palette.text, Typeface.BOLD));
        content.addView(stats, bottomMargin(dp(10)));
    }

    private void addStat(LinearLayout parent, String label, TextView value) {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(dp(13), dp(11), dp(8), dp(10));
        TextView caption = text(label, 12, palette.muted, Typeface.BOLD);
        column.addView(caption, bottomMargin(dp(3)));
        column.addView(value);
        parent.addView(column, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    }

    private void addPrivacyCard(LinearLayout content) {
        // Keep the live storage status view attached so load/save failures remain actionable,
        // but remove the large permanent privacy marketing banner from the dashboard.
        LinearLayout statusRow = new LinearLayout(this);
        statusRow.setGravity(Gravity.CENTER_VERTICAL);
        statusRow.setPadding(dp(8), dp(2), dp(8), dp(2));

        storageStatus = text("Opening encrypted storage…", 11, palette.muted, Typeface.NORMAL);
        storageStatus.setGravity(Gravity.CENTER_VERTICAL);
        storageStatus.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        storageStatus.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence text, int start, int before, int count) {
                storageStatus.setVisibility("Encrypted storage ready".contentEquals(text)
                        ? View.GONE : View.VISIBLE);
            }
            @Override public void afterTextChanged(Editable text) { }
        });
        statusRow.addView(storageStatus, new LinearLayout.LayoutParams(0, dp(28), 1f));

        cancelAttachmentButton = compactButton("Cancel", true);
        cancelAttachmentButton.setContentDescription("Cancel the active import or backup before it is committed");
        cancelAttachmentButton.setVisibility(View.GONE);
        cancelAttachmentButton.setOnClickListener(view -> requestOperationCancel());
        statusRow.addView(cancelAttachmentButton, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        content.addView(statusRow, bottomMargin(dp(5)));
    }

    private View buildSharedComposer() {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(12), dp(9), dp(12), dp(9));
        card.setBackground(shape(palette.surface, 20, palette.line));
        card.setElevation(dp(1));

        LinearLayout quickActions = new LinearLayout(this);
        quickActions.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        Button searchTasksShortcut = compactButton("⌕", false);
        searchTasksShortcut.setContentDescription("Show task search");
        searchTasksShortcut.setOnClickListener(view -> {
            if (searchControlView == null) return;
            searchControlView.setVisibility(searchControlView.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
            boolean searchVisible = searchControlView.getVisibility() == View.VISIBLE;
            view.setContentDescription(searchVisible ? "Hide task search" : "Show task search");
            if (searchVisible && searchInput != null) {
                searchInput.requestFocus();
            }
        });
        quickActions.addView(searchTasksShortcut);
        card.addView(quickActions, bottomMargin(dp(7)));
        LinearLayout searchHost = new LinearLayout(this);
        searchHost.setOrientation(LinearLayout.VERTICAL);
        searchHost.setVisibility(View.GONE);
        searchControlView = searchHost;
        card.addView(searchHost, bottomMargin(dp(7)));

        quickCaptureInput = new EditText(this);
        quickCaptureInput.setSingleLine(true);
        quickCaptureInput.setTextSize(16 * textScale);
        quickCaptureInput.setHint("Type a task in your own words");
        quickCaptureInput.setContentDescription("What do you want to get done? Type a task");
        quickCaptureInput.setImeOptions(EditorInfo.IME_ACTION_DONE);
        quickCaptureInput.setFilters(new InputFilter[] { new InputFilter.LengthFilter(2048) });
        quickCaptureInput.setPadding(dp(12), dp(8), dp(12), dp(8));
        quickCaptureInput.setMinHeight(dp(48));
        quickCaptureInput.setMinimumHeight(dp(48));
        quickCaptureInput.setTextColor(palette.text);
        quickCaptureInput.setHintTextColor(palette.muted);
        quickCaptureInput.setBackground(shape(palette.background, 14, palette.line));
        quickCaptureInput.setText(webMode ? "" : taskDraft);
        if (!webMode && taskDraft != null && !taskDraft.isEmpty()) {
            quickCaptureInput.setSelection(Math.min(taskDraft.length(), 2048));
        }
        card.addView(quickCaptureInput, bottomMargin(dp(7)));

        LinearLayout smartChips = new LinearLayout(this);
        smartChips.setGravity(Gravity.CENTER_VERTICAL);
        Button todayChip = compactButton("Today", false);
        Button tomorrowChip = compactButton("Tomorrow", false);
        Button highChip = compactButton("High", false);
        Button detailsChip = compactButton("Details", false);
        todayChip.setOnClickListener(v -> appendSmartToken(" today"));
        tomorrowChip.setOnClickListener(v -> appendSmartToken(" tomorrow"));
        highChip.setOnClickListener(v -> appendSmartToken(" high"));
        detailsChip.setOnClickListener(v -> showTaskEditor(null, quickCaptureInput.getText().toString()));
        smartChips.addView(todayChip, new LinearLayout.LayoutParams(0, dp(42), 1f));
        LinearLayout.LayoutParams chip2 = new LinearLayout.LayoutParams(0, dp(42), 1f); chip2.leftMargin = dp(5); smartChips.addView(tomorrowChip, chip2);
        LinearLayout.LayoutParams chip3 = new LinearLayout.LayoutParams(0, dp(42), 1f); chip3.leftMargin = dp(5); smartChips.addView(highChip, chip3);
        LinearLayout.LayoutParams chip4 = new LinearLayout.LayoutParams(0, dp(42), 1f); chip4.leftMargin = dp(5); smartChips.addView(detailsChip, chip4);
        // Smart chips removed from home composer (#225); use full editor for date/priority.

        taskActions = new LinearLayout(this);
        taskActions.setOrientation(LinearLayout.VERTICAL);
        addTaskButton = compactButton("Add task", false);
        addTaskButton.setContentDescription("Add this task in the full editor with the captured text");
        addTaskButton.setOnClickListener(view -> {
            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            String draft = quickCaptureInput.getText() == null
                    ? "" : quickCaptureInput.getText().toString();
            showTaskEditor(null, draft);
        });
        taskActions.addView(addTaskButton, bottomMargin(dp(5)));

        // Templates are contextual under Settings and are not shown as a permanent home action.
        addDetailsButton = null;
        captureFeedback = text(powerMode
                        ? "Power mode adds search, filters, and ranked task suggestions. It uses the same tasks."
                        : "",
                12, palette.muted, Typeface.NORMAL);
        captureFeedback.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        taskActions.addView(captureFeedback);
        card.addView(taskActions);

        webActions = new LinearLayout(this);
        webActions.setOrientation(LinearLayout.VERTICAL);
        browserOnlineToggle = null;
        TextView connectionHint = text(
                "Internet access is requested when you search or open a site.",
                12, palette.muted, Typeface.NORMAL);
        connectionHint.setPadding(dp(2), dp(5), dp(2), dp(5));
        connectionHint.setContentDescription(
                "Daymark opens a website only when you submit a search or tap a site. Online browsing is on by default.");
        webActions.addView(connectionHint, bottomMargin(dp(2)));
        LinearLayout providerRow = new LinearLayout(this);
        providerRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView providerLabel = text("Search with", 12, palette.muted, Typeface.BOLD);
        providerRow.addView(providerLabel, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        searchEngineSpinner = new Spinner(this);
        String[] engineLabels = new String[BrowserAddress.SearchEngine.values().length];
        for (int index = 0; index < engineLabels.length; index++) {
            engineLabels[index] = BrowserAddress.SearchEngine.values()[index].label;
        }
        ArrayAdapter<String> engineAdapter = new ArrayAdapter<>(this,
                android.R.layout.simple_spinner_item, engineLabels);
        engineAdapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        searchEngineSpinner.setAdapter(engineAdapter);
        searchEngineSpinner.setMinimumHeight(dp(48));
        searchEngineSpinner.setContentDescription("Choose a search engine. DuckDuckGo is the default.");
        int engineIndex = java.util.Arrays.asList(engineLabels).indexOf(searchEngine.label);
        searchEngineSpinner.setSelection(Math.max(0, engineIndex));
        searchEngineSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                if (position < 0 || position >= BrowserAddress.SearchEngine.values().length) return;
                selectSearchEngine(BrowserAddress.SearchEngine.values()[position]);
            }

            @Override public void onNothingSelected(AdapterView<?> parent) { }
        });
        providerRow.addView(searchEngineSpinner, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        webGoButton = primaryButton("Go");
        webGoButton.setContentDescription("Send this search to the selected provider or open the entered web address");
        webGoButton.setOnClickListener(view -> navigateFromInput());
        providerRow.addView(webGoButton, new LinearLayout.LayoutParams(dp(76), dp(48)));
        webActions.addView(providerRow);
        TextView requestNote = text("Browsing starts ready for explicit searches and sites; no page opens until you tap Go or a provider shortcut. Requests send the query or URL and normal connection data (such as IP address and browser identification) to the chosen destination, which may log it; pages may contact third parties. Android System WebView Safe Browsing is a separate platform-managed service that may contact Google/Play Services for threat-list updates or URL-hash checks, depending on WebView/device settings. Daymark sends no task text or app telemetry; WebView diagnostic metrics are opted out. HTTP pages are allowed and labelled \"Not encrypted\"; HTTPS pages are encrypted.",
                11, palette.muted, Typeface.NORMAL);
        webActions.addView(requestNote, topMargin(dp(3)));
        card.addView(webActions);

        quickCaptureInput.setOnEditorActionListener((view, actionId, event) -> {
            boolean enter = event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER
                    && event.getAction() == KeyEvent.ACTION_DOWN;
            if (webMode && (actionId == EditorInfo.IME_ACTION_SEARCH
                    || actionId == EditorInfo.IME_ACTION_GO || enter)) {
                navigateFromInput();
                return true;
            }
            if (!webMode && (actionId == EditorInfo.IME_ACTION_DONE || enter)) {
                addQuickTask();
                return true;
            }
            return false;
        });
        quickCaptureInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence value, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence value, int start, int before, int count) { }
            @Override public void afterTextChanged(Editable editable) {
                if (!webMode) taskDraft = editable == null ? "" : editable.toString();
            }
        });
        return card;
    }

    private View buildBrowserAddressBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.VERTICAL);
        bar.setPadding(dp(8), dp(6), dp(8), dp(4));
        bar.setBackground(shape(palette.surface, 22, palette.line));

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        browserAddressNoticeView = new BrowserAddressNoticeView(this);
        browserAddressNoticeView.setMaxInlineWidthPx(dp(96));
        browserAddressNoticeView.setSiteInfoListener(this::showBrowserSiteInfo);
        browserAddressNoticeView.setActionListener((noticeId, actionId) -> {
            if (noticeId == null || !noticeId.equals(browserAddressNoticeId)) return;
            if ("retry".equals(actionId) && browserLoadFailed
                    && BrowserAddress.isAllowedWebUrl(lastBrowserAddress)) {
                resolveBrowserAddressNotice();
                navigateBrowserTo(lastBrowserAddress);
            }
        });
        top.addView(browserAddressNoticeView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
        browserAddressInput = new EditText(this);
        browserAddressInput.setSingleLine(true);
        browserAddressInput.setTextSize(14 * textScale);
        browserAddressInput.setHint("Search or enter a web address");
        browserAddressInput.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        browserAddressInput.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        browserAddressInput.setPadding(dp(12), 0, dp(8), 0);
        browserAddressInput.setTextColor(palette.text);
        browserAddressInput.setHintTextColor(palette.muted);
        browserAddressInput.setBackground(shape(palette.surfaceAlt, 20, palette.line));
        browserAddressInput.setContentDescription("Browser address and search field");
        top.addView(browserAddressInput, new LinearLayout.LayoutParams(0, dp(42), 1f));

        // Visible Go button: IME Enter navigates via the editor action listener above, but
        // keyboards that send no action/KeyEvent would otherwise have no visible trigger
        // (#221). Never reuse the composer's webGoButton field here — reassigning it
        // orphaned the composer's Go button reference (build order dependent).
        Button browserGoButton = primaryButton("Go");
        browserGoButton.setContentDescription("Open the entered web address or search");
        browserGoButton.setOnClickListener(v -> navigateFromBrowserInput());
        LinearLayout.LayoutParams goParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(42));
        goParams.leftMargin = dp(5);
        top.addView(browserGoButton, goParams);

        browserProviderPickerButton = compactButton(searchEngine.label + " ▾", false);
        browserProviderPickerButton.setContentDescription("Choose a web search engine or AI assistant");
        browserProviderPickerButton.setOnClickListener(view -> showSearchProviderPicker());
        // Owner request (2026-11-21): the engine switcher no longer occupies the top row.
        // It is placed into the compact bottom control row (buildBrowserScreen) so the area
        // above the reading viewport stays free for the opt-in search filters row. Its visual
        // metrics live with the rest of that row, so they cannot drift apart.
        bar.addView(top);

        // Keep the legacy spinner available for existing settings/state sync, but do not
        // consume a second row of the reading viewport.
        browserSearchEngineSpinner = new Spinner(this);
        String[] labels = new String[BrowserAddress.SearchEngine.values().length];
        for (int i = 0; i < labels.length; i++) labels[i] = BrowserAddress.SearchEngine.values()[i].label;
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this,
                android.R.layout.simple_spinner_item, labels);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        browserSearchEngineSpinner.setAdapter(adapter);
        int selected = java.util.Arrays.asList(labels).indexOf(searchEngine.label);
        browserSearchEngineSpinner.setSelection(Math.max(0, selected));
        browserSearchEngineSpinner.setContentDescription("Choose search engine");
        browserSearchEngineSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                if (position >= 0 && position < BrowserAddress.SearchEngine.values().length) {
                    selectSearchEngine(BrowserAddress.SearchEngine.values()[position]);
                }
            }
            @Override public void onNothingSelected(AdapterView<?> parent) { }
        });
        browserSearchEngineSpinner.setVisibility(View.GONE);

        browserAddressInput.setOnEditorActionListener((view, actionId, event) -> {
            boolean enter = event != null
                    && event.getKeyCode() == KeyEvent.KEYCODE_ENTER
                    && event.getAction() == KeyEvent.ACTION_DOWN;
            if (actionId == EditorInfo.IME_ACTION_GO
                    || actionId == EditorInfo.IME_ACTION_SEARCH
                    || actionId == EditorInfo.IME_ACTION_DONE || enter) {
                navigateFromBrowserInput();
                return true;
            }
            return false;
        });
        return bar;
    }

    private void navigateFromBrowserInput() {
        if (browserAddressInput == null) return;
        String value = browserAddressInput.getText() == null ? "" : browserAddressInput.getText().toString();
        if (value.trim().isEmpty()) {
            // The button used to swallow the tap silently, so it read as a broken control.
            showBrowserStatus("Type a web address or a search first.");
            haptic(browserAddressInput, HapticFeedbackConstants.REJECT);
            return;
        }
        try {
            String address = BrowserAddress.resolveInput(value, searchEngine);
            browserAddressInput.setError(null);
            browserLastSearchQuery = BrowserAddress.isLikelyWebAddress(value) ? "" : value.trim();
            if (browserWebView != null) browserTabQueries.put(browserWebView, browserLastSearchQuery);
            activeSearchVertical = null;
            navigateBrowserTo(address);
        } catch (IllegalArgumentException exception) {
            browserAddressInput.setError(exception.getMessage());
        }
    }

    private void showBrowserSiteInfo() {
        if (isFinishing() || isDestroyed()) return;
        String origin = BrowserAddress.isAllowedWebUrl(lastBrowserAddress)
                ? BrowserLogPolicy.redactedOrigin(lastBrowserAddress) : "No web page is open.";
        String details = origin + "\n\nDaymark opens HTTP and HTTPS pages. Certificate errors are "
                + "cancelled and never bypassed. HTTPS protects the connection in transit but does "
                + "not guarantee that a website itself is trustworthy or safe.";
        new AlertDialog.Builder(this)
                .setTitle("Site information")
                .setMessage(details)
                .setPositiveButton("OK", null)
                .show();
    }

    private String nextBrowserNoticeId(String prefix) {
        return prefix + "-" + (++browserAddressNoticeSequence);
    }

    private void showBrowserNotice(String id, String title, String message,
            BrowserAddressNotice.Severity severity, boolean dismissible,
            List<BrowserAddressNotice.Action> actions) {
        if (browserAddressNoticeView == null || isFinishing() || isDestroyed()) return;
        BrowserAddressNotice.Notice notice = new BrowserAddressNotice.Notice(
                id, title, message, severity, dismissible, actions);
        if (browserAddressNoticeView.showNotice(notice)) browserAddressNoticeId = id;
    }

    private void resolveBrowserAddressNotice() {
        if (browserAddressNoticeView != null && browserAddressNoticeId != null) {
            browserAddressNoticeView.resolveNotice(browserAddressNoticeId);
        }
        browserAddressNoticeId = null;
    }

    private void showBrowserRetryNotice(String prefix, String title, String message) {
        showBrowserNotice(nextBrowserNoticeId(prefix), title, message,
                BrowserAddressNotice.Severity.WARNING, true,
                Arrays.asList(new BrowserAddressNotice.Action("retry", "Retry page")));
    }

    private LinearLayout buildBrowserScreen() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        browserAddressBarView = buildBrowserAddressBar();
        panel.addView(browserAddressBarView, bottomMargin(dp(5)));

        // Opt-in search filters row: sits directly under the address bar so the chips the
        // user sees first are query filters (Images, Videos, News, Maps), like mainstream
        // browsers. Hidden until a search result view is active and the owner enables it.
        browserSearchFiltersRow = new LinearLayout(this);
        browserSearchFiltersRow.setOrientation(LinearLayout.HORIZONTAL);
        browserSearchFiltersScroll = new HorizontalScrollView(this);
        browserSearchFiltersScroll.setHorizontalScrollBarEnabled(false);
        browserSearchFiltersScroll.addView(browserSearchFiltersRow);
        browserSearchFiltersScroll.setVisibility(View.GONE);
        panel.addView(browserSearchFiltersScroll, bottomMargin(dp(2)));
        panel.setPadding(dp(8), dp(0), dp(8), dp(2));

        // Owner feedback (#222): the previous top row (Tasks | ‹ | › | ↻ | + | Site history |
        // Privacy | ⋮ | Tabs | Media | Expand) cluttered the reading viewport. Back/forward/
        // reload-stop/new-tab/tabs/more now live in ONE compact bottom control row; secondary
        // tools (Site history, Media, Browser settings, Privacy details) are in the ⋮ overflow.
        // The buttons below stay wired so their guarded behavior and descriptions are unchanged.
        HorizontalScrollView toolbarScroll = new HorizontalScrollView(this);
        toolbarScroll.setHorizontalScrollBarEnabled(false);
        browserToolbarScroll = toolbarScroll;
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        browserHomeButton = compactButton("+", false);
        browserHomeButton.setContentDescription("Open a new browser tab");
        browserHomeButton.setOnClickListener(view -> requestNewBrowserTab());
        browserHistoryButton = compactButton("Site history", false);
        browserHistoryButton.setContentDescription("View local site history, which lists validated web origins only, or clear site history and site data");
        browserHistoryButton.setOnClickListener(view -> showBrowserHistoryDialog());
        browserHistoryButton.setVisibility(View.GONE);
        browserSettingsButton = compactButton("Privacy", false);
        browserSettingsButton.setContentDescription("Open Browser Settings to change Safe Browsing protection");
        browserSettingsButton.setOnClickListener(view -> showBrowserSettingsDialog());
        browserSettingsButton.setVisibility(View.GONE);
        browserOverflowButton = compactButton("⋮", false);
        browserOverflowButton.setContentDescription("Open browser actions menu");
        browserOverflowButton.setOnClickListener(this::showBrowserOverflowMenu);
        browserTabButton = compactButton("Tabs (0)", false);
        browserTabButton.setContentDescription("Switch between open browser tabs or create a new tab");
        browserTabButton.setOnClickListener(view -> showBrowserTabsDialog());
        browserMediaButton = compactButton("Media ↓", false);
        setControlEnabled(browserMediaButton, false);
        browserMediaButton.setContentDescription("Find direct downloadable videos and audio on the current page");
        browserMediaButton.setOnClickListener(view -> findMediaOnPage());
        browserMediaButton.setVisibility(View.GONE);
        browserExpandButton = compactButton("Expand", false);
        browserExpandButton.setVisibility(View.GONE);
        browserExpandButton.setContentDescription("Open the current web page in a full-screen view");
        setControlEnabled(browserExpandButton, false);
        browserExpandButton.setOnClickListener(view -> openFullScreenWebView());
        for (Button button : Arrays.asList(browserHomeButton, browserTabButton, browserOverflowButton)) {
            button.setMinHeight(dp(38));
            button.setMinimumHeight(dp(38));
            button.setTextSize(12 * textScale);
            button.setPadding(dp(10), 0, dp(10), 0);
            button.setBackground(pressable(palette.surfaceAlt, 22, palette.line, palette.accent));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(38));
            params.setMargins(0, 0, dp(4), 0);
            toolbar.addView(button, params);
        }
        // Owner request (2026-11-21): the engine switcher moved from the top row to this
        // bottom control row, so it stays reachable while a results page is open. It shares the
        // row's chrome metrics — same radius, same text size, same height — so it reads as part
        // of the control strip instead of a differently-shaped chip sitting among them.
        if (browserProviderPickerButton != null) {
            browserProviderPickerButton.setMinHeight(dp(38));
            browserProviderPickerButton.setMinimumHeight(dp(38));
            browserProviderPickerButton.setTextSize(12 * textScale);
            browserProviderPickerButton.setPadding(dp(10), 0, dp(10), 0);
            browserProviderPickerButton.setBackground(pressable(palette.surfaceAlt, 22, palette.line, palette.accent));
            LinearLayout.LayoutParams pickerParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(38));
            pickerParams.setMargins(0, 0, dp(4), 0);
            toolbar.addView(browserProviderPickerButton, pickerParams);
        }
        toolbarScroll.addView(toolbar);

        String disclosureText =
                "Browsing is ready for explicit user-initiated navigation; no page opens until you tap Go or a site. "
                + "The selected destination receives your query or URL and normal connection data such as your IP address "
                + "and browser identification, and may log it; pages may contact and be logged by third-party endpoints. Android System WebView Safe Browsing is separate and platform-managed; it may contact Google/Play Services for version/device-dependent threat-list updates or URL-hash checks. The Safe Browsing provider itself is not selectable in Daymark, and Browser Settings can disable the protection feature only after a warning. WebView M126 and later may send a partial URL hash through a proxy for real-time checks; earlier versions use a local partial-hash database and may query a server on prefix match. This does not mean every full URL is sent; the method depends on the WebView version and the device settings. HTTP and HTTPS pages both open; HTTP pages are labelled \"Not encrypted\". Site history keeps only validated HTTP/HTTPS origins (scheme, host, and non-default port). Paths, queries, fragments, URL credentials, and page titles are not saved; older entries are reduced to origins when Daymark opens. Selecting a saved site opens its origin, not its last route. Site history is local but not encrypted; use Site history to clear it and Daymark's cookies/cache/storage.";
        browserPrivacyButton = text("ⓘ", 18, palette.muted, Typeface.NORMAL);
        browserPrivacyButton.setGravity(Gravity.CENTER);
        browserPrivacyButton.setPadding(dp(4), 0, dp(4), 0);
        browserPrivacyButton.setBackground(shape(palette.surface, 18, palette.line));
        // The icon carries a short label for screen readers; the full disclosure is the
        // dialog it opens. The previous code set a short label and then overwrote it with
        // a 700-character paragraph, so TalkBack read an essay for one tap target.
        browserPrivacyButton.setContentDescription("Open privacy and connection details");
        browserPrivacyButton.setOnClickListener(view -> showInfo("Privacy & connection details", disclosureText));
        browserPrivacyDisclosure = disclosureText;
        LinearLayout privacyRow = new LinearLayout(this);
        privacyRow.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        privacyRow.addView(browserPrivacyButton, new LinearLayout.LayoutParams(dp(48), dp(48)));
        panel.addView(privacyRow, bottomMargin(dp(2)));

        HorizontalScrollView sitesScroll = new HorizontalScrollView(this);
        sitesScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout sites = new LinearLayout(this);
        sites.setOrientation(LinearLayout.HORIZONTAL);
        // Compact cross-provider strip: common web search engines first, followed by
        // the AI sites. These are HTTPS website shortcuts, not native/API integrations.
        for (BrowserAddress.SearchEngine engine : BrowserAddress.SearchEngine.values()) {
            if (isBottomShortcutProvider(engine)) sites.addView(browserSearchShortcutButton(engine));
        }
        for (AiSiteCatalog.Entry entry : AiSiteCatalog.entries()) {
            sites.addView(browserSiteButton(entry));
        }
        Button addProvider = compactButton("+ Add", false);
        addProvider.setContentDescription("Add or choose another search engine or AI assistant shortcut");
        addProvider.setOnClickListener(view -> showSearchProviderPicker());
        // Match the engine/site chips in this same strip: they are 34dp tall, so a 48dp
        // "+ Add" stood taller than every neighbour and read as a different control.
        LinearLayout.LayoutParams addProviderParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(34));
        addProviderParams.setMargins(0, 0, dp(5), 0);
        sites.addView(addProvider, addProviderParams);
        sitesScroll.addView(sites);
        browserProviderRow = sitesScroll;
        // The provider shortcuts are placed after the weighted WebView below so they
        // remain a compact bottom strip while browsing.
        browserStatus = text("", 11, palette.muted, Typeface.NORMAL);
        browserStatus.setVisibility(View.GONE);
        browserStatus.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        // The status line used to be a tap target that did nothing unless the page had failed
        // to load, and screen readers announced it as an unlabelled button. The visible Retry
        // button is the one way to retry, so the status line is plain text again.
        panel.addView(browserStatus, bottomMargin(dp(2)));
        browserSecurityMarker = text("Not encrypted", 11, palette.muted, Typeface.BOLD);
        browserSecurityMarker.setVisibility(View.GONE);
        browserSecurityMarker.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        panel.addView(browserSecurityMarker, bottomMargin(dp(2)));
        browserRetryButton = compactButton("Retry", true);
        browserRetryButton.setContentDescription("Retry loading the current page");
        browserRetryButton.setVisibility(View.GONE);
        browserRetryButton.setOnClickListener(view -> {
            if (!webMode || !browserLoadFailed || !BrowserAddress.isAllowedWebUrl(lastBrowserAddress)) return;
            Log.i(BROWSER_LOG_TAG, "retry requested: "
                    + BrowserLogPolicy.redactedOrigin(lastBrowserAddress));
            navigateBrowserTo(lastBrowserAddress);
        });
        panel.addView(browserRetryButton, bottomMargin(dp(4)));

        // Reader mode remains available from the browser overflow menu; never reserve a banner row.
        browserReaderActionRow = new LinearLayout(this);
        browserReaderButton = compactButton("Reader mode", true);
        browserReaderButton.setContentDescription("Extract readable article text into a local text-only view");
        setControlEnabled(browserReaderButton, false);
        browserReaderButton.setOnClickListener(view -> openReaderMode());
        browserReaderActionRow.setVisibility(View.GONE);

        browserViewport = new FrameLayout(this);
        browserViewport.setBackgroundColor(palette.background);
        browserHomeView = buildBrowserHomeView();
        browserViewport.addView(browserHomeView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        // Live load feedback: a thin accent strip pinned to the viewport top. Before this, a
        // page load showed one status line and then silence until the watchdog hint, which
        // read as a frozen browser on slow networks. The strip mirrors WebView.getProgress().
        browserLoadProgressBar = new View(this);
        browserLoadProgressBar.setBackgroundColor(palette.accent);
        browserLoadProgressBar.setVisibility(View.GONE);
        browserViewport.addView(browserLoadProgressBar, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP));
        panel.addView(browserViewport, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        panel.addView(browserToolbarScroll, bottomMargin(dp(2)));
        panel.addView(browserProviderRow, bottomMargin(dp(3)));
        return panel;
    }

    /** Rebuilds the opt-in search-filter chips for the current engine and search query. */
    private void updateSearchFiltersRow() {
        if (browserSearchFiltersRow == null || browserSearchFiltersScroll == null) return;
        String query = browserLastSearchQuery == null ? "" : browserLastSearchQuery.trim();
        if (!webMode || !searchFiltersEnabled || query.isEmpty()
                || BrowserAddress.supportedVerticals(searchEngine).length == 0) {
            if (browserSearchFiltersScroll.getVisibility() != View.GONE) {
                browserSearchFiltersScroll.setVisibility(View.GONE);
            }
            return;
        }
        String signature = searchEngine.name() + "|" + query + "|" + activeSearchVertical;
        if (signature.equals(renderedSearchFilterSignature)) return;
        renderedSearchFilterSignature = signature;
        browserSearchFiltersRow.removeAllViews();
        Button allChip = compactButton("All", false);
        allChip.setTextSize(11 * textScale);
        allChip.setMinHeight(dp(34));
        allChip.setMinimumHeight(dp(34));
        allChip.setPadding(dp(10), 0, dp(10), 0);
        allChip.setContentDescription("Show all web results for the current search in " + searchEngine.label);
        if (activeSearchVertical == null) {
            allChip.setBackground(pressable(palette.accentSoft, 16, palette.accent, palette.text));
        }
        allChip.setOnClickListener(view -> reopenPlainSearch());
        browserSearchFiltersRow.addView(allChip, chipMargin());
        for (BrowserAddress.SearchVertical vertical : BrowserAddress.supportedVerticals(searchEngine)) {
            Button chip = compactButton(vertical.label, false);
            chip.setTextSize(11 * textScale);
            chip.setMinHeight(dp(34));
            chip.setMinimumHeight(dp(34));
            chip.setPadding(dp(10), 0, dp(10), 0);
            chip.setContentDescription("Show " + vertical.label.toLowerCase(Locale.ROOT)
                    + " results for the current search in " + searchEngine.label);
            if (activeSearchVertical == vertical) {
                chip.setBackground(pressable(palette.accentSoft, 16, palette.accent, palette.text));
            }
            final BrowserAddress.SearchVertical selected = vertical;
            chip.setOnClickListener(view -> openSearchVertical(selected));
            browserSearchFiltersRow.addView(chip, chipMargin());
        }
        if (browserSearchFiltersScroll.getVisibility() != View.VISIBLE) {
            browserSearchFiltersScroll.setVisibility(View.VISIBLE);
            // Soft slide-down reveal from under the address bar; MOTION_ENTER and the shared
            // chrome duration keep the pane consistent with the rest of the browser chrome.
            browserSearchFiltersScroll.animate().cancel();
            if (WorkspaceMotion.isReducedMotionPublic(browserSearchFiltersScroll)) {
                browserSearchFiltersScroll.setAlpha(1f);
                browserSearchFiltersScroll.setTranslationY(0f);
            } else {
                browserSearchFiltersScroll.setAlpha(0f);
                browserSearchFiltersScroll.setTranslationY(-dp(10));
                browserSearchFiltersScroll.animate()
                        .alpha(1f)
                        .translationY(0f)
                        .setDuration(UiMotionPolicy.CHROME_SHOW_MS)
                        .setInterpolator(MOTION_ENTER)
                        .start();
            }
        }
    }

    /** Returns to the plain web search for the retained query (the row's "All" chip). */
    private void reopenPlainSearch() {
        String query = browserLastSearchQuery == null ? "" : browserLastSearchQuery.trim();
        if (query.isEmpty()) return;
        try {
            activeSearchVertical = null;
            navigateBrowserTo(BrowserAddress.resolveInput(query, searchEngine));
        } catch (IllegalArgumentException exception) {
            showBrowserStatus(exception.getMessage());
        }
    }

    /** Loads the engine's chosen vertical URL for the retained query; fail-closed on refusal. */
    private void openSearchVertical(BrowserAddress.SearchVertical vertical) {
        String query = browserLastSearchQuery == null ? "" : browserLastSearchQuery.trim();
        if (query.isEmpty()) return;
        try {
            String address = BrowserAddress.verticalSearchUrl(searchEngine, vertical, query);
            activeSearchVertical = vertical;
            navigateBrowserTo(address);
        } catch (IllegalArgumentException exception) {
            showBrowserStatus(exception.getMessage());
        }
    }

    /** Shows browser feedback only when needed; successful/info messages fade away. */
    private void showBrowserStatus(String message) {
        if (browserStatus == null) return;
        if (browserStatusHideRunnable != null) mainHandler.removeCallbacks(browserStatusHideRunnable);
        browserStatus.animate().cancel();
        browserStatus.setText(message == null ? "" : message);
        // Expose the status text to accessibility services so TalkBack announces
        // intent refusals, security labels, and other transient browser messages.
        browserStatus.setContentDescription(message == null ? "" : message);
        browserStatus.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        browserStatus.setVisibility(View.VISIBLE);
        boolean reducedMotion = WorkspaceMotion.isReducedMotionPublic(browserStatus);
        browserStatus.setAlpha(reducedMotion ? 1f : 0f);
        if (!reducedMotion) browserStatus.animate().alpha(1f).setDuration(150L).start();

        // Keep actionable terminal failures visible so the user can tap to retry.
        boolean needsManualRetry = browserLoadFailed && message != null
                && (message.contains("retry") || message.contains("Retry")
                || message.contains("try again") || message.contains("Timeout"));
        if (browserRetryButton != null) browserRetryButton.setVisibility(
                needsManualRetry ? View.VISIBLE : View.GONE);
        if (needsManualRetry) return;

        browserStatusHideRunnable = () -> {
            if (browserStatus == null || browserStatus.getVisibility() != View.VISIBLE) return;
            browserStatus.animate().cancel();
            if (WorkspaceMotion.isReducedMotionPublic(browserStatus)) {
                browserStatus.setAlpha(1f);
                browserStatus.setVisibility(View.GONE);
                return;
            }
            browserStatus.animate().alpha(0f).setDuration(180L).withEndAction(() -> {
                if (browserStatus != null && browserStatus.getAlpha() <= 0.01f) {
                    browserStatus.setVisibility(View.GONE);
                }
            }).start();
        };
        mainHandler.postDelayed(browserStatusHideRunnable, 3500L);
    }

    private void updateBrowserSecurityMarker(String url) {
        if (browserSecurityMarker == null) return;
        boolean pageNotEncrypted = BrowserHttpPolicy.isHttp(url);
        browserSecurityMarker.setText(BrowserHttpPolicy.securityLabel(url));
        browserSecurityMarker.setVisibility(pageNotEncrypted ? View.VISIBLE : View.GONE);
    }

    private void selectSearchEngine(BrowserAddress.SearchEngine engine) {
        if (engine == null) return;
        searchEngine = engine;
        browserPreferences.edit().putString(SEARCH_ENGINE_KEY, searchEngine.name()).apply();
        int position = java.util.Arrays.asList(BrowserAddress.SearchEngine.values()).indexOf(engine);
        if (position >= 0) {
            if (searchEngineSpinner != null && searchEngineSpinner.getSelectedItemPosition() != position) {
                searchEngineSpinner.setSelection(position);
            }
            if (browserSearchEngineSpinner != null && browserSearchEngineSpinner.getSelectedItemPosition() != position) {
                browserSearchEngineSpinner.setSelection(position);
            }
        }
        if (browserProviderPickerButton != null) {
            browserProviderPickerButton.setText(engine.label + " ▾");
            browserProviderPickerButton.setContentDescription("Search provider: " + engine.label + ". Tap to change provider.");
        }
        // A provider switch re-runs the plain web search, so any active vertical resets.
        activeSearchVertical = null;
        updateSearchFiltersRow();
    }

    private boolean isAiProvider(BrowserAddress.SearchEngine engine) {
        switch (engine) {
            case CHATGPT: case PERPLEXITY: case GEMINI: case CLAUDE: case COPILOT:
            case GROK: case DEEPSEEK: case PHIND: case KIMI: case YOU_COM_AI:
            case META_AI: case MISTRAL: case POE: case HUGGINGCHAT: case DUCK_AI:
            case QWEN_CHAT: case CHARACTER_AI:
                return true;
            default:
                return false;
        }
    }

    private void showSearchProviderPicker() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16), dp(8), dp(16), dp(8));

        EditText filter = new EditText(this);
        filter.setSingleLine(true);
        filter.setTextSize(14 * textScale);
        filter.setHint("Search engines and AI assistants");
        filter.setPadding(dp(12), 0, dp(12), 0);
        filter.setTextColor(palette.text);
        filter.setHintTextColor(palette.muted);
        filter.setBackground(shape(palette.surfaceAlt, 18, palette.line));
        root.addView(filter, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(44)));

        LinearLayout tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setGravity(Gravity.CENTER_VERTICAL);
        String[] categories = {"All", "Web search", "AI assistants"};
        final String[] selectedCategory = {"All"};
        final LinearLayout[] rowsHost = {null};
        final AlertDialog[] dialogRef = {null};
        for (String category : categories) {
            Button tab = compactButton(category, false);
            tab.setTextSize(11 * textScale);
            tab.setMinHeight(dp(36));
            tab.setMinimumHeight(dp(36));
            tab.setPadding(dp(8), 0, dp(8), 0);
            tab.setBackground(shape(palette.surfaceAlt, 20, palette.line));
            tab.setOnClickListener(view -> {
                selectedCategory[0] = category;
                renderSearchProviderRows(rowsHost[0], filter.getText().toString(), selectedCategory[0], dialogRef[0]);
                for (int i = 0; i < tabs.getChildCount(); i++) {
                    View child = tabs.getChildAt(i);
                    if (child instanceof Button) {
                        String name = ((Button) child).getText().toString();
                        child.setBackground(shape(name.equals(category) ? palette.accentSoft : palette.surfaceAlt,
                                16, name.equals(category) ? palette.accentSoft : palette.surfaceAlt));
                    }
                }
            });
            LinearLayout.LayoutParams tabParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(36));
            tabParams.setMargins(0, dp(8), dp(6), dp(8));
            tabs.addView(tab, tabParams);
        }
        root.addView(tabs);

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        rowsHost[0] = new LinearLayout(this);
        rowsHost[0].setOrientation(LinearLayout.VERTICAL);
        scroll.addView(rowsHost[0]);
        root.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(390)));

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Choose search provider")
                .setView(root)
                .setNegativeButton("Close", null)
                .create();
        dialogRef[0] = dialog;
        renderSearchProviderRows(rowsHost[0], "", selectedCategory[0], dialog);
        filter.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                renderSearchProviderRows(rowsHost[0], s.toString(), selectedCategory[0], dialog);
            }
            @Override public void afterTextChanged(Editable s) { }
        });
        dialog.show();
    }

    private void renderSearchProviderRows(LinearLayout host, String query, String category, AlertDialog dialog) {
        if (host == null) return;
        host.removeAllViews();
        String normalized = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        for (BrowserAddress.SearchEngine engine : BrowserAddress.SearchEngine.values()) {
            boolean ai = isAiProvider(engine);
            if ("Web search".equals(category) && ai) continue;
            if ("AI assistants".equals(category) && !ai) continue;
            if (!engine.label.toLowerCase(Locale.ROOT).contains(normalized)) continue;
            TextView row = text((engine == searchEngine ? "●  " : "○  ") + engine.label,
                    14, engine == searchEngine ? palette.accent : palette.text, Typeface.NORMAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(12), 0, dp(12), 0);
            row.setMinHeight(dp(44));
            row.setBackground(shape(palette.surface, 14, palette.line));
            row.setContentDescription("Select " + engine.label + (engine == searchEngine ? ", currently selected" : ""));
            row.setOnClickListener(view -> {
                selectSearchEngine(engine);
                dialog.dismiss();
            });
            host.addView(row, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(44)));
        }
        if (host.getChildCount() == 0) {
            TextView empty = text("No matching providers", 13, palette.muted, Typeface.NORMAL);
            empty.setPadding(dp(12), dp(14), dp(12), dp(14));
            host.addView(empty);
        }
    }

    private boolean isBottomShortcutProvider(BrowserAddress.SearchEngine engine) {
        switch (engine) {
            case GOOGLE: case YANDEX: case BING: case DUCKDUCKGO:
            case BRAVE: case STARTPAGE: case YAHOO:
                return true;
            default:
                return false;
        }
    }

    private Button browserSearchShortcutButton(BrowserAddress.SearchEngine engine) {
        Button button = compactButton(engine.label, false);
        button.setMinHeight(dp(34));
        button.setMinimumHeight(dp(34));
        button.setTextSize(11 * textScale);
        button.setPadding(dp(9), 0, dp(9), 0);
        button.setBackground(pressable(palette.surfaceAlt, 22, palette.line, palette.accent));
        button.setContentDescription("Search the current query with " + engine.label);
        button.setOnClickListener(view -> handleBrowserEngineShortcutTap(engine));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(34));
        params.setMargins(0, 0, dp(5), 0);
        button.setLayoutParams(params);
        return button;
    }

    /**
     * Shared tap behavior for the bottom engine chips and the home grid engine tiles, so the
     * two surfaces can never drift apart. An empty query selects the engine and focuses the
     * address bar; a typed query runs immediately with the chosen engine.
     */
    private void handleBrowserEngineShortcutTap(BrowserAddress.SearchEngine engine) {
        if (!webMode) return;
        String query = "";
        if (browserAddressInput != null && browserAddressInput.getText() != null) {
            String entered = browserAddressInput.getText().toString().trim();
            if (!entered.isEmpty() && !BrowserAddress.isLikelyWebAddress(entered)) query = entered;
        }
        if (query.isEmpty()) {
            query = browserLastSearchQuery == null ? "" : browserLastSearchQuery.trim();
        }
        selectSearchEngine(engine);
        if (query.isEmpty()) {
            if (browserAddressInput != null) {
                browserAddressInput.requestFocus();
                showToast("Enter a search first, then choose " + engine.label + ".");
            }
            return;
        }
        browserLastSearchQuery = query;
        String address;
        try {
            address = BrowserAddress.requireAllowedWebUrl(engine.searchUrl(query));
        } catch (IllegalArgumentException invalidQuery) {
            showToast("This query could not be sent to " + engine.label + ".");
            return;
        }
        if (browserAddressInput != null) browserAddressInput.setText(query);
        navigateBrowserTo(address);
    }

    /**
     * Shared tap behavior for the bottom AI site chips and the home grid site tiles. With a
     * typed question it asks that site; with nothing typed it opens the site's HTTPS home.
     */
    private void handleBrowserSiteShortcutTap(AiSiteCatalog.Entry entry) {
        if (!webMode) return;
        String value = browserLastSearchQuery == null ? "" : browserLastSearchQuery.trim();
        if (value.isEmpty() && browserAddressInput != null && browserAddressInput.getText() != null) {
            String addressText = browserAddressInput.getText().toString().trim();
            if (!BrowserAddress.isLikelyWebAddress(addressText)) value = addressText;
        }
        selectSearchEngine(entry.searchEngine);
        String address = entry.httpsUrl;
        if (!value.isEmpty() && !BrowserAddress.isLikelyWebAddress(value)) {
            try {
                address = BrowserAddress.requireAllowedWebUrl(entry.searchEngine.searchUrl(value));
            } catch (IllegalArgumentException exception) {
                if (browserAddressInput != null) browserAddressInput.setError(exception.getMessage());
                showBrowserStatus("Nothing was opened. Check the question or provider address.");
                return;
            }
        }
        if (browserAddressInput != null) browserAddressInput.setError(null);
        navigateBrowserTo(address);
    }

    private Button browserSiteButton(AiSiteCatalog.Entry entry) {
        Button button = compactButton(entry.label, false);
        button.setMinHeight(dp(34));
        button.setMinimumHeight(dp(34));
        button.setTextSize(11 * textScale);
        button.setPadding(dp(9), 0, dp(9), 0);
        button.setBackground(pressable(palette.surfaceAlt, 22, palette.line, palette.accent));
        button.setContentDescription("Ask " + entry.label + " with the current search, or open its website if no question is entered");
        button.setOnClickListener(view -> handleBrowserSiteShortcutTap(entry));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(34));
        params.setMargins(0, 0, dp(5), 0);
        button.setLayoutParams(params);
        return button;
    }

    /**
     * Scenic backdrop for the browser home: a quiet palette-aware vertical tint, like the
     * gradient wash behind UC Browser's home grid. Only palette colors are used, so every
     * theme and high-contrast mode keeps its contrast guarantees.
     */
    private GradientDrawable browserHomeScenicBackdrop() {
        return new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] { palette.background, palette.accentSoft, palette.background });
    }

    /**
     * The UC-style search pill. One tap focuses the real address bar (not a fake input) and
     * opens the keyboard, so the pill and the toolbar can never hold different text.
     */
    private LinearLayout browserHomeSearchPill() {
        LinearLayout pill = new LinearLayout(this);
        pill.setOrientation(LinearLayout.HORIZONTAL);
        pill.setGravity(Gravity.CENTER_VERTICAL);
        pill.setMinimumHeight(dp(52));
        pill.setPadding(dp(14), dp(10), dp(14), dp(10));
        pill.setBackground(pressable(palette.surface, 26, palette.line, palette.text, palette.muted));
        pill.setContentDescription("Search the web or ask an AI. Tap to type.");
        TextView glyph = text("🔍", 15, palette.muted, Typeface.NORMAL);
        pill.addView(glyph);
        pill.addView(text(" Search the web or ask an AI", 15, palette.muted, Typeface.NORMAL));
        pill.setOnClickListener(view -> {
            haptic(view, HapticFeedbackConstants.CONFIRM);
            if (browserAddressInput != null) {
                browserAddressInput.requestFocus();
                InputMethodManager inputManager =
                        (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (inputManager != null) {
                    inputManager.showSoftInput(browserAddressInput, InputMethodManager.SHOW_IMPLICIT);
                }
            }
            showBrowserStatus("Type your search or address, then tap Go.");
        });
        return pill;
    }

    private LinearLayout.LayoutParams tileParams() {
        return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    }

    /**
     * One compact UC-style home tile: monogram badge, single-line label, one shared tap. The tap is the
     * exact handler the bottom chips use, so a tile and its chip always do the same thing.
     */
    private LinearLayout browserHomeTile(String glyph, String label, String description, Runnable tap) {
        LinearLayout tile = new LinearLayout(this);
        tile.setOrientation(LinearLayout.VERTICAL);
        tile.setGravity(Gravity.CENTER_HORIZONTAL);
        tile.setPadding(dp(2), dp(5), dp(2), dp(5));
        tile.setFocusable(true);
        tile.setClickable(true);
        tile.setContentDescription(description);
        TextView monogram = text(glyph, 16, palette.accent, Typeface.BOLD);
        monogram.setGravity(Gravity.CENTER);
        monogram.setBackground(pressable(palette.suggestionSurface, 16, palette.line, palette.accent));
        LinearLayout.LayoutParams monogramParams = new LinearLayout.LayoutParams(dp(40), dp(40));
        tile.addView(monogram, monogramParams);
        TextView caption = text(label, 10, palette.muted, Typeface.NORMAL);
        caption.setMaxLines(1);
        caption.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams captionParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        captionParams.topMargin = dp(4);
        tile.addView(caption, captionParams);
        tile.setOnClickListener(view -> {
            haptic(view, HapticFeedbackConstants.CONFIRM);
            tap.run();
        });
        return tile;
    }

    /**
     * Browser start page, deliberately quiet: a wordmark, one search pill, one compact
     * quick-access row and a single horizontally scrolling provider rail.
     *
     * <p>Owner feedback 2026-11-10: the previous start page stacked three captioned sections
     * ("QUICK ACCESS", "SEARCH", "AI") over two tile grids, so the middle of a blank tab was a
     * wall of labels. A browser start page should look like a browser: the capability belongs in
     * the engine, not in the caption. Nothing here is a fake control — the pill focuses the real
     * address bar and every tile or chip runs the same handler as its bottom-bar counterpart.</p>
     */

    private void refreshSavedSitesRail() {
        if (browserSavedSitesContainer == null) return;
        browserSavedSitesContainer.removeAllViews();
        String serialized = browserPreferences.getString(BROWSER_BOOKMARKS_KEY, "");
        List<String> origins = BrowserBookmarkShortcuts.visibleOrigins(serialized);
        if (origins.isEmpty()) {
            browserSavedSitesContainer.setVisibility(View.GONE);
            return;
        }
        browserSavedSitesContainer.setVisibility(View.VISIBLE);
        TextView label = text("Saved sites", 11, palette.muted, Typeface.BOLD);
        label.setPadding(0, 0, 0, dp(4));
        label.setContentDescription("Saved sites, " + origins.size() + " shortcuts shown");
        browserSavedSitesContainer.addView(label);
        HorizontalScrollView scroller = new HorizontalScrollView(this);
        scroller.setHorizontalScrollBarEnabled(false);
        scroller.setContentDescription("Horizontal list of saved site shortcuts");
        LinearLayout rail = new LinearLayout(this);
        rail.setOrientation(LinearLayout.HORIZONTAL);
        for (String origin : origins) {
            String labelText = origin;
            if (BrowserHttpPolicy.isHttp(origin)) {
                labelText = origin + " · Not encrypted";
            }
            String desc = "Open saved site " + origin + ". Long-press for options";
            if (BrowserHttpPolicy.isHttp(origin)) {
                desc += ". Not encrypted";
            }
            LinearLayout chip = browserHomeChip(labelText, desc, () -> {
                showBrowserStatus("Opening saved site…");
                navigateBrowserTo(origin);
            });
            // Glass accent polish for Saved sites chips (accent #16705f)
            chip.setBackground(pressable(palette.accentSoft, 20, palette.accent, palette.text, palette.muted));
            // Long-press offers Copy or Remove for the individual origin.
            chip.setOnLongClickListener(view -> {
                haptic(view, HapticFeedbackConstants.LONG_PRESS);
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle(origin)
                        .setItems(new CharSequence[]{"Copy origin", "Remove from bookmarks"}, (dialog, which) -> {
                            if (which == 0) {
                                ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                                if (clipboard != null) {
                                    clipboard.setPrimaryClip(ClipData.newPlainText("Daymark saved site", origin));
                                    showBrowserStatus("Copied " + origin);
                                }
                            } else {
                                new AlertDialog.Builder(MainActivity.this)
                                        .setTitle("Remove bookmark?")
                                        .setMessage("Remove " + origin + " from saved sites? This only removes the shortcut; site history is untouched.")
                                        .setNegativeButton("Cancel", null)
                                        .setPositiveButton("Remove", (confirmDialog, confirmWhich) -> {
                                            String current = browserPreferences.getString(BROWSER_BOOKMARKS_KEY, "");
                                            String updated = BrowserHistory.remove(current, origin);
                                            browserPreferences.edit().putString(BROWSER_BOOKMARKS_KEY, updated).apply();
                                            showBrowserStatus("Removed " + origin + " from bookmarks");
                                            refreshSavedSitesRail();
                                            haptic(view, HapticFeedbackConstants.CONFIRM);
                                        })
                                        .show();
                            }
                            if (!WorkspaceMotion.isReducedMotionPublic(view)) {
                                view.setAlpha(0.7f);
                                view.animate().alpha(1f).setDuration(180).start();
                            }
                        })
                        .setNegativeButton("Cancel", null)
                        .show();
                return true;
            });
            rail.addView(chip);
        }
        // More… chip when the full bookmark list exceeds the visible rail limit.
        // Use the policy methods so the view never decodes bookmark storage directly.
        if (BrowserBookmarkShortcuts.hasAdditionalOrigins(serialized)) {
            int total = BrowserBookmarkShortcuts.totalOrigins(serialized);
            LinearLayout moreChip = browserHomeChip(
                    "More…",
                    "Open the full bookmarks list (" + total + " saved sites)",
                    this::showBrowserBookmarksDialog);
            moreChip.setBackground(pressable(palette.accentSoft, 20, palette.accent, palette.text, palette.muted));
            moreChip.setContentDescription("More saved sites, " + total + " total");
            rail.addView(moreChip);
        }
        scroller.addView(rail);
        browserSavedSitesContainer.addView(scroller);
        browserSavedSitesContainer.setContentDescription(origins.size() + " saved site shortcuts available");
    }

    private View buildBrowserHomeView() {
        LinearLayout home = new LinearLayout(this);
        home.setOrientation(LinearLayout.VERTICAL);
        home.setGravity(Gravity.CENTER_HORIZONTAL);
        home.setPadding(dp(16), dp(20), dp(16), dp(14));
        home.setBackground(browserHomeScenicBackdrop());

        TextView wordmark = text("daymark", 19, palette.text, Typeface.BOLD);
        wordmark.setLetterSpacing(0.01f);
        home.addView(wordmark, bottomMargin(dp(12)));

        home.addView(browserHomeSearchPill(), bottomMargin(dp(12)));

        LinearLayout quickRow = new LinearLayout(this);
        quickRow.setOrientation(LinearLayout.HORIZONTAL);
        quickRow.addView(browserHomeTile("H", "History", "Open saved site history",
                this::showBrowserHistoryDialog), tileParams());
        quickRow.addView(browserHomeTile("B", "Bookmarks", "Open saved bookmarks",
                this::showBrowserBookmarksDialog), tileParams());
        quickRow.addView(browserHomeTile("D", "Downloads", "Open the browser download list",
                this::showBrowserDownloadsDialog), tileParams());
        quickRow.addView(browserHomeTile("E", "Extensions", "Manage browser page scripts",
                this::showBrowserExtensionsManager), tileParams());
        home.addView(quickRow, bottomMargin(dp(8)));

        // Optional Saved sites rail: up to four newest bookmark origins
        LinearLayout savedRailContainer = new LinearLayout(this);
        savedRailContainer.setOrientation(LinearLayout.VERTICAL);
        savedRailContainer.setId(View.generateViewId());
        browserSavedSitesContainer = savedRailContainer;
        refreshSavedSitesRail();
        home.addView(savedRailContainer, bottomMargin(dp(8)));

        home.addView(browserHomeProviderRail(), bottomMargin(dp(2)));

        ScrollView homeScroll = new ScrollView(this);
        homeScroll.setFillViewport(true);
        homeScroll.addView(home, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return homeScroll;
    }

    /**
     * One scrollable rail of search engines followed by AI sites. It replaces the two captioned
     * four-column grids: same catalog, same tap handlers, one row instead of six.
     */
    private HorizontalScrollView browserHomeProviderRail() {
        HorizontalScrollView rail = new HorizontalScrollView(this);
        rail.setHorizontalScrollBarEnabled(false);
        rail.setClipToPadding(false);
        LinearLayout chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        for (BrowserAddress.SearchEngine engine : BrowserAddress.SearchEngine.values()) {
            if (!isBottomShortcutProvider(engine)) continue;
            chips.addView(browserHomeChip(engine.label, "Search the current query with " + engine.label,
                    () -> handleBrowserEngineShortcutTap(engine)));
        }
        for (AiSiteCatalog.Entry entry : AiSiteCatalog.entries()) {
            chips.addView(browserHomeChip(entry.label, "Ask " + entry.label + " with the current search",
                    () -> handleBrowserSiteShortcutTap(entry)));
        }
        rail.addView(chips, new HorizontalScrollView.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return rail;
    }

    /** A compact provider chip: label only, one shared tap handler per provider kind. */
    private LinearLayout browserHomeChip(String label, String description, Runnable tap) {
        LinearLayout chip = new LinearLayout(this);
        chip.setOrientation(LinearLayout.HORIZONTAL);
        chip.setGravity(Gravity.CENTER_VERTICAL);
        chip.setMinimumHeight(dp(40));
        chip.setPadding(dp(14), 0, dp(14), 0);
        chip.setFocusable(true);
        chip.setClickable(true);
        chip.setContentDescription(description);
        chip.setBackground(pressable(palette.surface, 20, palette.line, palette.text, palette.muted));
        chip.addView(text(label, 12, palette.text, Typeface.NORMAL));
        applyPressFeedback(chip);
        chip.setOnClickListener(view -> {
            haptic(view, HapticFeedbackConstants.CONFIRM);
            tap.run();
        });
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(40));
        params.rightMargin = dp(8);
        chip.setLayoutParams(params);
        return chip;
    }

    private void navigateFromInput() {
        if (!webMode) return;
        String input = quickCaptureInput.getText() == null ? "" : quickCaptureInput.getText().toString();
        try {
            String address = BrowserAddress.resolveInput(input, searchEngine);
            quickCaptureInput.setError(null);
            browserLastSearchQuery = BrowserAddress.isLikelyWebAddress(input) ? "" : input.trim();
            if (browserWebView != null) browserTabQueries.put(browserWebView, browserLastSearchQuery);
            navigateBrowserTo(address);
        } catch (IllegalArgumentException exception) {
            quickCaptureInput.setError(exception.getMessage());
            showBrowserStatus("Nothing was opened. Check the search or web address.");
        }
    }

    private void navigateBrowserTo(String address) {
        if (!webMode) return;
        Log.i(BROWSER_LOG_TAG, "navigate requested: " + BrowserLogPolicy.redactedOrigin(address));
        browserDiagnostics.record(System.currentTimeMillis(), "navigate requested", address, null);
        final String webAddress;
        try {
            webAddress = BrowserAddress.requireAllowedBrowserNavigation(address);
        } catch (IllegalArgumentException exception) {
            quickCaptureInput.setError(exception.getMessage());
            return;
        }
        browserSelfHealingPolicy.onUserNavigation(webAddress);
        String scheme = android.net.Uri.parse(webAddress).getScheme();
        String destinationScheme = scheme;
        BrowserUriRoutingPolicy.Route route = BrowserUriRoutingPolicy.routeForScheme(scheme);
        if (route == BrowserUriRoutingPolicy.Route.REJECTED) {
            showBrowserStatus(BrowserUriRoutingPolicy.REJECTED_SCHEME_NOTICE);
            return;
        }
        if (route == BrowserUriRoutingPolicy.Route.LOCAL_WEBVIEW) {
            showBrowserStatus(BrowserUriRoutingPolicy.LOCAL_RESOURCE_ATTEMPT_NOTICE);
        }
        if (route == BrowserUriRoutingPolicy.Route.INTENT_CONFIRMATION) {
            // Typed intent targets share the strict metadata parser used for in-page links.
            BrowserIntentLinkPolicy.Decision decision;
            try {
                decision = BrowserIntentLinkPolicy.parse(webAddress);
            } catch (BrowserIntentLinkPolicy.UnsupportedTargetException unsupported) {
                showBrowserStatus("This Android app link uses an unsupported target scheme. Nothing was opened.");
                return;
            } catch (IllegalArgumentException invalid) {
                showBrowserStatus("This Android app link was blocked because its Intent data is unsafe. Nothing was opened.");
                return;
            }
            Uri target = Uri.parse(decision.targetUri);
            if (!BrowserIntentLinkPolicy.isSupportedTargetScheme(target.getScheme())) {
                showBrowserStatus("This Android app link uses an unsupported target scheme. Nothing was opened.");
                return;
            }
            android.content.Intent external = BrowserUriHandoff.createBrowsableViewIntent(
                    target, decision.packageName);
            BrowserUriHandoff.confirmAndOpen(this, external, decision.targetUri, null);
            return;
        }
        if (route == BrowserUriRoutingPolicy.Route.EXTERNAL_CONFIRMATION) {
            android.content.Intent external = BrowserUriHandoff.createBrowsableViewIntent(
                    android.net.Uri.parse(webAddress), null);
            BrowserUriHandoff.confirmAndOpen(this, external, webAddress, null);
            return;
        }
        if (!BrowserUriRoutingPolicy.isWebScheme(destinationScheme)) {
            if (!browserNetworkPolicy.allowsRemoteLoads()) {
                if (BrowserUriRoutingPolicy.isOfflinePermittedWebViewScheme(destinationScheme)) {
                    loadBrowserAddress(webAddress);
                } else {
                    showBrowserStatus(BrowserUriRoutingPolicy.OFFLINE_NON_WEB_BLOCKED_NOTICE);
                }
                return;
            }
        }
        if (!browserNetworkPolicy.allowsRemoteLoads() && BrowserUriRoutingPolicy.isWebScheme(Uri.parse(webAddress).getScheme())) {
            confirmBrowserOnlineAccess(() -> loadBrowserAddress(webAddress));
            return;
        }
        loadBrowserAddress(webAddress);
    }

    private void loadBrowserAddress(String address) {
        if (!webMode) return;
        String scheme = android.net.Uri.parse(address).getScheme();
        if (!(BrowserUriRoutingPolicy.isOfflinePermittedWebViewScheme(scheme) || browserNetworkPolicy.allowsRemoteLoads())) {
            showBrowserOfflineStatus();
            return;
        }
        if (!ensureBrowserWebView(BrowserUriRoutingPolicy.isOfflinePermittedWebViewScheme(scheme))) {
            showBrowserOfflineStatus();
            return;
        }
        if (browserNetworkPolicy.allowsRemoteLoads()) {
            try {
                BrowserWorkspaceController.prepareForExplicitNavigation(browserNetworkPolicy, browserWebView);
                BrowserWorkspaceController.prepareTabsForExplicitNavigation(browserNetworkPolicy, browserTabs);
                browserWebView.onResume();
                browserWebView.resumeTimers();
            } catch (SecurityException denied) {
                setBrowserOnlineEnabled(false);
                if (browserOnlineToggle != null) browserOnlineToggle.setChecked(false);
                showBrowserStatus("Online access is unavailable. No page was opened; Daymark remains offline.");
                return;
            }
        }
        browserHomeView.setVisibility(View.GONE);
        if (browserProviderRow != null) browserProviderRow.setVisibility(View.VISIBLE);
        if (browserPrivacyButton != null) browserPrivacyButton.setVisibility(View.GONE);
        browserWebView.setVisibility(View.VISIBLE);
        if (!browserPreferences.getBoolean(BROWSER_DISCLOSURE_ACK_KEY, false)) {
            showBrowserStatus("Opening page. Its provider and page resources may receive requests.");
            browserPreferences.edit().putBoolean(BROWSER_DISCLOSURE_ACK_KEY, true).apply();
        } else {
            showBrowserStatus("Opening page…");
        }
        lastBrowserAddress = address;
        browserLoadFailed = false;
        browserPageLoading = true;
        browserNavigationGeneration++;
        Log.i(BROWSER_LOG_TAG, "load requested: " + BrowserLogPolicy.redactedOrigin(address));
        browserDiagnostics.record(System.currentTimeMillis(), "load requested", address, null);
        browserWebView.loadUrl(address);
        scheduleBrowserLoadWatchdog(address);
        syncBrowserButtons();
    }

    private String readPersistedBrowserAddress() {
        String saved = browserPreferences.getString(BROWSER_LAST_URL_KEY, null);
        if (BrowserAddress.isAllowedWebUrl(saved)) return saved;
        if (saved != null) browserPreferences.edit().remove(BROWSER_LAST_URL_KEY).apply();
        return null;
    }

    private void persistLastBrowserAddress() {
        if (browserPreferences == null) return;
        if (BrowserAddress.isAllowedWebUrl(lastBrowserAddress)) {
            browserPreferences.edit().putString(BROWSER_LAST_URL_KEY, lastBrowserAddress).apply();
        }
    }

    private void restoreBrowserSessionOrLastUrl() {
        if (pendingBrowserWebViewState == null && !BrowserAddress.isAllowedWebUrl(lastBrowserAddress)) return;
        if (!ensureBrowserWebView()) return;
        browserHomeView.setVisibility(View.GONE);
        if (browserProviderRow != null) browserProviderRow.setVisibility(View.VISIBLE);
        if (browserPrivacyButton != null) browserPrivacyButton.setVisibility(View.GONE);
        browserWebView.setVisibility(View.VISIBLE);
        boolean restored = false;
        if (pendingBrowserWebViewState != null) {
            try {
                restored = browserWebView.restoreState(pendingBrowserWebViewState) != null;
            } catch (RuntimeException restoreFailure) {
                Log.w(BROWSER_LOG_TAG, "WebView state restore failed; using URL fallback", restoreFailure);
            }
            pendingBrowserWebViewState = null;
        }
        if (restored && BrowserAddress.isAllowedWebUrl(browserWebView.getUrl())) {
            lastBrowserAddress = browserWebView.getUrl();
            browserPageLoading = true;
            browserLoadFailed = false;
            persistLastBrowserAddress();
            scheduleBrowserLoadWatchdog(lastBrowserAddress);
            showBrowserStatus("Restored previous page. Website content may contact its own or third-party endpoints.");
            return;
        }
        if (BrowserAddress.isAllowedWebUrl(lastBrowserAddress)) {
            final String restoreAddress = lastBrowserAddress;
            Log.i(BROWSER_LOG_TAG, "resumed; restoring last page: "
                    + BrowserLogPolicy.redactedOrigin(restoreAddress));
            navigateBrowserTo(restoreAddress);
        }
    }

    private void scheduleBrowserLoadWatchdog(String address) {
        cancelBrowserLoadWatchdog();
        if (stagedLoadWatchdog == null) {
            stagedLoadWatchdog = new BrowserLoadWatchdog();
            stagedLoadWatchdog.setHealingPolicy(browserSelfHealingPolicy);
            stagedLoadWatchdog.setListener(new BrowserLoadWatchdog.Listener() {
                @Override public void onStageHint(String stageAddress) {
                    if (!isActivityCallbackCurrent()) return;
                    showBrowserStatus("Still opening…");
                }
                @Override public void onStageRetry(String stageAddress) {
                    if (!isActivityCallbackCurrent()) return;
                    String address = BrowserAddress.isAllowedWebUrl(lastBrowserAddress)
                            ? lastBrowserAddress : stageAddress;
                    if (browserNetworkPolicy.allowsRemoteLoads() && browserWebView != null
                            && browserSelfHealingPolicy.shouldRecover(address)) {
                        Log.w(BROWSER_LOG_TAG, "attempting one automatic recovery for stalled page");
                        browserDiagnostics.record(System.currentTimeMillis(), "automatic recovery retry", address, null);
                        StartupDiagnostics.record(StartupDiagnostics.BROWSER_RECOVERY_ATTEMPTED, null);
                        showBrowserStatus("Page stalled. Daymark is retrying once...");
                        try {
                            browserWebView.stopLoading();
                            browserWebView.loadUrl(address);
                            // Re-arm without refreshing the recovery budget (bounded one retry).
                            stagedLoadWatchdog.onLoadRequested(address, false);
                            return;
                        } catch (RuntimeException failure) {
                            StartupDiagnostics.record(StartupDiagnostics.BROWSER_RECOVERY_RETRY_FAILED, failure);
                        }
                    }
                    StartupDiagnostics.record(StartupDiagnostics.BROWSER_RECOVERY_EXHAUSTED, null);
                    browserPageLoading = false;
                    browserLoadFailed = true;
                    showBrowserStatus("Page is taking too long. Tap Retry to try again.");
                }
                @Override public void onStageFail(String stageAddress) {
                    if (!isActivityCallbackCurrent()) return;
                    Log.e(BROWSER_LOG_TAG, "page did not finish within timeout: "
                            + BrowserLogPolicy.redactedOrigin(stageAddress));
                    browserDiagnostics.record(System.currentTimeMillis(), "watchdog timeout (no page callback)", stageAddress, null);
                    if (browserWebView != null) browserWebView.stopLoading();
                    browserPageLoading = false;
                    browserLoadFailed = true;
                    showBrowserRetryNotice("load-timeout", "Page load timed out",
                            "The page did not finish loading. You can retry the current address.");
                    showBrowserStatus("Load Timeout: Check WebView version or Retry");
                }
                @Override public void onLoadStarted(String stageAddress) { }
                @Override public void onLoadFinished(String stageAddress) { }
                @Override public void onLoadError(String stageAddress, int errorCode, String description) { }
            });
        }
        // Never reset the self-healing budget on (re-)arm: user navigations reset it in
        // navigateBrowserTo; page-start/resume/retry re-arms must not refresh it.
        stagedLoadWatchdog.onLoadRequested(address, false);
    }

    private void cancelBrowserLoadWatchdog() {
        if (browserLoadWatchdog != null) {
            mainHandler.removeCallbacks(browserLoadWatchdog);
            browserLoadWatchdog = null;
        }
        if (stagedLoadWatchdog != null) stagedLoadWatchdog.cancel();
    }

    /**
     * Live feedback while a page loads. The WebView owns its progress internally, so this polls
     * {@link WebView#getProgress()} on the main handler and mirrors it in the thin accent strip
     * at the top of the browser viewport. The poll stops itself as soon as the load finishes,
     * fails, is blocked, or the WebView goes away, so it can never outlive the page load.
     */
    private void startBrowserLoadProgress() {
        if (browserLoadProgressBar == null) return;
        stopBrowserLoadProgress();
        browserLoadProgressBar.setScaleX(0.05f);
        browserLoadProgressBar.setPivotX(0f);
        browserLoadProgressBar.bringToFront();
        browserLoadProgressBar.setVisibility(View.VISIBLE);
        browserLoadProgressRunnable = new Runnable() {
            @Override public void run() {
                if (browserWebView == null || browserLoadProgressBar == null || !browserPageLoading) {
                    stopBrowserLoadProgress();
                    return;
                }
                int progress = browserWebView.getProgress();
                if (progress >= 100) {
                    stopBrowserLoadProgress();
                    return;
                }
                browserLoadProgressBar.setScaleX(Math.max(0.05f, progress / 100f));
                mainHandler.postDelayed(this, 200L);
            }
        };
        mainHandler.postDelayed(browserLoadProgressRunnable, 150L);
    }

    private void stopBrowserLoadProgress() {
        if (browserLoadProgressRunnable != null) {
            mainHandler.removeCallbacks(browserLoadProgressRunnable);
            browserLoadProgressRunnable = null;
        }
        if (browserLoadProgressBar != null) browserLoadProgressBar.setVisibility(View.GONE);
    }

    private void setBrowserChromeHidden(boolean hidden) {
        if (hidden && (!webMode || fullScreenWebDialog != null && fullScreenWebDialog.isShowing())) return;
        if (browserChromeHidden == hidden) return;
        browserChromeHidden = hidden;
        View[] chrome = {browserAddressBarView, browserToolbarScroll, browserProviderRow, bottomNavigationBar};
        for (View view : chrome) {
            if (view == null) continue;
            // The address bar hides upward; the compact bottom control row and provider
            // strip hide downward so the reading viewport grows from both ends.
            float hiddenOffset = (view == browserAddressBarView)
                    ? -Math.max(view.getHeight(), dp(40))
                    : Math.max(view.getHeight(), dp(40));
            if (hidden) {
                WorkspaceMotion.hideChrome(view, hiddenOffset, MOTION_EXIT, () -> {
                    if (browserChromeHidden && webMode) view.setVisibility(View.GONE);
                });
            } else {
                WorkspaceMotion.showChrome(view, hiddenOffset, MOTION_ENTER);
            }
        }
    }

    private void scheduleBrowserChromeRestore() {
        if (browserChromeRestoreRunnable != null) mainHandler.removeCallbacks(browserChromeRestoreRunnable);
        browserChromeRestoreRunnable = () -> setBrowserChromeHidden(false);
        mainHandler.postDelayed(browserChromeRestoreRunnable, 700L);
    }

    private void setTaskChromeHidden(boolean hidden) {
        if (appTopBar == null || sharedComposer == null || (hidden && webMode)) return;
        boolean changed = taskChromeHidden != hidden;
        taskChromeHidden = hidden;
        if (changed) {
            float hiddenOffset = -Math.max(appTopBar.getHeight(), dp(48));
            if (hidden) {
                WorkspaceMotion.hideChrome(appTopBar, hiddenOffset, MOTION_EXIT, () -> {
                    if (taskChromeHidden && !webMode) appTopBar.setVisibility(View.GONE);
                });
            } else {
                WorkspaceMotion.showChrome(appTopBar, hiddenOffset, MOTION_ENTER);
            }
        }
        if (hidden) hideTaskComposerWhenOffscreen();
        else showTaskComposer();
    }

    private void hideTaskComposerWhenOffscreen() {
        if (taskScrollView == null || sharedComposer == null
                || taskScrollView.getScrollY() < sharedComposer.getBottom()
                || sharedComposer.getVisibility() != View.VISIBLE) return;
        sharedComposer.animate().cancel();
        sharedComposer.setTranslationY(0f);
        sharedComposer.setAlpha(1f);
        sharedComposer.setVisibility(View.INVISIBLE);
    }

    private void showTaskComposer() {
        if (sharedComposer.getVisibility() == View.VISIBLE) return;
        float hiddenOffset = -Math.max(sharedComposer.getHeight(), dp(48));
        WorkspaceMotion.showChrome(sharedComposer, hiddenOffset, MOTION_ENTER);
    }

    private void scheduleTaskChromeRestore() {
        if (taskChromeRestoreRunnable != null) mainHandler.removeCallbacks(taskChromeRestoreRunnable);
        taskChromeRestoreRunnable = () -> {
            taskChromeRestoreRunnable = null;
            setTaskChromeHidden(false);
        };
        mainHandler.postDelayed(taskChromeRestoreRunnable, UiMotionPolicy.CHROME_AUTO_RESTORE_MS);
    }

    private void resetTaskChromeForModeSwitch() {
        if (taskChromeRestoreRunnable != null) {
            mainHandler.removeCallbacks(taskChromeRestoreRunnable);
            taskChromeRestoreRunnable = null;
        }
        taskChromeHidden = false;
        for (View view : new View[]{appTopBar, sharedComposer}) {
            if (view == null) continue;
            view.animate().cancel();
            view.setTranslationY(0f);
            view.setAlpha(1f);
        }
    }

    private boolean ensureBrowserWebView() {
        return ensureBrowserWebView(false);
    }

    private boolean ensureBrowserWebView(boolean allowOfflineLocalNavigation) {
        if (!browserNetworkPolicy.allowsRemoteLoads() && !allowOfflineLocalNavigation) return false;
        if (browserWebView != null) return true;
        final DaymarkWebView[] targetRef = new DaymarkWebView[1];
        browserWebView = new DaymarkWebView(this, browserNetworkPolicy,
                browserSettingsPolicy.isSafeBrowsingEnabled(), new DaymarkWebView.Listener() {
            @Override public void onPageStarted(String url) {
                if (!isActivityCallbackCurrent() || targetRef[0] != browserWebView) return;
                resolveBrowserAddressNotice();
                cancelBrowserLoadWatchdog();
                browserPageLoading = true;
                Log.i(BROWSER_LOG_TAG, "page started: " + BrowserLogPolicy.redactedOrigin(url));
                browserDiagnostics.record(System.currentTimeMillis(), "page started", url, null);
                showBrowserStatus("Loading page. Embedded resources may also make network requests.");
                updateBrowserSecurityMarker(url);
                startBrowserLoadProgress();
                // Keep the watchdog active after navigation begins: a page can start successfully
                // but never finish, leaving the viewport blank with no further WebView callback.
                scheduleBrowserLoadWatchdog(url);
                syncBrowserButtons();
            }

            @Override public void onPageFinished(String url) {
                if (!isActivityCallbackCurrent()) return;
                String safeHistoryUrl = BrowserHistory.sanitizeUrl(url);
                if (browserNetworkPolicy.allowsRemoteLoads() && safeHistoryUrl != null) {
                    String current = browserPreferences.getString(BROWSER_HISTORY_KEY, "");
                    browserPreferences.edit().putString(BROWSER_HISTORY_KEY,
                            BrowserHistory.add(current, safeHistoryUrl)).apply();
                }
                if (targetRef[0] != browserWebView) {
                    injectVideoDownloadOverlay(targetRef[0]);
                    return;
                }
                resolveBrowserAddressNotice();
                browserSelfHealingPolicy.onPageLoaded(url);
                cancelBrowserLoadWatchdog();
                if (stagedLoadWatchdog != null) stagedLoadWatchdog.onPageFinished(url);
                browserPageLoading = false;
                browserLoadFailed = false;
                stopBrowserLoadProgress();
                Log.i(BROWSER_LOG_TAG, "page finished: " + BrowserLogPolicy.redactedOrigin(url));
                browserDiagnostics.record(System.currentTimeMillis(), "page finished", url, null);
                if (browserAddressInput != null) browserAddressInput.setText(url);
                boolean pageNotEncrypted = BrowserHttpPolicy.isHttp(url);
                showBrowserStatus("Page loaded. " + (pageNotEncrypted
                        ? "Not encrypted: this HTTP page has no transport security. " : "")
                        + "Website content may contact its own or third-party endpoints.");
                updateBrowserSecurityMarker(url);
                injectVideoDownloadOverlay(browserWebView);
                syncBrowserButtons();
            }

            @Override public void onNavigationBlocked(String url) {
                if (!isActivityCallbackCurrent() || targetRef[0] != browserWebView) return;
                browserPageLoading = false;
                cancelBrowserLoadWatchdog();
                showBrowserNotice(nextBrowserNoticeId("navigation-blocked"),
                        "Navigation blocked", "Daymark opens web (HTTP and HTTPS) pages. This link was not opened.",
                        BrowserAddressNotice.Severity.WARNING, true, java.util.Collections.emptyList());
                showBrowserStatus("A non-web link was blocked. Daymark opens HTTP and HTTPS pages only.");
                browserDiagnostics.record(System.currentTimeMillis(), "navigation blocked (non-web)", url, null);
                showToast("Only web (HTTP and HTTPS) pages open here.");
            }

            @Override public void onOfflineNavigationBlocked() {
                if (targetRef[0] == browserWebView) {
                    browserPageLoading = false;
                    cancelBrowserLoadWatchdog();
                }
                postActivityCallback(() -> {
                    showBrowserOfflineStatus();
                    showBrowserNotice(nextBrowserNoticeId("offline-blocked"), "Offline mode",
                            "This navigation was blocked because remote browsing is currently disabled.",
                            BrowserAddressNotice.Severity.WARNING, true, java.util.Collections.emptyList());
                });
            }

            @Override public void onLoadError(int errorCode, String description, String failingUrl) {
                if (!isActivityCallbackCurrent() || targetRef[0] != browserWebView) return;
                int safeErrorCode = BrowserDiagnostics.safeErrorCode(errorCode);
                cancelBrowserLoadWatchdog();
                if (stagedLoadWatchdog != null) stagedLoadWatchdog.onReceivedError(failingUrl, safeErrorCode);
                browserPageLoading = false;
                browserLoadFailed = true;
                stopBrowserLoadProgress();
                if (safeErrorCode == -1) {
                    showBrowserNotice(nextBrowserNoticeId("certificate-error"),
                            "Certificate validation failed",
                            "Daymark cancelled this connection. The certificate error was not bypassed. "
                                    + "Leave the site or try again after the website fixes its certificate.",
                            BrowserAddressNotice.Severity.CRITICAL, false, java.util.Collections.emptyList());
                } else {
                    showBrowserRetryNotice("load-error", "Page failed to load",
                            "The page could not be loaded. You can retry the current address.");
                }
                Log.e(BROWSER_LOG_TAG, "load failed: code=" + safeErrorCode
                        + " origin=" + BrowserLogPolicy.redactedOrigin(failingUrl));
                browserDiagnostics.record(System.currentTimeMillis(), "load failed", failingUrl,
                        BrowserDiagnostics.safeErrorCodeDetail(safeErrorCode));
                showBrowserStatus(safeErrorCode < 0
                        ? "The page could not load securely. Certificate errors are not bypassed. Tap this message to try again."
                        : "The page did not open (error " + safeErrorCode + "). Tap this message to try again.");
            }

            @Override public void onDownloadRequested(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                if (!isActivityCallbackCurrent()) return;
                queueBrowserDownload(url);
            }

            @Override public void onMediaDownloadRequested(String url) {
                if (!isActivityCallbackCurrent() || !BrowserAddress.isAllowedWebUrl(url)) return;
                queueBrowserDownload(url);
            }

            @Override public void onShowFullscreen(View view, WebChromeClient.CustomViewCallback callback) {
                if (!isActivityCallbackCurrent() || view == null || browserFullscreenView != null) {
                    if (callback != null) callback.onCustomViewHidden();
                    return;
                }
                browserFullscreenView = view;
                browserFullscreenCallback = callback;
                browserPreviousSystemUiVisibility = getWindow().getDecorView().getSystemUiVisibility();
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                getWindow().getDecorView().setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
                getWindow().addContentView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            }

            @Override public void onHideFullscreen() {
                exitBrowserFullscreen();
            }

            @Override public void onRendererGone() {
                if (!isActivityCallbackCurrent()) return;
                if (targetRef[0] != browserWebView) {
                    browserTabs.remove(targetRef[0]);
                    browserTabQueries.remove(targetRef[0]);
                    destroyBrowserWebView(targetRef[0], false);
                    updateBrowserTabButton();
                    return;
                }
                String recoveryAddress = lastBrowserAddress;
                browserPageLoading = false;
                Log.e(BROWSER_LOG_TAG, "renderer gone; discarding failed WebView");
                browserDiagnostics.record(System.currentTimeMillis(), "renderer gone", lastBrowserAddress, null);
                discardBrowserWebView(false);
                if (webMode && browserNetworkPolicy.allowsRemoteLoads()
                        && BrowserAddress.isAllowedWebUrl(recoveryAddress)
                        && browserSelfHealingPolicy.shouldRecover(recoveryAddress)) {
                    StartupDiagnostics.record(StartupDiagnostics.BROWSER_RECOVERY_ATTEMPTED, null);
                    showBrowserStatus("The page stopped unexpectedly. Rebuilding the browser and retrying once...");
                    if (ensureBrowserWebView()) {
                        loadBrowserAddress(recoveryAddress);
                        return;
                    }
                    StartupDiagnostics.record(StartupDiagnostics.BROWSER_RENDERER_RECREATE_FAILED,
                            new IllegalStateException("A replacement WebView could not be created."));
                }
                if (browserHomeView != null) browserHomeView.setVisibility(View.VISIBLE);
                if (browserProviderRow != null) browserProviderRow.setVisibility(View.VISIBLE);
                if (browserPrivacyButton != null) browserPrivacyButton.setVisibility(View.VISIBLE);
                StartupDiagnostics.record(StartupDiagnostics.BROWSER_RECOVERY_EXHAUSTED, null);
                browserDiagnostics.record(System.currentTimeMillis(), "renderer gone; automatic recovery budget spent", lastBrowserAddress, null);
                browserLoadFailed = true;
                showBrowserStatus("The page stopped unexpectedly. Automatic recovery was limited; tap Retry to try again.");
            }
        });
        targetRef[0] = browserWebView;
        browserWebView.setOnScrollChangeListener((View view, int x, int y, int oldX, int oldY) -> {
            if (!webMode || fullScreenWebDialog != null && fullScreenWebDialog.isShowing()) return;
            int delta = y - oldY;
            if (delta > dp(3)) setBrowserChromeHidden(true);
            else if (delta < -dp(3)) setBrowserChromeHidden(false);
            scheduleBrowserChromeRestore();
        });
        browserWebView.getSettings().setBlockNetworkImage(browserImagesBlocked);
        if (browserDesktopDefault) {
            String mobileUa = android.webkit.WebSettings.getDefaultUserAgent(this);
            browserWebView.getSettings().setUserAgentString(
                    mobileUa.replace("Mobile", "X11").replace("Android", "Linux"));
        }
        browserWebView.setBackgroundColor(palette.surface);
        browserWebView.setVisibility(View.GONE);
        browserViewport.addView(browserWebView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        browserTabs.add(browserWebView);
        browserTabQueries.put(browserWebView, browserLastSearchQuery);
        updateBrowserTabButton();
        if (activityResumed) {
            try {
                browserWebView.onResume();
                browserWebView.resumeTimers();
            } catch (RuntimeException ignored) {
                Log.w(BROWSER_LOG_TAG, "Failed to resume newly created WebView");
            }
        }
        return true;
    }

    private void updateBrowserTabButton() {
        if (browserTabButton == null) return;
        browserTabButton.setText("Tabs (" + browserTabs.size() + ")");
        browserTabButton.setContentDescription("Open tabs. " + browserTabs.size() + " tab(s) open.");
    }

    private String browserTabLabel(DaymarkWebView tab) {
        String title = tab.getTitle();
        String url = tab.getUrl();
        String label = title == null || title.trim().isEmpty() ? url : title.trim();
        if (label == null || label.trim().isEmpty()) label = "New tab";
        if (tab == browserWebView) label = "● " + label;
        return label;
    }

    private void refreshBrowserTabDialogList(String filter, ArrayAdapter<String> adapter,
            List<Integer> matchedIndices) {
        adapter.setNotifyOnChange(false);
        adapter.clear();
        matchedIndices.clear();
        adapter.add("+ New tab");
        String needle = filter == null ? "" : filter.trim().toLowerCase(Locale.ROOT);
        for (int i = 0; i < browserTabs.size(); i++) {
            DaymarkWebView tab = browserTabs.get(i);
            String label = browserTabLabel(tab);
            String url = tab.getUrl() == null ? "" : tab.getUrl();
            if (needle.isEmpty()
                    || label.toLowerCase(Locale.ROOT).contains(needle)
                    || url.toLowerCase(Locale.ROOT).contains(needle)) {
                matchedIndices.add(i);
                adapter.add(label);
            }
        }
        adapter.notifyDataSetChanged();
    }

    private void showBrowserTabsDialog() {
        final List<Integer> matchedIndices = new ArrayList<>();
        final ArrayAdapter<String> adapter =
                new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, new ArrayList<>());
        refreshBrowserTabDialogList("", adapter, matchedIndices);
        int pad = dp(16);
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(pad, pad / 2, pad, 0);
        EditText filterInput = new EditText(this);
        filterInput.setHint("Filter tabs by title or address");
        filterInput.setSingleLine(true);
        filterInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) {
                refreshBrowserTabDialogList(s.toString(), adapter, matchedIndices);
            }
        });
        container.addView(filterInput);
        ListView tabList = new ListView(this);
        tabList.setAdapter(adapter);
        tabList.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        container.addView(tabList);
        final AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Browser tabs")
                .setView(container)
                .setNeutralButton("Close current tab", (dialogInterface, which) -> closeCurrentBrowserTab())
                .setNegativeButton("Done", null)
                .create();
        tabList.setOnItemClickListener((parent, view, position, id) -> {
            dialog.dismiss();
            if (position == 0) {
                requestNewBrowserTab();
                return;
            }
            int listPosition = position - 1;
            if (listPosition < 0 || listPosition >= matchedIndices.size()) return;
            int index = matchedIndices.get(listPosition);
            if (index >= 0 && index < browserTabs.size()) switchBrowserTab(browserTabs.get(index));
        });
        dialog.show();
    }

    private void requestNewBrowserTab() {
        if (!webMode) return;
        if (!browserNetworkPolicy.allowsRemoteLoads()) {
            confirmBrowserOnlineAccess(this::createBrowserTab);
        } else {
            createBrowserTab();
        }
    }

    private void createBrowserTab() {
        if (!webMode || !browserNetworkPolicy.allowsRemoteLoads()) return;
        if (!BrowserTabPolicy.canCreate(browserTabs.size())) {
            showToast("You can keep up to " + BrowserTabPolicy.MAX_TABS + " tabs open. Close a tab first.");
            return;
        }
        if (browserWebView != null) browserWebView.setVisibility(View.GONE);
        browserWebView = null;
        browserLastSearchQuery = "";
        if (!ensureBrowserWebView()) {
            showBrowserOfflineStatus();
            return;
        }
        browserWebView.setVisibility(View.GONE);
        if (browserHomeView != null) browserHomeView.setVisibility(View.VISIBLE);
        refreshSavedSitesRail();
        if (browserProviderRow != null) browserProviderRow.setVisibility(View.VISIBLE);
        if (browserPrivacyButton != null) browserPrivacyButton.setVisibility(View.VISIBLE);
        if (browserAddressInput != null) browserAddressInput.setText("");
        if (browserStatus != null) showBrowserStatus("New tab. Enter a website or search.");
        updateBrowserTabButton();
        syncBrowserButtons();
    }

    private void switchBrowserTab(DaymarkWebView tab) {
        if (tab == null || !browserTabs.contains(tab) || !browserNetworkPolicy.allowsRemoteLoads()) return;
        if (browserFullscreenView != null) {
            if (browserWebView != null) browserWebView.hideCustomView();
            else exitBrowserFullscreen();
        }
        browserWebView = tab;
        // Re-assert the unblock for the shown tab: tabs blocked by an earlier Offline
        // transition must not silently drop loads after switching (#221).
        BrowserWorkspaceController.prepareTabsForExplicitNavigation(browserNetworkPolicy, browserTabs);
        browserLastSearchQuery = browserTabQueries.getOrDefault(tab, "");
        boolean hasPage = tab.getUrl() != null && !tab.getUrl().isEmpty();
        for (DaymarkWebView openTab : browserTabs) {
            openTab.setVisibility(openTab == tab && hasPage ? View.VISIBLE : View.GONE);
        }
        if (browserHomeView != null) browserHomeView.setVisibility(hasPage ? View.GONE : View.VISIBLE);
        if (browserProviderRow != null) browserProviderRow.setVisibility(View.VISIBLE);
        if (browserPrivacyButton != null) browserPrivacyButton.setVisibility(hasPage ? View.GONE : View.VISIBLE);
        if (browserAddressInput != null) browserAddressInput.setText(hasPage ? tab.getUrl() : "");
        if (browserStatus != null) showBrowserStatus(hasPage
                ? (tab.getTitle() == null || tab.getTitle().trim().isEmpty() ? tab.getUrl() : tab.getTitle())
                : "New tab. Enter a website or search.");
        updateBrowserSecurityMarker(tab.getUrl());
        updateBrowserTabButton();
        syncBrowserButtons();
    }

    private void closeCurrentBrowserTab() {
        if (browserWebView == null) {
            if (!browserTabs.isEmpty()) {
                switchBrowserTab(browserTabs.get(browserTabs.size() - 1));
            } else {
                showBrowserHome();
            }
            return;
        }
        DaymarkWebView closing = browserWebView;
        int oldIndex = browserTabs.indexOf(closing);
        browserTabs.remove(closing);
        browserTabQueries.remove(closing);
        browserWebView = null;
        if (browserFullscreenView != null) exitBrowserFullscreen();
        destroyBrowserWebView(closing, true);
        if (browserTabs.isEmpty()) {
            browserLastSearchQuery = "";
            if (browserHomeView != null) browserHomeView.setVisibility(View.VISIBLE);
            if (browserProviderRow != null) browserProviderRow.setVisibility(View.VISIBLE);
            if (browserPrivacyButton != null) browserPrivacyButton.setVisibility(View.VISIBLE);
            if (browserAddressInput != null) browserAddressInput.setText("");
            if (browserStatus != null) showBrowserStatus("No tabs open. Create a new tab to browse.");
        } else {
            int nextIndex = BrowserTabPolicy.indexAfterClose(oldIndex, browserTabs.size());
            if (nextIndex >= 0) switchBrowserTab(browserTabs.get(nextIndex));
        }
        updateBrowserTabButton();
        syncBrowserButtons();
    }

    private void saveCurrentPageAsTask() {
        if (browserWebView == null || browserWebView.getUrl() == null) {
            showToast("No page is open to save as a task.");
            return;
        }
        if (!canEdit()) {
            showToast("Encrypted task storage is unavailable; try again when it is ready.");
            return;
        }
        final String sourceUrl;
        try {
            sourceUrl = BrowserAddress.requireAllowedWebUrl(browserWebView.getUrl());
        } catch (IllegalArgumentException invalidPage) {
            showToast("This page does not have a valid web address to save.");
            return;
        }
        // Put the complete address in notes, not in the 160-character title field.
        // This explicit link-saving action retains query parameters for review in the editor.
        final String draftTitle = WebClip.taskTitle(browserWebView.getTitle());
        setWebMode(false);
        postActivityCallback(() -> showTaskEditor(null, draftTitle, sourceUrl));
    }

    private void bookmarkCurrentBrowserPage() {
        if (browserWebView == null || browserWebView.getUrl() == null) {
            showToast("No page is open to bookmark.");
            return;
        }
        try {
            browserPreferences.edit().putString(BROWSER_BOOKMARKS_KEY,
                    BrowserHistory.add(browserPreferences.getString(BROWSER_BOOKMARKS_KEY, ""),
                            browserWebView.getUrl())).apply();
            showToast("Page bookmarked (saved as its origin).");
            refreshSavedSitesRail();
        } catch (IllegalArgumentException invalidPage) {
            showToast("Only valid web pages can be bookmarked.");
        }
    }

    private void showBrowserBookmarksDialog() {
        List<String> bookmarks = BrowserHistory.decode(browserPreferences.getString(BROWSER_BOOKMARKS_KEY, ""));
        String[] entries = bookmarks.isEmpty() ? new String[] { "No bookmarks yet" }
                : bookmarks.toArray(new String[0]);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Bookmarks (HTTP/HTTPS origins only)")
                .setItems(entries, (whichDialog, selected) -> {
                    if (selected < 0 || selected >= bookmarks.size()) return;
                    navigateBrowserTo(bookmarks.get(selected));
                })
                .setNeutralButton("Clear bookmarks", null)
                .setPositiveButton("Close", null)
                .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_NEUTRAL)
                .setOnClickListener(view -> {
                    dialog.dismiss();
                    new AlertDialog.Builder(this)
                            .setTitle("Clear all bookmarks?")
                            .setMessage("Bookmarks store local HTTP/HTTPS origins only. Clearing removes every bookmark; site history and site data are untouched.")
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Clear bookmarks", (confirm, selected) -> {
                                browserPreferences.edit().putString(BROWSER_BOOKMARKS_KEY,
                                        BrowserHistory.clear()).apply();
                                showToast("Bookmarks cleared.");
                                refreshSavedSitesRail();
                            })
                            .show();
                }));
        dialog.show();
    }

    private void showBrowserOverflowMenu(View anchor) {
        if (browserPrivacyDisclosure == null) browserPrivacyDisclosure = "";
        // The overflow menu used to be one flat 23-item list, which was impossible to scan.
        // It is now a grouped sheet (Page / Find / Library / Privacy / Navigation) driven by
        // BrowserToolsSheetPolicy, so the wording and the grouping live in one place.
        // Group headers are labels, not actions: they are drawn dimmed and do nothing when
        // tapped, because a row that looks tappable but is not is exactly the dead-end
        // this pass removed elsewhere.
        final ArrayList<String> actionIds = new ArrayList<>();
        final ArrayList<String> labels = new ArrayList<>();
        for (BrowserToolsSheetPolicy.Group group : BrowserToolsSheetPolicy.groupsInOrder()) {
            labels.add(group.title);
            actionIds.add(null);
            for (String actionId : BrowserToolsSheetPolicy.actionsFor(group)) {
                labels.add(BrowserToolsSheetLabels.label(actionId));
                actionIds.add(actionId);
            }
        }
        new AlertDialog.Builder(this)
                .setTitle("Browser tools")
                .setAdapter(new ArrayAdapter<String>(this,
                        android.R.layout.simple_list_item_1, labels) {
                    @Override
                    public boolean areAllItemsEnabled() {
                        return false;
                    }

                    @Override
                    public boolean isEnabled(int position) {
                        return position >= 0 && position < actionIds.size()
                                && actionIds.get(position) != null;
                    }

                    @Override
                    public View getView(int position, View convertView, ViewGroup parent) {
                        View view = super.getView(position, convertView, parent);
                        if (!(view instanceof TextView)) return view;
                        TextView row = (TextView) view;
                        boolean header = position < 0 || position >= actionIds.size()
                                || actionIds.get(position) == null;
                        row.setTextSize(15 * textScale);
                        row.setTextColor(header ? palette.muted : palette.text);
                        row.setTypeface(Typeface.defaultFromStyle(header ? Typeface.BOLD : Typeface.NORMAL));
                        row.setAlpha(header ? 0.9f : 1f);
                        row.setEnabled(!header);
                        return row;
                    }
                }, (dialog, which) -> {
                    if (which < 0 || which >= actionIds.size()) return;
                    String actionId = actionIds.get(which);
                    if (actionId == null) return;
                    dispatchBrowserToolAction(actionId);
                }).show();
    }

    /** Dispatches a BrowserToolsSheetPolicy action id to the existing host handlers. */
    private void dispatchBrowserToolAction(String actionId) {
        if (actionId == null) return;
        switch (actionId) {
            case "new_tab":
                requestNewBrowserTab();
                break;
            case "find_in_page":
                showFindInPageDialog();
                break;
            case "reader_mode":
                openReaderMode();
                break;
            case "full_screen":
                openFullScreenWebView();
                break;
            case "share":
                shareCurrentBrowserUrl();
                break;
            case "copy_url":
                copyCurrentBrowserUrl();
                break;
            case "open_external":
                openCurrentBrowserExternally();
                break;
            case "desktop_site":
                toggleDesktopSite();
                break;
            case "downloads":
                showBrowserDownloadsDialog();
                break;
            case "find_media":
                findMediaOnPage();
                break;
            case "extensions":
                showBrowserExtensionsManager();
                break;
            case "site_history":
                showBrowserHistoryDialog();
                break;
            case "privacy_details":
                showInfo("Privacy & connection details", browserPrivacyDisclosure);
                break;
            case "browser_settings":
                showBrowserSettingsDialog();
                break;
            case "site_info":
                showBrowserSiteInfoDialog();
                break;
            case "online_toggle":
                if (browserNetworkPolicy.isOnlineEnabled()) {
                    setBrowserOnlineEnabled(false);
                    showToast("Online browsing is off. Pages and tabs were closed.");
                } else {
                    showToast("Online browsing is already off.");
                }
                break;
            case "diagnostics":
                showBrowserDiagnosticsDialog();
                break;
            case "bookmark_page":
                bookmarkCurrentBrowserPage();
                break;
            case "bookmarks":
                showBrowserBookmarksDialog();
                break;
            case "save_as_task":
                saveCurrentPageAsTask();
                break;
            case "back":
                // The navigation controls live in this menu (#222), so they have to
                // say so when there is nothing to navigate to. They used to swallow
                // the tap with no feedback at all.
                if (browserWebView != null && browserWebView.canGoBack()) {
                    browserWebView.goBack();
                } else {
                    showBrowserStatus("There is no earlier page to go back to.");
                }
                break;
            case "forward":
                if (browserWebView != null && browserWebView.canGoForward()) {
                    browserWebView.goForward();
                } else {
                    showBrowserStatus("There is no later page to go forward to.");
                }
                break;
            case "reload":
                if (browserWebView != null) {
                    if (browserWebView.getUrl() != null && browserWebView.getProgress() < 100) browserWebView.stopLoading();
                    else browserWebView.reload();
                } else {
                    showBrowserStatus("No web page is open yet.");
                }
                break;
            default:
                break;
        }
    }

    /**
     * User-triggered, privacy-conscious browser diagnostics (PROJECT_PLAN P1 #7, supports #221).
     * Local-only: the report is shown in a dialog and leaves the device only through the
     * explicit Copy action. Recorded URLs never contain credentials, query strings, or fragments.
     */
    private void showBrowserDiagnosticsDialog() {
        String webViewProvider = "unavailable";
        try {
            PackageInfo webViewPackage = WebView.getCurrentWebViewPackage();
            if (webViewPackage != null) {
                webViewProvider = webViewPackage.packageName + " " + webViewPackage.versionName;
            }
        } catch (RuntimeException unavailable) {
            browserDiagnostics.record(System.currentTimeMillis(), "WebView package unavailable", null, null);
        }
        String appVersion = "unknown";
        try {
            PackageInfo packageInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (packageInfo.versionName != null) appVersion = packageInfo.versionName;
        } catch (PackageManager.NameNotFoundException unavailable) {
            browserDiagnostics.record(System.currentTimeMillis(), "app version unavailable", null, null);
        }
        String environment = "Daymark version: " + appVersion + "\n"
                + "Android API: " + Build.VERSION.SDK_INT + "\n"
                + "Device: " + Build.MANUFACTURER + " " + Build.MODEL + "\n"
                + "WebView provider: " + webViewProvider + "\n"
                + "Online browsing: " + (browserNetworkPolicy.isOnlineEnabled() ? "enabled" : "disabled") + "\n"
                + "Session events (most recent " + BrowserDiagnostics.MAX_EVENTS + "):";
        String report = browserDiagnostics.report(environment);
        new AlertDialog.Builder(this)
                .setTitle("Browser diagnostics")
                .setMessage(report + "\n\nThis report stays on this device until you choose Copy. "
                        + "It records navigation lifecycle events with URLs shown without credentials, "
                        + "query strings, or fragments. It contains no task data and is never sent automatically.")
                .setPositiveButton("Copy report", (dialog, which) -> {
                    ClipboardManager clipboard =
                            (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (clipboard != null) {
                        clipboard.setPrimaryClip(ClipData.newPlainText(
                                "Daymark browser diagnostics", report));
                        showToast("Diagnostics report copied. Paste it anywhere you choose.");
                    }
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void importExtensionFromUri(Uri uri) {
        if (uri == null) return;
        try (InputStream input = getContentResolver().openInputStream(uri);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            if (input == null) throw new IOException("Unable to open extension.");
            byte[] buffer = new byte[8192];
            int read;
            while ((read = input.read(buffer)) != -1) {
                if (output.size() + read > 5 * 1024 * 1024) {
                    throw new IOException("Extension archive is too large.");
                }
                output.write(buffer, 0, read);
            }
            byte[] bytes = output.toByteArray();
            String lowerName = uri.toString().toLowerCase(Locale.ROOT);
            BrowserExtension ext;
            if (lowerName.endsWith(".zip") || lowerName.endsWith(".xpi") || lowerName.endsWith(".crx")) {
                ext = ExtensionPackageParser.parseWebExtensionArchive(bytes);
            } else {
                String raw = new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
                if (lowerName.endsWith(".user.js") || raw.contains("==UserScript==")) {
                    ext = ExtensionPackageParser.parseUserScript(raw);
                } else if (raw.trim().startsWith("{")) {
                    ext = ExtensionPackageParser.parseDaymarkJson(raw, false);
                } else {
                    throw new IllegalArgumentException(
                            "Unsupported extension. Use .daymark-ext.json, compatible userscript, ZIP/XPI, or CRX3.");
                }
            }
            confirmAndInstallExtension(ext);
        } catch (Exception exception) {
            showToast("Extension rejected: " + exception.getMessage());
        }
    }

    private void confirmAndInstallExtension(BrowserExtension ext) {
        if (ext == null) return;
        StringBuilder review = new StringBuilder();
        review.append("Daymark supports only page-local CSS and JavaScript. This is not a full Chrome/Firefox extension runtime.\n\n");
        review.append("Name: ").append(ext.name).append('\n');
        review.append("Version: ").append(ext.version).append('\n');
        review.append("Source: ").append(ext.builtIn ? "built-in" : "imported file").append('\n');
        review.append("JavaScript: ").append(ext.js.length()).append(" characters\n");
        review.append("CSS: ").append(ext.css.length()).append(" characters\n");
        review.append("Run time: ").append("document_start".equals(ext.runAt) ? "document start" : "document end").append('\n');
        review.append("Site match rules: ").append(ext.matches.isEmpty() ? "none (does not run on pages)" : ext.matches.size() + " rule(s)").append('\n');
        if (ext.warnings != null && !ext.warnings.trim().isEmpty()) {
            review.append("\nImport warnings: ").append(ext.warnings).append('\n');
        }
        review.append("\nTRUST WARNING\n");
        review.append("When enabled, this script can read and change matching website page content. On a site where you are signed in, page scripts may be able to access information visible to that page and send it to an external service. Only add code from a source you trust. Daymark does not execute the script during this review.");
        new AlertDialog.Builder(this)
                .setTitle("Review before adding")
                .setMessage(review.toString())
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Trust & add", (dialog, which) -> {
                    try {
                        new ExtensionStore(this).installUserPack(ext);
                        showToast("Extension added: " + ext.name);
                        showBrowserExtensionsManager();
                    } catch (Exception exception) {
                        showToast("Extension rejected: " + exception.getMessage());
                    }
                })
                .show();
    }

    private void showBrowserExtensionsManager() {
        if (extensionRuntime == null) return;
        if (browserExtensionsDialog != null) {
            browserExtensionsDialog.dismiss();
            browserExtensionsDialog = null;
        }
        List<BrowserExtension> extensions = extensionRuntime.store().listAll();
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(8));

        TextView disclosure = text(
                "Extensions run only inside Daymark's HTTPS WebView. They cannot access tasks, encryption keys, or app-private data. " +
                "Chrome/Firefox privileged APIs, network interception, and GM_* storage are not available.",
                12, palette.muted, Typeface.NORMAL);
        disclosure.setLineSpacing(dp(2), 1f);
        content.addView(disclosure, bottomMargin(dp(10)));

        CheckBox masterSwitch = new CheckBox(this);
        masterSwitch.setText("Run extensions in the browser");
        masterSwitch.setTextColor(palette.text);
        masterSwitch.setTextSize(14 * textScale);
        masterSwitch.setChecked(extensionRuntime.store().isGloballyEnabled());
        masterSwitch.setContentDescription("Global extension switch. When off, no extension is injected into any page.");
        masterSwitch.setOnCheckedChangeListener((button, checked) -> {
            extensionRuntime.store().setGloballyEnabled(checked);
            showToast(checked ? "Extensions enabled."
                    : "Extensions paused. Nothing will be injected until you turn this back on.");
        });
        content.addView(masterSwitch, bottomMargin(dp(6)));
        if (!extensionRuntime.store().isGloballyEnabled()) {
            TextView paused = text("Extensions are paused. Nothing is injected into pages until you turn the switch back on.",
                    12, palette.warning, Typeface.NORMAL);
            paused.setLineSpacing(dp(2), 1f);
            content.addView(paused, bottomMargin(dp(8)));
        }

        addMalformedExtensionRecoverySection(content);

        if (extensions.isEmpty()) {
            content.addView(text("No extensions installed.", 13, palette.muted, Typeface.NORMAL),
                    bottomMargin(dp(8)));
        }
        for (BrowserExtension ext : extensions) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.VERTICAL);
            row.setPadding(dp(10), dp(9), dp(10), dp(9));
            row.setBackground(shape(palette.surface, 14, palette.line));

            CheckBox enabled = new CheckBox(this);
            enabled.setText(ext.name + (ext.builtIn ? " · built-in" : " · user pack"));
            enabled.setTextColor(palette.text);
            enabled.setTextSize(14 * textScale);
            enabled.setChecked(ext.enabled);
            enabled.setContentDescription((ext.enabled ? "Disable " : "Enable ") + ext.name);
            enabled.setOnCheckedChangeListener((button, checked) -> {
                if (ext.builtIn) extensionRuntime.store().setBuiltinEnabled(ext.id, checked);
                else extensionRuntime.store().setUserPackEnabled(ext.id, checked);
                showToast((checked ? "Enabled: " : "Disabled: ") + ext.name);
            });
            row.addView(enabled);

            String detail = "v" + ext.version + " · " +
                    (ext.matches.isEmpty() ? "0 match rules · does not run on pages" : ext.matches.size() + " match rule(s)");
            if (ext.warnings != null && !ext.warnings.isEmpty()) detail += "\nWarning: " + ext.warnings;
            TextView description = text(
                    (ext.description.isEmpty() ? detail : ext.description + "\n" + detail),
                    12, ext.warnings.isEmpty() ? palette.muted : palette.warning, Typeface.NORMAL);
            description.setLineSpacing(dp(2), 1f);
            row.addView(description, topMargin(dp(2)));

            LinearLayout actions = new LinearLayout(this);
            actions.setOrientation(LinearLayout.HORIZONTAL);
            Button details = compactButton("Details", false);
            details.setContentDescription("Show permissions, match rules, and warnings for " + ext.name);
            details.setOnClickListener(view -> showExtensionDetailsDialog(ext));
            actions.addView(details, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
            Button sites = compactButton("Sites", false);
            sites.setContentDescription("Choose sites where " + ext.name + " is paused");
            sites.setOnClickListener(view -> showExtensionSitesDialog(ext));
            actions.addView(sites, chipMargin());
            if (!ext.builtIn) {
                Button export = compactButton("Export", false);
                export.setContentDescription("Export extension " + ext.name + " as a Daymark pack file");
                export.setOnClickListener(view -> exportExtensionPack(ext));
                actions.addView(export, chipMargin());
                Button remove = compactButton("Remove", true);
                remove.setContentDescription("Remove extension " + ext.name);
                remove.setOnClickListener(view -> {
                    new AlertDialog.Builder(this)
                            .setTitle("Remove extension?")
                            .setMessage("Remove " + ext.name + " from this device?")
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Remove", (d, w) -> {
                                extensionRuntime.store().uninstallUserPack(ext.id);
                                showToast("Extension removed.");
                                showBrowserExtensionsManager();
                            }).show();
                });
                LinearLayout.LayoutParams removeParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, dp(48));
                removeParams.topMargin = dp(4);
                actions.addView(remove, removeParams);
            }
            row.addView(actions, topMargin(dp(5)));
            content.addView(row, bottomMargin(dp(7)));
        }

        Button importButton = primaryButton("Add extension / userscript");
        importButton.setContentDescription("Import a Daymark extension pack or compatible userscript from device storage");
        importButton.setOnClickListener(view -> {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            startActivityForResult(intent, REQUEST_IMPORT_EXTENSION);
        });
        content.addView(importButton, topMargin(dp(4)));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(content);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Extensions")
                .setView(scroll)
                .setPositiveButton("Done", null)
                .create();
        browserExtensionsDialog = dialog;
        dialog.setOnDismissListener(ignored -> {
            if (browserExtensionsDialog == dialog) browserExtensionsDialog = null;
        });
        content.setAlpha(0f);
        content.setTranslationY(dp(8));
        dialog.show();
        content.animate().alpha(1f).translationY(0f).setDuration(160L).start();
    }

    private void addMalformedExtensionRecoverySection(LinearLayout content) {
        if (extensionRuntime == null) return;
        final List<ExtensionStore.MalformedUserPack> malformed;
        try {
            malformed = extensionRuntime.store().listMalformedUserPacks();
        } catch (Exception exception) {
            TextView warning = text(
                    "Recovery files could not be inspected safely. No files were changed.",
                    12, palette.warning, Typeface.NORMAL);
            warning.setLineSpacing(dp(2), 1f);
            content.addView(warning, bottomMargin(dp(8)));
            return;
        }
        if (malformed.isEmpty()) return;

        TextView heading = text("Malformed extension files", 14, palette.text, Typeface.BOLD);
        content.addView(heading, bottomMargin(dp(4)));
        TextView disclosure = text(
                "These files are not loaded or executed. Export the exact raw bytes before removal if you may need to recover them.",
                12, palette.warning, Typeface.NORMAL);
        disclosure.setLineSpacing(dp(2), 1f);
        content.addView(disclosure, bottomMargin(dp(8)));

        for (ExtensionStore.MalformedUserPack pack : malformed) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.VERTICAL);
            row.setPadding(dp(10), dp(9), dp(10), dp(9));
            row.setBackground(shape(palette.surface, 14, palette.line));

            TextView name = text(pack.displayId, 13, palette.text, Typeface.BOLD);
            name.setContentDescription("Malformed extension file " + pack.fileName);
            row.addView(name);

            String stateLabel;
            if (ExtensionStore.MalformedUserPack.STATE_MALFORMED.equals(pack.state)) {
                stateLabel = "Malformed or unsupported encoding";
            } else if (ExtensionStore.MalformedUserPack.STATE_OVERSIZED.equals(pack.state)) {
                stateLabel = "Too large for safe recovery inspection";
            } else if (ExtensionStore.MalformedUserPack.STATE_UNREADABLE.equals(pack.state)) {
                stateLabel = "Could not be read safely";
            } else if (ExtensionStore.MalformedUserPack.STATE_NON_REGULAR.equals(pack.state)) {
                stateLabel = "Not a regular file";
            } else {
                stateLabel = "Unknown recovery state";
            }
            String size = pack.byteSize >= 0 ? (pack.byteSize + " bytes") : "size unavailable";
            String detail = stateLabel + " · " + size + "\n" + pack.reason;
            if (pack.sha256 != null && pack.sha256.length() >= 12) {
                detail += "\nFingerprint: " + pack.sha256.substring(0, 12) + "…";
            }
            TextView description = text(detail, 12, palette.muted, Typeface.NORMAL);
            description.setLineSpacing(dp(2), 1f);
            row.addView(description, topMargin(dp(3)));

            LinearLayout actions = new LinearLayout(this);
            actions.setOrientation(LinearLayout.VERTICAL);
            if (pack.canExport && pack.sha256 != null) {
                Button export = compactButton("Export raw bytes", false);
                export.setContentDescription("Export exact raw bytes of malformed extension file " + pack.fileName);
                export.setOnClickListener(view -> exportMalformedExtensionPack(pack));
                actions.addView(export, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, dp(48)));
            }
            if (pack.canRemove && pack.sha256 != null) {
                Button remove = compactButton("Remove file", true);
                remove.setContentDescription("Remove malformed extension file " + pack.fileName + " after confirmation");
                remove.setOnClickListener(view -> confirmRemoveMalformedExtensionPack(pack));
                actions.addView(remove, chipMargin());
            }
            if (actions.getChildCount() == 0) {
                TextView unavailable = text(
                        "No safe export or removal action is available. The file has been left unchanged.",
                        12, palette.muted, Typeface.NORMAL);
                row.addView(unavailable, topMargin(dp(4)));
            } else {
                row.addView(actions, topMargin(dp(5)));
            }
            content.addView(row, bottomMargin(dp(7)));
        }
    }

    private void exportMalformedExtensionPack(ExtensionStore.MalformedUserPack pack) {
        if (extensionRuntime == null || pack == null || !pack.canExport
                || pack.sha256 == null || pack.fileName == null) return;
        pendingExtensionExportId = null;
        pendingMalformedExtensionExportFileName = pack.fileName;
        pendingMalformedExtensionExportSha256 = pack.sha256;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/octet-stream");
        String safeName = pack.fileName.replaceAll("[^A-Za-z0-9._-]", "_");
        intent.putExtra(Intent.EXTRA_TITLE, safeName + ".recovery.bin");
        startActivityForResult(intent, REQUEST_EXPORT_EXTENSION);
    }

    private void confirmRemoveMalformedExtensionPack(ExtensionStore.MalformedUserPack pack) {
        if (extensionRuntime == null || pack == null || !pack.canRemove
                || pack.sha256 == null || pack.fileName == null) return;
        new AlertDialog.Builder(this)
                .setTitle("Remove malformed extension file?")
                .setMessage("This file is not active and will not be executed. Removing it permanently deletes the stored bytes. Export the raw bytes first if you may need a copy. Daymark rechecks the SHA-256 fingerprint before removal.")
                .setNegativeButton("Keep file", null)
                .setPositiveButton("Remove file", (dialog, which) -> {
                    try {
                        extensionRuntime.store().removeMalformedUserPack(pack.fileName, pack.sha256);
                        showToast("Malformed extension file removed.");
                        showBrowserExtensionsManager();
                    } catch (Exception exception) {
                        showToast("The file changed or could not be removed. Refresh Extensions and try again.");
                    }
                })
                .show();
    }

    private void showExtensionDetailsDialog(BrowserExtension ext) {
        if (ext == null) return;
        StringBuilder details = new StringBuilder();
        details.append("Name: ").append(ext.name).append('\n');
        details.append("Version: ").append(ext.version).append('\n');
        details.append("Source: ").append(ext.builtIn ? "Built-in" : "User pack").append('\n');
        details.append("ID: ").append(ext.id).append('\n');
        details.append("State: ").append(ext.enabled ? "Enabled" : "Disabled").append('\n');
        details.append("Runs at: ").append("document_start".equals(ext.runAt) ? "document start" : "document end").append('\n');
        details.append("CSS: ").append(ext.css.length()).append(" chars · JS: ").append(ext.js.length()).append(" chars").append('\n');
        details.append('\n');
        details.append("Match rules (").append(ext.matches.size()).append("):").append('\n');
        for (String match : ext.matches) details.append("  · ").append(match).append('\n');
        if (!ext.excludes.isEmpty()) {
            details.append("Excludes (").append(ext.excludes.size()).append("):").append('\n');
            for (String exclude : ext.excludes) details.append("  · ").append(exclude).append('\n');
        }
        if (!ext.disabledSites.isEmpty()) {
            details.append("Paused on sites (").append(ext.disabledSites.size()).append("):").append('\n');
            for (String site : ext.disabledSites) details.append("  · ").append(site).append('\n');
        }
        details.append('\n');
        details.append("Permissions: none. This extension cannot access tasks, encryption keys, or app-private data. " +
                "Chrome/Firefox privileged APIs, network interception, and GM_* storage are not available.");
        if (!ext.warnings.isEmpty()) {
            details.append("\n\nWarnings: ").append(ext.warnings);
        }
        TextView body = text(details.toString(), 13, palette.text, Typeface.NORMAL);
        body.setLineSpacing(dp(2), 1f);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(8));
        content.addView(body);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(content);
        new AlertDialog.Builder(this)
                .setTitle("Extension details · " + ext.name)
                .setView(scroll)
                .setPositiveButton("Done", null)
                .show();
    }

    private void showExtensionSitesDialog(BrowserExtension ext) {
        if (ext == null || extensionRuntime == null) return;
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(8));
        TextView explanation = text(
                "This extension is paused on the sites below (the host and its subdomains). Add a site like example.com or https://example.com/page.",
                12, palette.muted, Typeface.NORMAL);
        explanation.setLineSpacing(dp(2), 1f);
        content.addView(explanation, bottomMargin(dp(8)));
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        content.addView(list);
        final Runnable[] rerender = new Runnable[1];
        rerender[0] = () -> {
            list.removeAllViews();
            BrowserExtension current = null;
            for (BrowserExtension candidate : extensionRuntime.store().listAll()) {
                if (candidate.id.equals(ext.id)) current = candidate;
            }
            if (current == null || current.disabledSites.isEmpty()) {
                list.addView(text("Not paused on any site.", 12, palette.muted, Typeface.NORMAL));
                return;
            }
            for (String site : current.disabledSites) {
                LinearLayout row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                TextView host = text(site, 14, palette.text, Typeface.NORMAL);
                row.addView(host, new LinearLayout.LayoutParams(0, dp(48), 1f));
                Button remove = compactButton("Remove", true);
                remove.setContentDescription("Resume " + ext.name + " on " + site);
                remove.setOnClickListener(view -> {
                    extensionRuntime.store().setSiteDisabled(ext.id, site, false);
                    showToast("Extension will run on " + site + " again.");
                    rerender[0].run();
                });
                row.addView(remove, new LinearLayout.LayoutParams(dp(96), dp(48)));
                list.addView(row, bottomMargin(dp(4)));
            }
        };
        rerender[0].run();
        LinearLayout addRow = new LinearLayout(this);
        addRow.setOrientation(LinearLayout.HORIZONTAL);
        addRow.setGravity(Gravity.CENTER_VERTICAL);
        EditText siteInput = new EditText(this);
        siteInput.setHint("example.com");
        siteInput.setSingleLine(true);
        siteInput.setTextSize(14 * textScale);
        siteInput.setContentDescription("Site where this extension should be paused");
        addRow.addView(siteInput, new LinearLayout.LayoutParams(0, dp(48), 1f));
        Button addSite = compactButton("Pause", false);
        addSite.setContentDescription("Pause " + ext.name + " on this site");
        addSite.setOnClickListener(view -> {
            String input = siteInput.getText() == null ? "" : siteInput.getText().toString();
            String host = BrowserExtension.normalizeSiteHost(input);
            if (host == null) {
                showToast("Enter a site like example.com or https://example.com/page.");
                return;
            }
            extensionRuntime.store().setSiteDisabled(ext.id, host, true);
            siteInput.setText("");
            showToast("Extension paused on " + host + ".");
            rerender[0].run();
        });
        addRow.addView(addSite, chipMargin());
        content.addView(addRow, topMargin(dp(6)));
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(content);
        new AlertDialog.Builder(this)
                .setTitle("Paused sites · " + ext.name)
                .setView(scroll)
                .setPositiveButton("Done", null)
                .show();
    }

    private void exportExtensionPack(BrowserExtension ext) {
        if (ext == null || ext.builtIn || extensionRuntime == null) return;
        if (extensionRuntime.store().userPackJson(ext.id) == null) {
            showToast("This extension could not be exported.");
            return;
        }
        pendingExtensionExportId = ext.id;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, ext.id.replaceAll("[^A-Za-z0-9._-]", "_") + ".daymark-ext.json");
        startActivityForResult(intent, REQUEST_EXPORT_EXTENSION);
    }

    private void showFindInPageDialog() {
        final DaymarkWebView target = browserWebView;
        if (target == null || target.getUrl() == null) {
            showToast("Open a page before searching its text.");
            return;
        }

        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(16), dp(8), dp(16), dp(4));

        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setHint("Find text on this page");
        input.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        panel.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView status = new TextView(this);
        status.setTextColor(Color.GRAY);
        status.setTextSize(12 * textScale);
        status.setText("Type to search this page.");
        LinearLayout.LayoutParams statusParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        statusParams.topMargin = dp(6);
        panel.addView(status, statusParams);

        LinearLayout controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        controls.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        Button previous = new Button(this);
        previous.setText("Previous");
        previous.setAllCaps(false);
        Button next = new Button(this);
        next.setText("Next");
        next.setAllCaps(false);
        setControlEnabled(previous, false);
        setControlEnabled(next, false);
        controls.addView(previous, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        controls.addView(next, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        panel.addView(controls);

        final int[] matchCount = {0};
        final boolean[] active = {true};
        target.setFindListener((activeMatchOrdinal, numberOfMatches, isDoneCounting) -> {
            if (!active[0]) return;
            matchCount[0] = numberOfMatches;
            setControlEnabled(previous, numberOfMatches > 0);
            setControlEnabled(next, numberOfMatches > 0);
            if (!isDoneCounting) {
                status.setText("Searching…");
            } else if (numberOfMatches == 0) {
                status.setText("No matches found.");
            } else {
                status.setText("Match " + (Math.max(0, activeMatchOrdinal) + 1)
                        + " of " + numberOfMatches);
            }
        });

        input.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence value, int start, int count, int after) { }

            @Override public void onTextChanged(CharSequence value, int start, int before, int count) {
                String query = value == null ? "" : value.toString().trim();
                matchCount[0] = 0;
                setControlEnabled(previous, false);
                setControlEnabled(next, false);
                if (query.isEmpty()) {
                    target.clearMatches();
                    status.setText("Type to search this page.");
                } else {
                    status.setText("Searching…");
                    target.findAllAsync(query);
                }
            }

            @Override public void afterTextChanged(Editable value) { }
        });
        previous.setOnClickListener(view -> {
            if (matchCount[0] > 0) target.findNext(false);
        });
        next.setOnClickListener(view -> {
            if (matchCount[0] > 0) target.findNext(true);
        });

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Find in page")
                .setView(panel)
                .setNegativeButton("Close", null)
                .create();
        dialog.setOnDismissListener(ignored -> {
            active[0] = false;
            target.setFindListener(null);
            target.clearMatches();
        });
        dialog.show();
        input.requestFocus();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        }
    }

    private void shareCurrentBrowserUrl() {
        String url = browserWebView == null ? null : browserWebView.getUrl();
        if (url == null || !BrowserAddress.isAllowedWebUrl(url)) return;
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_TEXT, url);
        startActivity(Intent.createChooser(intent, "Share page"));
    }

    private void copyCurrentBrowserUrl() {
        String url = browserWebView == null ? null : browserWebView.getUrl();
        if (url == null || !BrowserAddress.isAllowedWebUrl(url)) return;
        ClipboardManager clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        if (clipboard == null) return;
        clipboard.setPrimaryClip(ClipData.newPlainText("Page URL", url));
        showToast("Page URL copied.");
    }

    private void openCurrentBrowserExternally() {
        String url = browserWebView == null ? null : browserWebView.getUrl();
        if (url == null || !BrowserAddress.isAllowedWebUrl(url)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception exception) {
            showToast("No browser is available.");
        }
    }

    private void showBrowserSiteInfoDialog() {
        DaymarkWebView target = browserWebView;
        String url = target == null ? null : target.getUrl();
        if (target == null || !BrowserAddress.isAllowedWebUrl(url)) {
            showToast("Open a web page before viewing site information.");
            return;
        }

        Uri uri = Uri.parse(url);
        String host = uri.getHost();
        StringBuilder details = new StringBuilder();
        details.append("Address: ").append(url)
                .append("\n\nConnection: ").append(BrowserHttpPolicy.isHttp(url) ? "HTTP (not encrypted)" : "HTTPS")
                .append("\nHost: ").append(host == null ? "Unavailable" : host)
                .append("\n\nDaymark does not bypass SSL certificate errors.")
                .append("\n\nHTTPS does not guarantee that page content is safe. This summary is not a phishing, reputation, or third-party request audit.");

        android.net.http.SslCertificate certificate = target.getCertificate();
        if (certificate != null) {
            android.net.http.SslCertificate.DName subject = certificate.getIssuedTo();
            android.net.http.SslCertificate.DName issuer = certificate.getIssuedBy();
            details.append("\n\nCertificate metadata supplied by Android WebView (not a full safety assessment):")
                    .append("\nSubject: ").append(subject == null ? "Unavailable" : subject.getDName())
                    .append("\nIssuer: ").append(issuer == null ? "Unavailable" : issuer.getDName());
        } else {
            details.append("\n\nCertificate metadata is unavailable for this page.");
        }

        new AlertDialog.Builder(this)
                .setTitle("Site information")
                .setMessage(details.toString())
                .setPositiveButton("Done", null)
                .show();
    }

    private void toggleDesktopSite() {
        if (browserWebView == null) return;
        android.webkit.WebSettings settings = browserWebView.getSettings();
        String current = settings.getUserAgentString();
        boolean desktop = current != null && current.contains("X11");
        String mobile = android.webkit.WebSettings.getDefaultUserAgent(this);
        settings.setUserAgentString(desktop ? mobile : mobile.replace("Mobile", "X11").replace("Android", "Linux"));
        browserWebView.reload();
    }

    private void showBrowserDownloadsDialog() {
        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        if (manager == null) {
            showToast("Downloads are unavailable on this device.");
            return;
        }

        List<Long> ids = new ArrayList<>();
        List<String> urls = new ArrayList<>();
        List<String> mimeTypes = new ArrayList<>();
        List<Integer> statuses = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        BrowserDownloadListPolicy.Collector collector =
                new BrowserDownloadListPolicy.Collector(BrowserDownloadListPolicy.MAX_VISIBLE);
        boolean hasTimestampColumn = false;
        try (Cursor cursor = manager.query(new DownloadManager.Query())) {
            if (cursor != null) {
                int idColumn = cursor.getColumnIndex(DownloadManager.COLUMN_ID);
                int titleColumn = cursor.getColumnIndex(DownloadManager.COLUMN_TITLE);
                int urlColumn = cursor.getColumnIndex(DownloadManager.COLUMN_URI);
                int mimeColumn = cursor.getColumnIndex(DownloadManager.COLUMN_MEDIA_TYPE);
                int statusColumn = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                int reasonColumn = cursor.getColumnIndex(DownloadManager.COLUMN_REASON);
                int downloadedColumn = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
                int totalColumn = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
                int lastModifiedColumn = cursor.getColumnIndex(DownloadManager.COLUMN_LAST_MODIFIED_TIMESTAMP);
                hasTimestampColumn = lastModifiedColumn >= 0;
                if (idColumn < 0 || statusColumn < 0) {
                    throw new IllegalStateException("Download provider did not return required status columns.");
                }
                while (cursor.moveToNext()) {
                    long id = cursor.getLong(idColumn);
                    String title = titleColumn >= 0 ? cursor.getString(titleColumn) : null;
                    String url = urlColumn >= 0 ? cursor.getString(urlColumn) : null;
                    String mime = mimeColumn >= 0 ? cursor.getString(mimeColumn) : null;
                    int status = cursor.getInt(statusColumn);
                    int reason = reasonColumn >= 0 ? cursor.getInt(reasonColumn) : 0;
                    long downloaded = downloadedColumn >= 0 ? cursor.getLong(downloadedColumn) : 0;
                    long total = totalColumn >= 0 ? cursor.getLong(totalColumn) : -1;
                    long lastModified = lastModifiedColumn >= 0
                            ? cursor.getLong(lastModifiedColumn) : 0L;
                    if (title == null || title.trim().isEmpty()) title = "Download " + id;

                    // Keep the bounded in-memory tracker synchronized for every Daymark-owned
                    // ID, even when an old entry falls outside the visible newest-100 window.
                    BrowserDownloadTracker.Entry tracked = browserDownloadTracker.get(id);
                    if (tracked != null) {
                        if (status == DownloadManager.STATUS_PENDING) {
                            browserDownloadTracker.onQueued(id);
                        } else if (status == DownloadManager.STATUS_RUNNING) {
                            browserDownloadTracker.onProgress(id, downloaded, total);
                        } else if (status == DownloadManager.STATUS_PAUSED) {
                            browserDownloadTracker.onProgress(id, downloaded, total);
                            browserDownloadTracker.onPaused(id);
                        } else if (status == DownloadManager.STATUS_SUCCESSFUL) {
                            browserDownloadTracker.onComplete(id);
                        } else if (status == DownloadManager.STATUS_FAILED) {
                            browserDownloadTracker.onFailure(id, Integer.toString(reason));
                        }
                    }

                    collector.add(id, title, url, mime, status, reason,
                            downloaded, total, lastModified);
                }
            }
        } catch (RuntimeException queryFailed) {
            showToast("Could not read download status. Try again.");
            return;
        }

        BrowserDownloadListPolicy.Selection selection = collector.finish();
        boolean truncated = selection.truncated;
        for (BrowserDownloadListPolicy.Item item : selection.items) {
            ids.add(item.id);
            urls.add(item.url);
            mimeTypes.add(item.mimeType);
            statuses.add(item.status);
            labels.add(item.title + " — "
                    + browserDownloadStatusLabel(item.status, item.reason, item.downloaded, item.total));
        }

        if (ids.isEmpty()) {
            new AlertDialog.Builder(this)
                    .setTitle("Downloads")
                    .setMessage("No Daymark browser downloads are available. New browser downloads are temporarily blocked until Daymark can validate every redirect safely. Browsing remains available.")
                    .setPositiveButton("Close", null)
                    .setNeutralButton("Refresh", (dialog, which) -> showBrowserDownloadsDialog())
                    .show();
            return;
        }

        String downloadsTitle = truncated
                ? (hasTimestampColumn ? "Downloads (showing 100 most recent items)"
                        : "Downloads (showing 100 items)")
                : "Downloads";
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(downloadsTitle)
                .setItems(labels.toArray(new String[0]), (shown, selected) -> {
                    if (selected < 0 || selected >= ids.size()) return;
                    long id = ids.get(selected);
                    int status = statuses.get(selected);
                    String url = urls.get(selected);
                    String mime = mimeTypes.get(selected);
                    postActivityCallback(() -> handleBrowserDownloadSelection(manager, id, status, url, mime));
                })
                .setNeutralButton("Refresh", (shown, which) -> showBrowserDownloadsDialog())
                .setNegativeButton("Close", null)
                .create();
        dialog.show();
    }

    private String browserDownloadStatusLabel(int status, int reason, long downloaded, long total) {
        switch (status) {
            case DownloadManager.STATUS_PENDING:
                return "Queued";
            case DownloadManager.STATUS_RUNNING:
                if (total > 0) {
                    int percent = BrowserDownloadProgress.percent(downloaded, total);
                    return "Downloading " + percent + "%";
                }
                return "Downloading";
            case DownloadManager.STATUS_PAUSED:
                return "Paused — " + browserDownloadReason(true, reason);
            case DownloadManager.STATUS_SUCCESSFUL:
                return "Completed — tap to open";
            case DownloadManager.STATUS_FAILED:
                return "Failed — " + browserDownloadReason(false, reason) + " (retry unavailable)";
            default:
                return "Status unavailable";
        }
    }

    private String browserDownloadReason(boolean paused, int reason) {
        if (paused) {
            switch (reason) {
                case DownloadManager.PAUSED_QUEUED_FOR_WIFI: return "waiting for Wi-Fi";
                case DownloadManager.PAUSED_WAITING_FOR_NETWORK: return "waiting for network";
                case DownloadManager.PAUSED_WAITING_TO_RETRY: return "retrying after a network issue";
                case DownloadManager.PAUSED_UNKNOWN: return "paused by system";
                default: return "paused by system";
            }
        }
        switch (reason) {
            case DownloadManager.ERROR_CANNOT_RESUME: return "cannot resume";
            case DownloadManager.ERROR_DEVICE_NOT_FOUND: return "download storage unavailable";
            case DownloadManager.ERROR_FILE_ALREADY_EXISTS: return "file already exists";
            case DownloadManager.ERROR_FILE_ERROR: return "file error";
            case DownloadManager.ERROR_HTTP_DATA_ERROR: return "network data error";
            case DownloadManager.ERROR_INSUFFICIENT_SPACE: return "not enough storage";
            case DownloadManager.ERROR_TOO_MANY_REDIRECTS: return "too many redirects";
            case DownloadManager.ERROR_UNHANDLED_HTTP_CODE: return "server rejected the request";
            case DownloadManager.ERROR_UNKNOWN: return "unknown error";
            default: return "download failed";
        }
    }

    private void handleBrowserDownloadSelection(DownloadManager manager, long id, int status,
                                                String url, String mimeType) {
        if (status == DownloadManager.STATUS_SUCCESSFUL) {
            Uri downloadedUri;
            try {
                downloadedUri = manager.getUriForDownloadedFile(id);
            } catch (RuntimeException unavailable) {
                // A provider entry may disappear between the list query and the user's tap.
                downloadedUri = null;
            }
            if (downloadedUri == null) {
                showToast("The downloaded file is no longer available.");
                return;
            }
            String effectiveMime = mimeType == null || mimeType.trim().isEmpty() ? "*/*" : mimeType;
            Intent open = new Intent(Intent.ACTION_VIEW);
            open.setDataAndType(downloadedUri, effectiveMime);
            open.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivity(Intent.createChooser(open, "Open download"));
            } catch (Exception noViewer) {
                showToast("No compatible app could open this file. The download remains saved.");
            }
            return;
        }
        if (status == DownloadManager.STATUS_FAILED) {
            BrowserDownloadFailClosedPolicy.Decision decision =
                    BrowserDownloadFailClosedPolicy.evaluate(browserNetworkPolicy.allowsRemoteLoads());
            showToast(decision.userMessage);
            return;
        }
        if (status == DownloadManager.STATUS_PENDING
                || status == DownloadManager.STATUS_RUNNING
                || status == DownloadManager.STATUS_PAUSED) {
            String state = status == DownloadManager.STATUS_PENDING ? "queued"
                    : status == DownloadManager.STATUS_RUNNING ? "downloading" : "paused";
            new AlertDialog.Builder(this)
                    .setTitle("Cancel download?")
                    .setMessage("This will cancel the " + state
                            + " download and remove its entry/file. If it finishes before cancellation, "
                            + "the completed file will also be deleted. This cannot be undone.")
                    .setNegativeButton("Keep download", null)
                    .setPositiveButton("Cancel download", (dialog, which) -> {
                        // The row can finish while its dialog is open. Re-query before remove so a
                        // stale "running" selection cannot delete a completed file.
                        if (!isBrowserDownloadActive(manager, id)) {
                            showToast("This download is no longer active. Refresh to check its status.");
                            return;
                        }
                        int removed;
                        try {
                            removed = manager.remove(id);
                        } catch (RuntimeException providerUnavailable) {
                            removed = 0;
                        }
                        if (removed > 0) {
                            browserDownloadTracker.onCancel(id);
                            showToast("Download cancelled and removed.");
                        } else {
                            showToast("Download could not be cancelled. Refresh to check its status.");
                        }
                    })
                    .show();
            return;
        }
        showToast("Download status unavailable. Refresh to check again.");
    }

    private boolean isBrowserDownloadActive(DownloadManager manager, long id) {
        try (Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(id))) {
            if (cursor == null || !cursor.moveToFirst()) return false;
            int statusColumn = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
            if (statusColumn < 0) return false;
            int currentStatus = cursor.getInt(statusColumn);
            return currentStatus == DownloadManager.STATUS_PENDING
                    || currentStatus == DownloadManager.STATUS_RUNNING
                    || currentStatus == DownloadManager.STATUS_PAUSED;
        } catch (RuntimeException providerUnavailable) {
            return false;
        }
    }

    private void queueBrowserDownload(String url) {
        if (!BrowserAddress.isAllowedWebUrl(url)) {
            showToast("Download blocked: only web (HTTP/HTTPS) links can be downloaded.");
            return;
        }
        BrowserDownloadFailClosedPolicy.Decision decision =
                BrowserDownloadFailClosedPolicy.evaluate(browserNetworkPolicy.allowsRemoteLoads());
        showToast(decision.userMessage);
    }

    // UC-style media grabber: a one-shot read-only DOM probe (no JS bridge, no
    // request interception) that lists direct video/audio sources and media
    // links on the current page for inspection. New downloads remain blocked until
    // a redirect-validating transport is available. Protected streaming players (DRM or
    // hidden stream manifests) stay out of scope by design.
    /**
     * Best-effort in-player media discovery affordance for direct HTTPS HTML5 media.
     * It exposes source links for inspection only; the native download callback remains
     * fail-closed until Daymark can validate every redirect safely.
     * There is no JavaScript-to-native bridge and no DRM/manifest/blob extraction.
     */
    private void exitBrowserFullscreen() {
        View view = browserFullscreenView;
        browserFullscreenView = null;
        browserFullscreenCallback = null;
        if (view != null && view.getParent() instanceof ViewGroup) {
            ((ViewGroup) view.getParent()).removeView(view);
        }
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(browserPreviousSystemUiVisibility);
    }

    private void injectVideoDownloadOverlay(DaymarkWebView target) {
        if (target == null || !browserNetworkPolicy.allowsRemoteLoads()) return;
        String script = "(function(){"
                + "if(window.__daymarkVideoDownloadInstalled)return;window.__daymarkVideoDownloadInstalled=true;"
                + "var button=null,active=null,raf=0;"
                + "function direct(v){var u='';try{u=v.currentSrc||v.src||'';}catch(e){return '' ;}"
                + "return /^https:\\/\\//i.test(u)?u:'';}"
                + "function ensure(){if(button)return;button=document.createElement('button');"
                + "button.type='button';button.textContent='Download';button.setAttribute('aria-label','Download this video');"
                + "button.style.cssText='position:fixed;z-index:2147483647;display:none;border:0;border-radius:18px;padding:9px 13px;background:#171717;color:#fff;font:600 13px sans-serif;box-shadow:0 2px 10px #0008;';"
                + "button.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();"
                + "var url=active&&direct(active);if(!url)return;"
                + "window.location.href='daymark-download://media?url='+encodeURIComponent(url);});"
                + "document.documentElement.appendChild(button);}"
                + "function place(){raf=0;if(!button||!active||!document.documentElement.contains(active)||!direct(active)){if(button)button.style.display='none';return;}"
                + "var r=active.getBoundingClientRect();if(r.width<100||r.height<70||r.bottom<0||r.top>innerHeight){button.style.display='none';return;}"
                + "button.style.display='block';button.style.left=Math.max(6,Math.min(innerWidth-100,r.right-90))+'px';"
                + "button.style.top=Math.max(6,Math.min(innerHeight-48,r.bottom-48))+'px';}"
                + "function schedule(){if(!raf)raf=requestAnimationFrame(place);}"
                + "function bind(v){if(v.__daymarkDownloadBound)return;v.__daymarkDownloadBound=true;"
                + "['play','pause','timeupdate','loadedmetadata','emptied'].forEach(function(n){v.addEventListener(n,function(){if(!active||!active.paused)active=v;schedule();},{passive:true});});"
                + "v.addEventListener('click',function(){active=v;schedule();},{passive:true});}"
                + "function scan(){var vs=document.querySelectorAll('video');for(var i=0;i<vs.length;i++){bind(vs[i]);}"
                + "if(!active||!document.documentElement.contains(active)){for(var j=0;j<vs.length;j++){if(!vs[j].paused&&direct(vs[j])){active=vs[j];break;}}}"
                + "schedule();}"
                + "ensure();scan();window.addEventListener('scroll',schedule,true);window.addEventListener('resize',schedule);"
                + "document.addEventListener('play',function(e){if(e.target&&e.target.tagName==='VIDEO'){active=e.target;scan();} },true);"
                + "try{new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});}catch(e){if(button)button.style.display='none';}"
                + "})();";
        target.evaluateJavascript(script, null);
    }

    private void findMediaOnPage() {
        if (!browserNetworkPolicy.allowsRemoteLoads() || browserWebView == null) {
            showToast("Open a page first, with Online enabled.");
            return;
        }
        if (browserWebView.getUrl() == null || browserWebView.getUrl().isEmpty()) {
            showToast("Open a page first.");
            return;
        }
        showBrowserStatus("Searching the page for downloadable videos and audio...");
        String mediaProbeScript = "(function(){"
                + "var found=[];var seen={};"
                + "function push(url,kind,label){"
                + "if(!url)return;var probe=document.createElement('a');probe.href=url;var abs=probe.href;"
                + "if(abs.indexOf('https://')!==0)return;if(seen[abs])return;seen[abs]=1;"
                + "if(found.length<12)found.push([kind,abs,(label||'').substring(0,60)]);}"
                + "var i,e,src,links;"
                + "links=document.querySelectorAll('video');"
                + "for(i=0;i<links.length;i++){e=links[i];var videoLabel=e.getAttribute('title')||'';"
                + "if(e.videoWidth&&e.videoHeight)videoLabel+=(videoLabel?' · ':'')+e.videoWidth+'×'+e.videoHeight;"
                + "push(e.currentSrc,'video',videoLabel);push(e.src,'video',videoLabel);"
                + "src=e.querySelectorAll('source');for(var j=0;j<src.length;j++){var sourceLabel=src[j].getAttribute('title')||src[j].type||videoLabel;"
                + "push(src[j].src,'video',sourceLabel);}}"
                + "links=document.querySelectorAll('audio');"
                + "for(i=0;i<links.length;i++){e=links[i];push(e.currentSrc,'audio',e.getAttribute('title')||'');push(e.src,'audio',e.getAttribute('title')||'');"
                + "src=e.querySelectorAll('source');for(var j=0;j<src.length;j++){push(src[j].src,'audio',src[j].type||'');}}"
                + "links=document.querySelectorAll('a[href]');"
                + "var media=/\\.(mp4|webm|m4v|mov|mkv|mp3|m4a|aac|ogg|oga|opus|wav|flac)([?#]|$)/i;"
                + "for(i=0;i<links.length;i++){var href=links[i].getAttribute('href');"
                + "if(href&&href.toLowerCase().indexOf('javascript:')!==0&&media.test(href)){"
                + "push(href,'link',links[i].textContent.trim().substring(0,60));}}"
                + "return found;})()";
        browserWebView.evaluateJavascript(mediaProbeScript, value -> {
            if (!isActivityCallbackCurrent()) return;
            if (value == null || value.equals("null") || value.equals("[]")) {
                showBrowserStatus("No direct video or audio found. Protected streaming players are not downloadable.");
                showToast("No downloadable media found on this page.");
                return;
            }
            try {
                org.json.JSONArray found = new org.json.JSONArray(value);
                showBrowserMediaDialog(found);
            } catch (Exception invalidResult) {
                showToast("Media search failed on this page.");
            }
        });
    }

    private void showBrowserMediaDialog(org.json.JSONArray found) {
        final String[] urls;
        final String[] labels;
        try {
            urls = new String[found.length()];
            labels = new String[urls.length];
            for (int i = 0; i < urls.length; i++) {
                org.json.JSONArray item = found.getJSONArray(i);
                String kind = item.getString(0);
                urls[i] = item.getString(1);
                String label = item.length() > 2 ? item.optString(2, "") : "";
                String name = URLUtil.guessFileName(urls[i], null, null);
                labels[i] = ("video".equals(kind) ? "Video · " : "audio".equals(kind) ? "Audio · " : "Link · ")
                        + (label == null || label.isEmpty() ? name : label);
            }
        } catch (Exception invalidMediaResult) {
            showToast("Media search failed on this page.");
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Videos & audio on this page")
                .setMessage("Downloads are temporarily unavailable until Daymark can validate every redirect safely.")
                .setItems(labels, (dialog, which) -> {
                    String url = urls[which];
                    if (!BrowserAddress.isAllowedWebUrl(url)) {
                        showToast("Download blocked: only web (HTTP/HTTPS) links can be downloaded.");
                        return;
                    }
                    queueBrowserDownload(url);
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void syncBrowserButtons() {
        // The browser screen has not been built yet.
        if (browserAddressInput == null) return;
        boolean available = browserNetworkPolicy.allowsRemoteLoads() && browserWebView != null;
        boolean hasPage = browserWebView != null && browserWebView.getUrl() != null && !browserWebView.getUrl().isEmpty();
        if (browserExpandButton != null) {
            setControlEnabled(browserExpandButton, available && hasPage);
            browserExpandButton.setVisibility(available && hasPage ? View.VISIBLE : View.GONE);
        }
        if (browserReaderActionRow != null) {
            browserReaderActionRow.setVisibility(available && hasPage ? View.VISIBLE : View.GONE);
        }
        if (browserReaderButton != null) {
            setControlEnabled(browserReaderButton, available && hasPage);
        }
        if (browserMediaButton != null) {
            setControlEnabled(browserMediaButton, available && hasPage);
        }
        // Owner request (2026-11-21): the engine switcher lives in the compact bottom control
        // row, so it remains available on search-result pages too; it hides with the shared
        // browser chrome on scroll, and the bottom provider strip stays the cross-provider
        // re-search path. The filters row follows the same query-lifecycle.
        updateSearchFiltersRow();
    }

    private void showBrowserHome() {
        discardBrowserWebView();
        if (browserHomeView != null) browserHomeView.setVisibility(View.VISIBLE);
        refreshSavedSitesRail();
        if (browserProviderRow != null) browserProviderRow.setVisibility(View.VISIBLE);
        if (browserPrivacyButton != null) browserPrivacyButton.setVisibility(View.VISIBLE);
        browserLastSearchQuery = "";
        activeSearchVertical = null;
        if (browserAddressInput != null) browserAddressInput.setText("");
        if (quickCaptureInput != null && webMode) quickCaptureInput.setText("");
        if (browserStatus != null) showBrowserStatus("Ready. No page has been requested.");
        syncBrowserButtons();
    }

    private void openReaderMode() {
        if (!browserNetworkPolicy.allowsRemoteLoads() || browserWebView == null
                || !BrowserAddress.isAllowedWebUrl(browserWebView.getUrl())) {
            showToast("Open an HTTP or HTTPS article first.");
            return;
        }
        if (browserWebView.getProgress() < 100) {
            showToast("Wait for the page to finish loading before opening Reader Mode.");
            return;
        }
        final DaymarkWebView source = browserWebView;
        final String sourceUrl = source.getUrl();
        showBrowserStatus("Preparing a local text-only reading view...");
        String script = "(function(){try{"
                + "var root=document.querySelector('article')||document.querySelector('main')||document.body;"
                + "var walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode:function(node){"
                + "if(node.nodeType===1){var tag=node.tagName.toLowerCase();"
                + "if(/^(script|style|noscript|nav|aside|footer|form|button|svg|iframe)$/i.test(tag)||node.getAttribute('aria-hidden')==='true')return NodeFilter.FILTER_REJECT;}"
                + "return NodeFilter.FILTER_ACCEPT;}});"
                + "var heading=document.querySelector('h1');"
                + "var title=((heading&&heading.innerText)||document.title||'Reader mode').slice(0,120).trim();"
                + "var parts=[],length=0,node,visited=0,maxChars=60000,maxNodes=10000;"
                + "while((node=walker.nextNode())&&length<maxChars&&visited<maxNodes){visited++;"
                + "if(node.nodeType===3){var value=node.nodeValue||'';if(value.trim()){var remaining=maxChars-length;if(value.length>remaining)value=value.slice(0,remaining);if(value.trim()){parts.push(value);length+=value.length;}}}"
                + "else if(/^(p|div|li|h1|h2|h3|br|section|article)$/i.test(node.tagName)){if(length<maxChars){parts.push('\\n');length++;}}}"
                + "var body=parts.join('').replace(/\\n{3,}/g,'\\n\\n').trim().slice(0,maxChars);"
                + "return [title,body];"
                + "}catch(e){return ['Reader mode',''];}})()";
        source.evaluateJavascript(script, value -> {
            if (!isActivityCallbackCurrent() || source != browserWebView
                    || !sourceUrl.equals(source.getUrl())) return;
            if (value == null || "null".equals(value)) {
                showToast("Reader Mode could not read this page.");
                return;
            }
            try {
                org.json.JSONArray extracted = new org.json.JSONArray(value);
                String title = extracted.optString(0, "Reader mode");
                String body = extracted.optString(1, "");
                if (body.trim().isEmpty()) {
                    showBrowserStatus("Reader Mode found no readable article text on this page.");
                    showToast("No readable article text found.");
                    return;
                }
                showBrowserStatus("Reader Mode extracted page text locally. The original page is unchanged.");
                showReaderModeDialog(title, body);
            } catch (Exception invalidResult) {
                showToast("Reader Mode could not read this page.");
            }
        });
    }

    private void showReaderModeDialog(String title, String body) {
        // Capture the address with the extracted text; the live tab may navigate later.
        final String readerSourceUrl = browserWebView == null ? null : browserWebView.getUrl();
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setClipToPadding(false);

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(8), dp(16), dp(16));

        TextView note = text(
                "Text-only view · extracted on this device · original website left unchanged",
                12, palette.muted, Typeface.NORMAL);
        note.setLineSpacing(dp(2), 1f);

        final float[] readerFontSize = {Math.max(14f, Math.min(28f, 16f * textScale))};
        final boolean[] readerSerif = {false};
        final int[] readerTheme = {0};

        LinearLayout controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        controls.setGravity(Gravity.CENTER_VERTICAL);

        Button smaller = compactButton("A−", true);
        smaller.setContentDescription("Decrease reader text size");
        Button larger = compactButton("A+", true);
        larger.setContentDescription("Increase reader text size");
        Button font = compactButton("Sans", true);
        font.setContentDescription("Switch between sans serif and serif reader fonts");
        Button theme = compactButton("Light", true);
        theme.setContentDescription("Cycle reader background between light, sepia, and dark");

        for (Button control : new Button[]{smaller, larger, font, theme}) {
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    0, dp(42), 1f);
            params.setMargins(dp(2), 0, dp(2), 0);
            controls.addView(control, params);
        }

        Button copy = compactButton("Copy article text", true);
        copy.setContentDescription("Copy extracted article text to the clipboard");
        copy.setOnClickListener(view -> {
            android.content.ClipboardManager clipboard =
                    (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
            if (clipboard == null) {
                showToast("Clipboard is unavailable.");
                return;
            }
            clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Daymark Reader Mode", body));
            showToast("Article text copied.");
        });

        Button clip = primaryButton("Clip to task");
        clip.setContentDescription("Review an offline excerpt from this article as a task");

        TextView article = text(body, 16, palette.text, Typeface.NORMAL);
        article.setTextIsSelectable(true);
        article.setLineSpacing(dp(5), 1.12f);
        article.setGravity(Gravity.START);

        String[] themeNames = {"Light", "Sepia", "Dark"};
        Runnable applyAppearance = () -> {
            int background;
            int foreground;
            int muted;
            if (readerTheme[0] == 1) {
                background = 0xFFF1E4C8;
                foreground = 0xFF3B2F24;
                muted = 0xFF766650;
            } else if (readerTheme[0] == 2) {
                background = 0xFF171717;
                foreground = 0xFFF1F1F1;
                muted = 0xFFB9B9B9;
            } else {
                background = 0xFFFFFEFC;
                foreground = 0xFF202124;
                muted = 0xFF666666;
            }
            content.setBackgroundColor(background);
            scroll.setBackgroundColor(background);
            note.setTextColor(muted);
            article.setBackgroundColor(background);
            article.setTextColor(foreground);
            article.setTextSize(readerFontSize[0]);
            article.setTypeface(readerSerif[0] ? Typeface.SERIF : Typeface.SANS_SERIF);
            font.setText(readerSerif[0] ? "Serif" : "Sans");
            theme.setText(themeNames[readerTheme[0]]);
        };

        smaller.setOnClickListener(view -> {
            readerFontSize[0] = Math.max(14f, readerFontSize[0] - 2f);
            applyAppearance.run();
        });
        larger.setOnClickListener(view -> {
            readerFontSize[0] = Math.min(28f, readerFontSize[0] + 2f);
            applyAppearance.run();
        });
        font.setOnClickListener(view -> {
            readerSerif[0] = !readerSerif[0];
            applyAppearance.run();
        });
        theme.setOnClickListener(view -> {
            readerTheme[0] = (readerTheme[0] + 1) % themeNames.length;
            applyAppearance.run();
        });

        content.addView(note, bottomMargin(dp(10)));
        content.addView(controls, bottomMargin(dp(10)));
        content.addView(clip, bottomMargin(dp(8)));
        content.addView(copy, bottomMargin(dp(10)));
        content.addView(article);
        scroll.addView(content);
        applyAppearance.run();

        String safeTitle = title == null || title.trim().isEmpty()
                ? "Reader mode" : title.trim().substring(0, Math.min(120, title.trim().length()));
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(safeTitle)
                .setView(scroll)
                .setPositiveButton("Done", null)
                .create();
        clip.setOnClickListener(view -> {
            if (!canEdit()) {
                haptic(view, HapticFeedbackConstants.REJECT);
                showToast("Encrypted task storage is unavailable; try clipping again when it is ready.");
                return;
            }
            try {
                if (!setPendingWebClipDraft(WebClip.fromReader(title, body, readerSourceUrl))) {
                    showToast("This clip is open, but may not restore after an unexpected app restart.");
                }
            } catch (IllegalArgumentException invalidClip) {
                haptic(view, HapticFeedbackConstants.REJECT);
                showToast(invalidClip.getMessage());
                return;
            }
            haptic(view, HapticFeedbackConstants.CONFIRM);
            dialog.dismiss();
            showPendingWebClip();
        });
        content.setAlpha(0f);
        content.setTranslationY(dp(6));
        dialog.show();
        content.animate().alpha(1f).translationY(0f).setDuration(140L).start();
    }

    /** Review remains on-device and does not trigger a second request for the page. */
    private void showPendingWebClip() {
        if (pendingWebClip == null || !activityResumed || storageLoading
                || !isActivityCallbackCurrent() || (webClipDialog != null && webClipDialog.isShowing())) {
            return;
        }
        WebClip.Draft initial = pendingWebClip;
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(22), dp(22), dp(22), dp(18));

        TextView eyebrow = text("OFFLINE CLIP", 10, palette.accent, Typeface.BOLD);
        eyebrow.setLetterSpacing(0.12f);
        content.addView(eyebrow, bottomMargin(dp(5)));
        TextView heading = text("Keep the useful bits", 22, palette.text, Typeface.BOLD);
        content.addView(heading, bottomMargin(dp(6)));
        TextView description = text("Review this excerpt before adding it to your encrypted tasks. "
                + "It will be available offline; the original page is unchanged.",
                13, palette.muted, Typeface.NORMAL);
        description.setLineSpacing(dp(2), 1f);
        content.addView(description, bottomMargin(dp(14)));

        LinearLayout notice = new LinearLayout(this);
        notice.setOrientation(LinearLayout.VERTICAL);
        notice.setPadding(dp(12), dp(10), dp(12), dp(10));
        notice.setBackground(shape(palette.accentSoft, 14, palette.line));
        TextView badge = text("PRIVATE TO THIS DEVICE  ·  #web-clip", 10, palette.accent, Typeface.BOLD);
        notice.addView(badge, bottomMargin(dp(4)));
        String clipNotice = initial.excerptShortened
                ? "Only the beginning fits in a task note. You can edit it below. "
                : "The extracted text fits in a task note. ";
        if (initial.sourceTreatment == WebClip.SourceTreatment.PARAMETERS_REMOVED) {
            clipNotice += "The source omits URL query parameters and the fragment. ";
        } else if (initial.sourceTreatment == WebClip.SourceTreatment.ORIGIN_ONLY) {
            clipNotice += "The long source address was reduced to its site origin. ";
        } else if (initial.sourceTreatment == WebClip.SourceTreatment.OMITTED) {
            clipNotice += "No source address could be safely included. ";
        }
        clipNotice += "Page text and URL paths may contain private information; review them before saving.";
        TextView disclosure = text(clipNotice, 12, palette.text, Typeface.NORMAL);
        disclosure.setLineSpacing(dp(2), 1f);
        notice.addView(disclosure);
        content.addView(notice, bottomMargin(dp(14)));

        TextView titleLabel = text("TASK TITLE", 10, palette.muted, Typeface.BOLD);
        titleLabel.setLetterSpacing(0.08f);
        content.addView(titleLabel, bottomMargin(dp(5)));
        EditText titleInput = new EditText(this);
        titleInput.setSingleLine(true);
        titleInput.setTextSize(16 * textScale);
        titleInput.setTextColor(palette.text);
        titleInput.setHintTextColor(palette.muted);
        titleInput.setHint("Name this clip");
        titleInput.setContentDescription("Offline clip task title");
        titleInput.setFilters(new InputFilter[] { new InputFilter.LengthFilter(WebClip.MAX_TITLE_CHARS) });
        titleInput.setSaveEnabled(false);
        titleInput.setBackground(shape(palette.surfaceAlt, 12, palette.line));
        titleInput.setPadding(dp(12), dp(10), dp(12), dp(10));
        titleInput.setText(initial.title);
        content.addView(titleInput, bottomMargin(dp(12)));

        TextView noteLabel = text("SOURCE & EXCERPT", 10, palette.muted, Typeface.BOLD);
        noteLabel.setLetterSpacing(0.08f);
        content.addView(noteLabel, bottomMargin(dp(5)));
        EditText noteInput = new EditText(this);
        noteInput.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        noteInput.setTextSize(14 * textScale);
        noteInput.setTextColor(palette.text);
        noteInput.setHintTextColor(palette.muted);
        noteInput.setHint("Add a note");
        noteInput.setGravity(Gravity.TOP | Gravity.START);
        noteInput.setMinLines(4);
        noteInput.setMaxLines(8);
        noteInput.setVerticalScrollBarEnabled(true);
        noteInput.setContentDescription("Editable source and article excerpt, up to 4000 characters");
        noteInput.setFilters(new InputFilter[] { new InputFilter.LengthFilter(TaskLogic.MAX_NOTES_CHARS) });
        noteInput.setSaveEnabled(false);
        noteInput.setBackground(shape(palette.surfaceAlt, 12, palette.line));
        noteInput.setPadding(dp(12), dp(10), dp(12), dp(10));
        noteInput.setText(initial.notes);
        content.addView(noteInput, bottomMargin(dp(4)));
        TextView counter = text(initial.notes.length() + " / " + TaskLogic.MAX_NOTES_CHARS,
                11, palette.muted, Typeface.NORMAL);
        counter.setGravity(Gravity.END);
        content.addView(counter, bottomMargin(dp(10)));

        titleInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                if (pendingWebClip != null) pendingWebClip = pendingWebClip.withTitle(s == null ? "" : s.toString());
            }
            @Override public void afterTextChanged(Editable s) { }
        });
        noteInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                String value = s == null ? "" : s.toString();
                counter.setText(value.length() + " / " + TaskLogic.MAX_NOTES_CHARS);
                if (pendingWebClip != null) pendingWebClip = pendingWebClip.withNotes(value);
            }
            @Override public void afterTextChanged(Editable s) { }
        });

        TextView validation = text("", 12, palette.danger, Typeface.NORMAL);
        validation.setVisibility(View.GONE);
        validation.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        content.addView(validation, bottomMargin(dp(6)));
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        Button cancel = plainButton("Cancel");
        Button save = primaryButton("Save task");
        cancel.setContentDescription("Discard this unsaved clip");
        save.setContentDescription("Save this clip as an encrypted task");
        actions.addView(cancel, new LinearLayout.LayoutParams(0, dp(50), 1f));
        LinearLayout.LayoutParams saveParams = new LinearLayout.LayoutParams(
                0, dp(50), 1.35f);
        saveParams.setMarginStart(dp(8));
        actions.addView(save, saveParams);
        content.addView(actions);

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setClipToPadding(false);
        scroll.addView(content);
        AlertDialog dialog = new AlertDialog.Builder(this).setView(scroll).create();
        webClipDialog = dialog;
        dialog.setOnDismissListener(ignored -> {
            if (webClipDialog == dialog) {
                webClipDialog = null;
                if (!isChangingConfigurations() && pendingWebClip != null
                        && !setPendingWebClipDraft(null)) {
                    validation.setText("Could not safely discard this draft. It remains open; try Cancel again.");
                    validation.setVisibility(View.VISIBLE);
                    webClipDialog = dialog;
                    dialog.show();
                }
            }
        });
        cancel.setOnClickListener(view -> {
            if (setPendingWebClipDraft(null)) {
                dialog.dismiss();
            } else {
                validation.setText("Could not safely discard this draft. It remains open; try again.");
                validation.setVisibility(View.VISIBLE);
            }
        });
        save.setOnClickListener(view -> {
            if (!canEdit()) {
                haptic(view, HapticFeedbackConstants.REJECT);
                validation.setText("Task storage is unavailable. Your draft is still open; try again when storage is ready.");
                validation.setVisibility(View.VISIBLE);
                return;
            }
            String title = pendingWebClip == null ? "" : pendingWebClip.title.trim();
            if (title.isEmpty()) {
                haptic(view, HapticFeedbackConstants.REJECT);
                validation.setText("Give this clip a task title.");
                validation.setVisibility(View.VISIBLE);
                titleInput.setError("Enter a task title");
                titleInput.requestFocus();
                return;
            }
            boolean duplicate = false;
            for (Task task : tasks) {
                if (task.title.trim().equalsIgnoreCase(title)) {
                    duplicate = true;
                    break;
                }
            }
            if (duplicate) {
                new AlertDialog.Builder(this)
                        .setTitle("Possible duplicate task")
                        .setMessage("A task with this title already exists. Save another clip anyway?")
                        .setNegativeButton("Keep editing", null)
                        .setPositiveButton("Save anyway", (confirm, which) -> saveWebClip(dialog, save, validation))
                        .show();
            } else {
                saveWebClip(dialog, save, validation);
            }
        });

        content.setAlpha(0f);
        content.setTranslationY(dp(8));
        dialog.show();
        Window window = dialog.getWindow();
        if (window != null) {
            int glass = highContrast ? palette.surface : (palette.surface & 0x00FFFFFF) | 0xF9000000;
            window.setBackgroundDrawable(shape(glass, 24, palette.line));
            window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            window.setDimAmount(0.36f);
            if (Build.VERSION.SDK_INT >= 31 && !highContrast) window.setBackgroundBlurRadius(dp(16));
            window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                    | WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN);
            int width = Math.min(dp(560), Math.max(1, getResources().getDisplayMetrics().widthPixels - dp(32)));
            window.setLayout(width, ViewGroup.LayoutParams.WRAP_CONTENT);
        }
        titleInput.requestFocus();
        titleInput.setSelection(titleInput.length());
        content.animate().alpha(1f).translationY(0f).setDuration(180L)
                .setInterpolator(MOTION_ENTER).start();
    }

    private void saveWebClip(AlertDialog dialog, View action, TextView validation) {
        if (pendingWebClip == null || !canEdit()) {
            haptic(action, HapticFeedbackConstants.REJECT);
            validation.setText("Task storage is unavailable. Your draft is still open; try again when storage is ready.");
            validation.setVisibility(View.VISIBLE);
            return;
        }
        try {
            Task task = WebClip.createTask(pendingWebClip);
            if (!setPendingWebClipDraft(null)) {
                haptic(action, HapticFeedbackConstants.REJECT);
                validation.setText("Could not safely complete this save. Your draft is still open; try again.");
                validation.setVisibility(View.VISIBLE);
                return;
            }
            tasks.add(task);
            haptic(action, HapticFeedbackConstants.CONFIRM);
            dialog.dismiss();
            setWebMode(false);
            activeFilter = TaskLogic.FILTER_ALL;
            activeTag = "";
            searchQuery = "";
            if (searchInput != null) searchInput.setText("");
            captureFeedback.setText("Clip added to your task list; saving encrypted data on this device.");
            render();
            saveTasksAsync("Saving offline clip…");
            showToast("Adding clip to encrypted tasks…");
        } catch (IllegalArgumentException invalidClip) {
            haptic(action, HapticFeedbackConstants.REJECT);
            validation.setText(invalidClip.getMessage());
            validation.setVisibility(View.VISIBLE);
        }
    }

    private void openFullScreenWebView() {
        if (browserWebView == null || !browserNetworkPolicy.allowsRemoteLoads()) return;
        if (fullScreenWebDialog != null && fullScreenWebDialog.isShowing()) return;

        if (browserWebView.getParent() instanceof ViewGroup) {
            ((ViewGroup) browserWebView.getParent()).removeView(browserWebView);
        }

        fullScreenWebDialog = new android.app.Dialog(this, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
        fullScreenWebDialog.requestWindowFeature(Window.FEATURE_NO_TITLE);

        LinearLayout dialogRoot = new LinearLayout(this);
        dialogRoot.setOrientation(LinearLayout.VERTICAL);
        dialogRoot.setBackgroundColor(palette.background);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(12), dp(8), dp(12), dp(8));
        header.setBackgroundColor(palette.surface);

        TextView headerTitle = text("Full-screen page", 16, palette.text, Typeface.BOLD);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        header.addView(headerTitle, titleParams);

        Button closeButton = compactButton("Close", true);
        closeButton.setContentDescription("Close full-screen page and return to standard browser view");
        closeButton.setOnClickListener(v -> closeFullScreenWebReader());
        header.addView(closeButton);

        dialogRoot.addView(header, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        fullScreenWebContainer = new FrameLayout(this);
        fullScreenWebContainer.addView(browserWebView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        dialogRoot.addView(fullScreenWebContainer, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        fullScreenWebDialog.setContentView(dialogRoot);

        fullScreenWebDialog.setOnCancelListener(d -> returnWebViewToViewport());
        fullScreenWebDialog.setOnDismissListener(d -> {
            fullScreenWebDialog = null;
            returnWebViewToViewport();
        });

        fullScreenWebDialog.show();
        Window window = fullScreenWebDialog.getWindow();
        if (window != null) {
            window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        }
    }

    private void closeFullScreenWebReader() {
        if (fullScreenWebDialog != null && fullScreenWebDialog.isShowing()) {
            fullScreenWebDialog.dismiss();
        }
    }

    private void returnWebViewToViewport() {
        if (browserWebView != null) {
            if (browserWebView.getParent() instanceof ViewGroup) {
                ((ViewGroup) browserWebView.getParent()).removeView(browserWebView);
            }
            if (browserViewport != null && browserWebView.getParent() == null) {
                browserViewport.addView(browserWebView, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            }
        }
    }

    private void discardBrowserWebView() {
        if (fullScreenWebDialog != null) {
            fullScreenWebDialog.setOnDismissListener(null);
            if (fullScreenWebDialog.isShowing()) {
                fullScreenWebDialog.dismiss();
            }
            fullScreenWebDialog = null;
        }
        if (browserFullscreenView != null) exitBrowserFullscreen();
        cancelBrowserLoadWatchdog();
        List<DaymarkWebView> openTabs = new ArrayList<>(browserTabs);
        browserTabs.clear();
        browserTabQueries.clear();
        browserWebView = null;
        for (DaymarkWebView tab : openTabs) destroyBrowserWebView(tab, true);
        updateBrowserTabButton();
        syncBrowserButtons();
    }

    private void discardBrowserWebView(boolean stopLoading) {
        DaymarkWebView current = browserWebView;
        browserWebView = null;
        if (current != null) {
            browserTabs.remove(current);
            destroyBrowserWebView(current, stopLoading);
        }
        updateBrowserTabButton();
        syncBrowserButtons();
    }

    private void destroyBrowserWebView(DaymarkWebView current, boolean stopLoading) {
        if (current != null) {
            try {
                current.getSettings().setBlockNetworkLoads(true);
            } catch (RuntimeException ignored) {
                // A crashed WebView renderer is already detached from remote loading.
            }
            if (stopLoading) current.stopLoading();
            if (current.getParent() instanceof ViewGroup) {
                ((ViewGroup) current.getParent()).removeView(current);
            }
            current.destroy();
        }
    }

    private void showBrowserOfflineStatus() {
        if (browserStatus != null) {
            showBrowserStatus("Offline: no search/site request was sent. Daymark page/resource loads are blocked; platform-managed Android System WebView Safe Browsing may still make Google/Play Services URL-hash or update checks.");
        }
    }

    private void refreshHistoryDialogList(List<String> history, String query,
            ArrayAdapter<String> adapter, List<Integer> matchedIndices) {
        adapter.setNotifyOnChange(false);
        adapter.clear();
        matchedIndices.clear();
        if (history.isEmpty()) {
            adapter.add("No recent sites");
        } else {
            for (String entry : BrowserHistory.filter(history, query)) {
                matchedIndices.add(history.indexOf(entry));
                adapter.add(entry);
            }
            if (adapter.getCount() == 0) adapter.add("No saved sites match this filter");
        }
        adapter.notifyDataSetChanged();
    }

    private void showBrowserHistoryDialog() {
        sanitizeStoredBrowserHistory();
        final List<String> history = BrowserHistory.decode(
                browserPreferences.getString(BROWSER_HISTORY_KEY, ""));
        final List<Integer> matchedIndices = new ArrayList<>();
        final ArrayAdapter<String> adapter =
                new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, new ArrayList<>());
        EditText filterInput = new EditText(this);
        filterInput.setHint("Filter saved sites");
        filterInput.setSingleLine(true);
        filterInput.setContentDescription("Filter site history by address");
        filterInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) {
                refreshHistoryDialogList(history, s.toString(), adapter, matchedIndices);
            }
        });
        refreshHistoryDialogList(history, "", adapter, matchedIndices);
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(dp(16), dp(4), dp(16), 0);
        container.addView(filterInput);
        ListView historyList = new ListView(this);
        historyList.setAdapter(adapter);
        historyList.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        container.addView(historyList);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Site history (HTTP/HTTPS origins only)")
                .setView(container)
                .setNeutralButton("Clear site history & data", null)
                .setPositiveButton("Close", null)
                .create();
        historyList.setOnItemClickListener((parent, view, position, id) -> {
            if (position < 0 || position >= matchedIndices.size()) return;
            String url = history.get(matchedIndices.get(position));
            dialog.dismiss();
            quickCaptureInput.setText(url);
            navigateBrowserTo(url);
        });
        historyList.setOnItemLongClickListener((parent, view, position, id) -> {
            if (position < 0 || position >= matchedIndices.size()) return false;
            String url = history.get(matchedIndices.get(position));
            new AlertDialog.Builder(this)
                    .setTitle("Forget this site?")
                    .setMessage(url + " will be removed from Daymark's site history. Cookies and "
                            + "stored site data are not changed; use Clear site history & data for that.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Forget", (confirm, which) -> {
                        String updated = BrowserHistory.remove(
                                browserPreferences.getString(BROWSER_HISTORY_KEY, ""), url);
                        browserPreferences.edit()
                                .putString(BROWSER_HISTORY_KEY, updated).apply();
                        history.clear();
                        history.addAll(BrowserHistory.decode(updated));
                        refreshHistoryDialogList(history, filterInput.getText().toString(),
                                adapter, matchedIndices);
                    })
                    .show();
            return true;
        });
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_NEUTRAL)
                .setOnClickListener(view -> {
                    dialog.dismiss();
                    new AlertDialog.Builder(this)
                            .setTitle("Clear site history and data?")
                            .setMessage("Site history stores only validated HTTP/HTTPS origins: no paths, queries, fragments, URL credentials, or page titles. Older entries are reduced to origins on launch. Selecting a saved site opens that origin, not the last route. Clearing removes Daymark's site history, every open WebView's back/forward list, resource cache, and SSL exception preferences, plus cookies and Web SQL/HTML5 Web Storage for all websites used in Daymark (not just the current site). This action also closes all open Daymark browser tabs and returns to browser home. It may sign you out of any site opened in Daymark. It only dismisses an open WebView form-autocomplete popup; saved Android Autofill or password-manager data is not cleared. Cookie removal finishes asynchronously. This does not clear other apps' browser data or erase requests/data retained by websites or search providers.")
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Clear site data", (confirm, selected) -> clearBrowserData())
                            .show();
                }));
        dialog.show();
    }

    private void clearBrowserData() {
        List<DaymarkWebView> openTabs = new ArrayList<>(browserTabs);
        if (browserWebView != null && !openTabs.contains(browserWebView)) {
            openTabs.add(browserWebView);
        }
        boolean tabDataCleared = true;
        for (DaymarkWebView tab : openTabs) {
            if (!clearBrowserTabData(tab)) tabDataCleared = false;
        }
        browserPreferences.edit().putString(BROWSER_HISTORY_KEY, BrowserHistory.clear()).apply();

        boolean siteStorageCleared = true;
        try {
            WebStorage.getInstance().deleteAllData();
        } catch (RuntimeException storageClearFailed) {
            siteStorageCleared = false;
        }

        showBrowserHome();
        showBrowserStatus("Clearing Daymark site history and local site data...");
        final boolean allTabDataCleared = tabDataCleared;
        final boolean allSiteStorageCleared = siteStorageCleared;
        try {
            CookieManager cookies = CookieManager.getInstance();
            cookies.removeAllCookies(removed -> {
                boolean cookiesFlushed = true;
                try {
                    cookies.flush();
                } catch (RuntimeException flushFailed) {
                    cookiesFlushed = false;
                }
                if (isActivityCallbackCurrent()) {
                    if (allTabDataCleared && allSiteStorageCleared && cookiesFlushed) {
                        showBrowserStatus("Daymark site history, WebView cache, Web SQL/HTML5 Storage, and cookies were cleared. Android Autofill and password-manager data were not changed.");
                        showToast("Local site history and site data cleared.");
                    } else {
                        showBrowserStatus("Site-data cleanup was partial. One or more tab-local or shared stores could not be cleared; close/reopen affected tabs and retry.");
                        showToast("Site-data cleanup was partial. Some local data may remain.");
                    }
                }
            });
        } catch (RuntimeException cookieClearFailed) {
            if (isActivityCallbackCurrent()) {
                showBrowserStatus("Site-data cleanup was partial. Cookie clearing could not be completed; some local data may remain.");
                showToast("Cookie clearing failed. Some local data may remain.");
            }
        }
    }

    /** Attempt each independent WebView cleanup even if another cleanup operation throws. */
    private boolean clearBrowserTabData(DaymarkWebView tab) {
        boolean cleared = true;
        try {
            tab.clearHistory();
        } catch (RuntimeException clearFailed) {
            cleared = false;
        }
        try {
            tab.clearCache(true);
        } catch (RuntimeException clearFailed) {
            cleared = false;
        }
        try {
            tab.clearFormData();
        } catch (RuntimeException clearFailed) {
            cleared = false;
        }
        try {
            tab.clearSslPreferences();
        } catch (RuntimeException clearFailed) {
            cleared = false;
        }
        return cleared;
    }

    private void addSuggestionCard(LinearLayout content) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(15), dp(14), dp(15), dp(14));
        card.setBackground(shape(palette.suggestionSurface, 20, palette.line));
        card.setElevation(dp(1));

        TextView label = text("✳  DEMO SUGGESTION", 10, palette.accent, Typeface.BOLD);
        label.setLetterSpacing(0.10f);
        card.addView(label, bottomMargin(dp(8)));
        card.addView(text("One place to start", 17, palette.text, Typeface.BOLD), bottomMargin(dp(4)));
        card.addView(text("Deterministic local ranking · not AI", 12, palette.muted, Typeface.NORMAL), bottomMargin(dp(11)));

        suggestionList = new LinearLayout(this);
        suggestionList.setOrientation(LinearLayout.VERTICAL);
        card.addView(suggestionList);
        card.addView(text("Open tasks ranked by due date, then priority. No AI service is connected.",
                12, palette.muted, Typeface.NORMAL), topMargin(dp(9)));
        suggestionCard = card;
        powerOnlyViews.add(card);
        content.addView(card, bottomMargin(dp(25)));
    }

    private void addTaskSection(LinearLayout content) {
        LinearLayout sectionTitle = new LinearLayout(this);
        sectionTitle.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = text("Your tasks", 22, palette.text, Typeface.BOLD);
        sectionTitle.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        taskCount = text("0 tasks", 11, palette.muted, Typeface.NORMAL);
        sectionTitle.addView(taskCount);
        content.addView(sectionTitle, bottomMargin(dp(10)));

        focusTimerPanel = new TaskFocusTimerPanel(this, new TaskFocusTimerPanel.Listener() {
            @Override public void onStart(TaskFocusTimer.Mode mode, long targetDurationMs) {
                startFocusSession(mode, targetDurationMs);
            }
            @Override public void onPause() { pauseFocusSession(); }
            @Override public void onResume() { resumeFocusSession(); }
            @Override public void onStop() { finishFocusSession(); }
            @Override public void onChooseTask() { showFocusTaskPicker(); }
        }, palette.background, palette.surface, palette.surfaceAlt, palette.text, palette.muted,
                palette.accent, palette.accentSoft, palette.warning);
        content.addView(focusTimerPanel, bottomMargin(dp(18)));

        HorizontalScrollView filterScroll = new HorizontalScrollView(this);
        filterScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        for (String key : filterKeys) {
            Button chip = new Button(this);
            chip.setAllCaps(false);
            styleFilterChip(chip, false);
        applyPressFeedback(chip);
            chip.setOnClickListener(view -> {
                activeFilter = key;
                render();
            });
            filterButtons.add(chip);
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            chipParams.setMargins(0, 0, dp(5), 0);
            chips.addView(chip, chipParams);
        }
        filterScroll.addView(chips);
        filterControlView = filterScroll;
        powerOnlyViews.add(filterScroll);
        content.addView(filterScroll, bottomMargin(dp(9)));

        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setGravity(Gravity.CENTER_VERTICAL);
        searchInput = new EditText(this);
        searchInput.setSingleLine(true);
        searchInput.setTextSize(16 * textScale);
        searchInput.setHint("Search tasks");
        searchInput.setContentDescription("Search tasks by title, notes, tags, priority or due date");
        searchInput.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        searchInput.setPadding(dp(12), 0, dp(12), 0);
        searchInput.setMinHeight(dp(48));
        searchInput.setMinimumHeight(dp(48));
        searchInput.setTextColor(palette.text);
        searchInput.setHintTextColor(palette.muted);
        searchInput.setBackground(shape(palette.surface, 14, palette.line));
        searchRow.addView(searchInput, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        searchClear = text("Clear", 12, palette.accent, Typeface.BOLD);
        searchClear.setGravity(Gravity.CENTER);
        searchClear.setPadding(dp(8), 0, dp(8), 0);
        searchClear.setMinimumWidth(dp(64));
        searchClear.setMinHeight(dp(48));
        searchClear.setMinimumHeight(dp(48));
        searchClear.setFocusable(true);
        searchClear.setBackground(shape(palette.accentSoft, 12, palette.accentSoft));
        searchClear.setContentDescription("Clear task search");
        searchClear.setOnClickListener(view -> {
            searchInput.setText("");
            // setText invokes the watcher, so cancel the newly scheduled debounce as well.
            if (searchDebounceRunnable != null) {
                mainHandler.removeCallbacks(searchDebounceRunnable);
                searchDebounceRunnable = null;
            }
            searchQuery = "";
            haptic(view, HapticFeedbackConstants.CLOCK_TICK);
            renderTaskCount(renderTaskList());
            searchInput.requestFocus();
        });
        searchRow.addView(searchClear, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        if (searchControlView instanceof LinearLayout) {
            ((LinearLayout) searchControlView).addView(searchRow,
                    new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT));
        }

        tagFilterRow = new LinearLayout(this);
        tagFilterRow.setOrientation(LinearLayout.HORIZONTAL);
        tagFilterScroll = new HorizontalScrollView(this);
        tagFilterScroll.setHorizontalScrollBarEnabled(false);
        tagFilterScroll.addView(tagFilterRow);
        tagFilterScroll.setVisibility(View.GONE);
        content.addView(tagFilterScroll, bottomMargin(dp(9)));

        searchInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence text, int start, int before, int count) {
                searchQuery = text == null ? "" : text.toString();
                if (searchDebounceRunnable != null) {
                    mainHandler.removeCallbacks(searchDebounceRunnable);
                }
                searchDebounceRunnable = () -> {
                    searchDebounceRunnable = null;
                    renderTaskCount(renderTaskList());
                };
                mainHandler.postDelayed(searchDebounceRunnable, 150);
            }
            @Override public void afterTextChanged(Editable editable) { }
        });

        taskList = new LinearLayout(this);
        taskList.setOrientation(LinearLayout.VERTICAL);
        content.addView(taskList);

        LinearLayout empty = new LinearLayout(this);
        empty.setGravity(Gravity.CENTER);
        empty.setOrientation(LinearLayout.VERTICAL);
        empty.setPadding(dp(20), dp(25), dp(20), dp(25));
        empty.setBackground(shape(palette.surface, 18, palette.line));
        emptyTitle = text("A clear start", 15, palette.text, Typeface.BOLD);
        emptyCopy = text("Capture your first task above. Small steps count.", 12, palette.muted, Typeface.NORMAL);
        emptyCopy.setGravity(Gravity.CENTER);
        empty.addView(emptyTitle, bottomMargin(dp(5)));
        empty.addView(emptyCopy);
        emptyClearButton = compactButton("Clear filters", false);
        emptyClearButton.setContentDescription("Clear the current search, tag filter and task filter to show every task");
        emptyClearButton.setOnClickListener(view -> {
            view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            searchQuery = "";
            activeTag = "";
            activeFilter = TaskLogic.FILTER_ALL;
            if (searchInput != null) searchInput.setText("");
            render();
        });
        emptyClearButton.setVisibility(View.GONE);
        empty.addView(emptyClearButton, topMargin(dp(12)));
        empty.setTag("empty-state");
        content.addView(empty, bottomMargin(dp(13)));
        emptyStateView = empty;
    }

    private View emptyStateView;
    private Button emptyClearButton;

    private void addUndoBar() {
        undoBar = new LinearLayout(this);
        undoBar.setGravity(Gravity.CENTER_VERTICAL);
        undoBar.setPadding(dp(14), dp(5), dp(10), dp(5));
        undoBar.setBackground(shape(palette.surfaceAlt, 16, palette.line));
        undoBar.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        undoMessage = text("Task deleted", 12, palette.text, Typeface.NORMAL);
        undoBar.addView(undoMessage, new LinearLayout.LayoutParams(0, dp(48), 1f));
        undoButton = plainButton("Undo");
        undoButton.setTextColor(palette.accent);
        undoButton.setOnClickListener(view -> undoDelete());
        undoBar.addView(undoButton);
        undoBar.setVisibility(View.GONE);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMargins(dp(14), dp(7), dp(14), dp(7));
        root.addView(undoBar, params);
    }

    private void applySystemBarsAndInsets() {
        Window window = getWindow();
        window.setStatusBarColor(palette.background);
        window.setNavigationBarColor(palette.background);
        if (Build.VERSION.SDK_INT >= 29) {
            Api29Window.relaxBarContrast(window);
        }
        int flags = palette.dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26 && !palette.dark) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        window.getDecorView().setSystemUiVisibility(flags);
        if (Build.VERSION.SDK_INT >= 30) Api30Window.setDecorFits(window, WindowInsetsPolicy.DECOR_FITS_SYSTEM_WINDOWS);

        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Api30Window.applyInsets(root, insets, dp(8));
            } else {
                // API 26-29: the decor view still fits the system windows by
                // default, so content is already positioned below the status bar.
                // Re-adding the system-bar insets here would double the top
                // padding on these versions, so only the base side padding is
                // applied and the system bars are left to the decor.
                root.setPadding(dp(8), 0, dp(8), 0);
            }
            return insets;
        });
    }

    private void loadEncryptedTasks() {
        storageLoading = true;
        storageStatus.setText("Opening encrypted storage…");
        render();
        PortableImportGrantRecovery.Selection restoredSelection = pendingPortableImportSelection();
        storageExecutor.execute(() -> {
            List<Task> loaded = null;
            List<TaskTemplate> loadedTemplates = null;
            Exception failure = null;
            TaskFocusSessionCoordinator.Snapshot restoredFocus = null;
            Exception focusRestoreFailure = null;
            boolean portableSelectionPreserved = false;
            try {
                PortableImportGrantRecovery.awaitNoActivityRestoreWorker();
                synchronized (AndroidAttachmentStore.transactionLock()) {
                    loaded = taskStore.load();
                    loadedTemplates = taskStore.loadTemplates();
                    portableSelectionPreserved = portableBackupManager.reconcileStartupImportUri(
                            loaded, attachmentStore, restoredSelection);
                    try { attachmentStore.cleanupOrphans(attachmentIds(loaded)); }
                    catch (Exception exception) { StartupDiagnostics.record(StartupDiagnostics.ORPHAN_CLEANUP_FAILED, exception); }
                    portableBackupManager.cleanupTransientFiles();
                }
            } catch (Exception exception) {
                failure = exception;
            }
            if (failure == null && focusSessionRuntime != null) {
                try {
                    restoredFocus = focusSessionRuntime.restoreAfterProcessStart(loaded);
                } catch (Exception focusFailure) {
                    focusRestoreFailure = focusFailure;
                    Log.w("DaymarkFocus", "Focus session could not be restored; encrypted tasks remain available", focusFailure);
                }
            }
            List<Task> result = loaded;
            List<TaskTemplate> templateResult = loadedTemplates;
            Exception error = failure;
            TaskFocusSessionCoordinator.Snapshot focusResult = restoredFocus;
            Exception focusError = focusRestoreFailure;
            boolean selectionPreserved = portableSelectionPreserved;
            postActivityCallback(() -> {
                storageLoading = false;
                if (error == null) {
                    tasks.clear();
                    tasks.addAll(result);
                    taskTemplates.clear();
                    taskTemplates.addAll(templateResult);
                    lastSavedTasks.clear();
                    lastSavedTasks.addAll(result);
                    storageReady = true;
                    storageLoadFailed = false;
                    storageSaveFailed = false;
                    storageFailureDetails = null;
                    storageStatus.setText(attachmentBusy ? "Importing attachment…" : "Encrypted storage ready");
                    storageStatus.setTextColor(attachmentBusy ? palette.muted : palette.accent);
                    focusStorageUnavailable = focusError != null;
                    applyFocusSnapshot(focusError == null ? focusResult : null);
                } else {
                    pendingPickedAttachmentUri = null;
                    pendingPickedAttachmentTaskId = null;
                    storageReady = false;
                    storageLoadFailed = true;
                    storageFailureDetails = storageFailureDetails(error);
                    storageStatus.setText(storageFailureStatus(error));
                    storageStatus.setTextColor(palette.danger);
                    captureFeedback.setText("Saved tasks could not be opened. The app did not save or clear data; editing is paused.");
                    showToast("Saved tasks are unavailable. The encrypted data was not cleared; editing is paused.");
                }
                if (error == null && restoredSelection != null && !selectionPreserved
                        && restoredSelection.uri.equals(pendingPortableImportUri == null
                        ? null : pendingPortableImportUri.toString())
                        && restoredSelection.operationToken.equals(pendingPortableImportOperationToken)) {
                    pendingPortableImportUri = null;
                    pendingPortableImportOperationToken = null;
                    pendingPortableImportNeedsRepick = true;
                }
                render();
                if (focusError != null) {
                    showToast("Focus session could not be restored. Your encrypted tasks are still available and unchanged.");
                }
                dispatchPendingLauncherShortcut();
                dispatchPendingReminderTask();
                dispatchPendingSharedTaskEditor();
                checkDueReminders();
                showPendingWebClip();
                if (pendingPortableImportNeedsRepick) {
                    pendingPortableImportNeedsRepick = false;
                    showToast("Access to the selected backup was not retained. Choose the backup again to restore it.");
                }
                if (error == null && pendingPortableImportUri != null) showPortableImportKeyDialog();
                if (error == null && pendingPickedAttachmentUri != null) {
                    Uri picked = pendingPickedAttachmentUri;
                    String pickedTaskId = pendingPickedAttachmentTaskId;
                    pendingPickedAttachmentUri = null;
                    pendingPickedAttachmentTaskId = null;
                    importAttachment(pickedTaskId, picked);
                }
            });
        });
    }

    private void saveTasksAsync() {
        saveTasksAsync("Saving encrypted tasks…");
    }

    private void saveTasksAsync(String savingStatus) {
        if (!storageReady) return;
        long revision = ++saveRevision;
        List<Task> snapshot = new ArrayList<>(tasks);
        List<TaskTemplate> templateSnapshot = new ArrayList<>(taskTemplates);
        storageStatus.setText(savingStatus);
        storageStatus.setTextColor(palette.muted);
        storageExecutor.execute(() -> {
            Exception failure = null;
            TaskFocusSessionCoordinator.Snapshot focusAfterSave = null;
            boolean focusReconciled = false;
            try {
                taskStore.saveSnapshot(snapshot, templateSnapshot);
                if (focusSessionRuntime != null) {
                    try {
                        focusAfterSave = focusSessionRuntime.reconcileTasksAfterTaskSave(snapshot);
                        focusReconciled = true;
                    } catch (Exception focusFailure) {
                        Log.w("DaymarkFocus", "Focus session reconciliation failed; task save remains committed", focusFailure);
                    }
                }
            } catch (Exception exception) {
                failure = exception;
            }
            Exception error = failure;
            TaskFocusSessionCoordinator.Snapshot focusResult = focusAfterSave;
            boolean focusWasReconciled = focusReconciled;
            postActivityCallback(() -> {
                if (error == null) {
                    if (focusWasReconciled) applyFocusSnapshot(focusResult);
                    lastSavedTasks.clear();
                    lastSavedTasks.addAll(snapshot);
                    rescheduleTaskReminders();
                    if (pendingAttachmentCleanupTask != null
                            && findTaskIn(snapshot, pendingAttachmentCleanupTask.id) == null) {
                        pendingAttachmentCleanupSaved = true;
                        cleanupDeletedAttachmentsIfReady();
                    }
                    if (revision == saveRevision) {
                        storageReady = true;
                        storageSaveFailed = false;
                        storageStatus.setText(attachmentBusy ? "Importing attachment…" : "Encrypted storage ready");
                        storageStatus.setTextColor(attachmentBusy ? palette.muted : palette.accent);
                    }
                } else if (revision == saveRevision) {
                    if (pendingAttachmentCleanupTask != null && !pendingAttachmentCleanupSaved) {
                        pendingAttachmentCleanupTask = null;
                        pendingAttachmentCleanupExpired = false;
                    }
                    storageReady = false;
                    storageSaveFailed = true;
                    storageStatus.setText("Not saved · unsaved changes are shown");
                    storageStatus.setTextColor(palette.danger);
                    captureFeedback.setText("These changes are not saved and may be lost if you leave. Editing is paused.");
                    hideUndoBar();
                    render();
                    showToast("Not saved. Your unsaved changes are still shown; editing is paused.");
                }
            });
        });
    }

    private String storageFailureStatus(Exception failure) {
        if (failure instanceof EncryptedBlobStore.StorageException) {
            EncryptedBlobStore.Kind kind = ((EncryptedBlobStore.StorageException) failure).kind();
            if (kind == EncryptedBlobStore.Kind.KEY_UNAVAILABLE) {
                return "Saved tasks unavailable · encryption key unavailable";
            }
            if (kind == EncryptedBlobStore.Kind.AUTHENTICATION_FAILED) {
                return "Saved tasks unavailable · authentication failed";
            }
            if (kind == EncryptedBlobStore.Kind.CORRUPT_DATA) {
                return "Saved tasks unavailable · file incomplete or unsupported";
            }
        }
        return "Saved tasks unavailable · storage could not be read";
    }

    private String storageFailureDetails(Exception failure) {
        if (failure instanceof EncryptedBlobStore.StorageException) {
            EncryptedBlobStore.Kind kind = ((EncryptedBlobStore.StorageException) failure).kind();
            if (kind == EncryptedBlobStore.Kind.KEY_UNAVAILABLE) {
                return "The task file may still be on this device, but its Keystore key is missing or unusable. V1 has no key-recovery or export path. Editing is paused; do not clear app data or reinstall.";
            }
            if (kind == EncryptedBlobStore.Kind.AUTHENTICATION_FAILED) {
                return "The saved encrypted task data could not be authenticated. V1 has no automatic recovery or export path. Editing is paused; do not clear app data or reinstall.";
            }
            if (kind == EncryptedBlobStore.Kind.CORRUPT_DATA) {
                return "The saved encrypted task data is incomplete or unsupported. V1 has no automatic recovery or export path. Editing is paused; do not clear app data or reinstall.";
            }
        }
        return "Encrypted task storage could not be read. The app did not save or clear task data during this load. Editing is paused; do not clear app data or reinstall.";
    }

    private void render() {
        syncModeUi();
        LocalDate today = LocalDate.now();
        dateHeading.setText(DateTimeFormatter.ofPattern("EEEE, MMM d", Locale.getDefault())
                .format(today).toUpperCase(Locale.getDefault()));
        int open = 0;
        int dueToday = 0;
        for (Task task : tasks) {
            if (!task.completed) {
                open++;
                if (today.toString().equals(task.dueDate)) dueToday++;
            }
        }
        openCount.setText(storageLoading || storageLoadFailed ? "—" : String.valueOf(open));
        dueTodayCount.setText(storageLoading || storageLoadFailed ? "—" : String.valueOf(dueToday));
        setControlEnabled(addTaskButton, canEdit() && !webMode);
        setControlEnabled(addDetailsButton, canEdit() && !webMode);
        setControlEnabled(quickCaptureInput, canEdit() || webMode);
        setControlEnabled(searchInput, !storageLoading && !storageLoadFailed);
        for (View powerOnly : powerOnlyViews) {
            powerOnly.setVisibility(powerMode ? View.VISIBLE : View.GONE);
        }
        renderFilters(today);
        renderTagFilters();
        renderTaskCount(renderTaskList(today));
        renderSuggestions(today);
        renderFocusTimerPanel();
    }

    private interface FocusAction {
        TaskFocusSessionCoordinator.Snapshot run() throws Exception;
    }

    private void showFocusTaskPicker() {
        if (!canEdit() || webMode) {
            showToast("Load your encrypted tasks before starting a focus session.");
            return;
        }
        if (focusActionInProgress) {
            showToast("The focus timer is saving. Please wait before changing tasks.");
            return;
        }
        if (focusSnapshot != null && focusSnapshot.isRunning()) {
            showToast("Pause or finish the current focus session before switching tasks.");
            return;
        }
        List<Task> eligible = new ArrayList<>();
        for (Task task : tasks) {
            if (!task.completed) eligible.add(task);
        }
        if (eligible.isEmpty()) {
            showToast("Add an open task before starting a focus session.");
            return;
        }
        String[] labels = new String[eligible.size()];
        for (int i = 0; i < eligible.size(); i++) labels[i] = eligible.get(i).title;
        new AlertDialog.Builder(this)
                .setTitle("Choose a task to focus on")
                .setItems(labels, (dialog, which) -> {
                    if (which < 0 || which >= eligible.size()) return;
                    Task chosen = eligible.get(which);
                    if (focusSnapshot != null && focusSnapshot.isPaused()) {
                        runFocusAction(() -> focusSessionRuntime.switchTaskWhilePausedFromUserAction(
                                chosen.id, chosen.title));
                        return;
                    }
                    selectedFocusTaskId = chosen.id;
                    if (focusTimerPanel != null) focusTimerPanel.setTaskLabel(chosen.title);
                    renderFocusTimerPanel();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void startFocusSession(TaskFocusTimer.Mode mode, long targetDurationMs) {
        if (!canEdit() || webMode || focusStorageUnavailable || focusSessionRuntime == null) {
            showToast("Focus timer storage is unavailable. Your task data has not been changed.");
            return;
        }
        Task selected = findTask(selectedFocusTaskId);
        if (selected == null || selected.completed) {
            showFocusTaskPicker();
            return;
        }
        runFocusAction(() -> focusSessionRuntime.startFromUserAction(
                selected.id, selected.title, mode, targetDurationMs));
    }

    private void pauseFocusSession() {
        runFocusAction(() -> focusSessionRuntime.pauseFromUserAction());
    }

    private void resumeFocusSession() {
        Task selected = findTask(selectedFocusTaskId);
        if (selected == null) {
            showFocusTaskPicker();
            return;
        }
        runFocusAction(() -> focusSessionRuntime.resumeFromUserAction(selected.id, selected.title));
    }

    private void finishFocusSession() {
        runFocusAction(() -> focusSessionRuntime.finishFromUserAction());
    }

    private void runFocusAction(FocusAction action) {
        if (focusActionInProgress) {
            showToast("The focus timer is saving. Please wait.");
            return;
        }
        if (!canEdit() || webMode || focusStorageUnavailable || focusSessionRuntime == null
                || storageExecutor == null) {
            showToast("Focus timer is unavailable until encrypted task storage is ready.");
            return;
        }
        focusActionInProgress = true;
        if (focusTimerPanel != null) focusTimerPanel.setActionPending(true);
        storageExecutor.execute(() -> {
            try {
                TaskFocusSessionCoordinator.Snapshot result = action.run();
                postActivityCallback(() -> {
                    focusActionInProgress = false;
                    if (focusTimerPanel != null) focusTimerPanel.setActionPending(false);
                    applyFocusSnapshot(result);
                    if (result != null && result.isRunning() && !result.notificationPublished) {
                        showToast("Focus is running and saved. Notifications are disabled, so the timer stays in Daymark.");
                    } else if (result != null && result.isFinished()) {
                        showToast("Focus session finished. The task remains open until you complete it.");
                    }
                });
            } catch (Exception failure) {
                Log.w("DaymarkFocus", "Focus action was not committed", failure);
                postActivityCallback(() -> {
                    focusActionInProgress = false;
                    if (focusTimerPanel != null) focusTimerPanel.setActionPending(false);
                    showToast("Focus timer could not be saved. Your task data is unchanged.");
                });
            }
        });
    }

    private void refreshFocusSessionAfterResume() {
        if (!storageReady || focusSessionRuntime == null || storageExecutor == null) return;
        List<Task> taskSnapshot = new ArrayList<>(tasks);
        storageExecutor.execute(() -> {
            try {
                TaskFocusSessionCoordinator.Snapshot refreshed =
                        focusSessionRuntime.reconcileTasks(taskSnapshot);
                postActivityCallback(() -> applyFocusSnapshot(refreshed));
            } catch (Exception failure) {
                Log.w("DaymarkFocus", "Focus session refresh failed safely", failure);
                postActivityCallback(() -> showToast("Focus session status could not be refreshed; task data is unchanged."));
            }
        });
    }

    private void applyFocusSnapshot(TaskFocusSessionCoordinator.Snapshot snapshot) {
        focusSnapshot = snapshot;
        if (snapshot != null && snapshot.timer != null) {
            selectedFocusTaskId = snapshot.timer.taskId();
        }
        Task selected = findTask(selectedFocusTaskId);
        if (selected == null) selectedFocusTaskId = null;
        renderFocusTimerPanel();
    }

    private void renderFocusTimerPanel() {
        if (focusTimerPanel == null) return;
        Task selected = findTask(selectedFocusTaskId);
        if (selected == null) selectedFocusTaskId = null;
        focusTimerPanel.setTaskLabel(selected == null ? "Choose a task" : selected.title);
        TaskFocusTimer timer = focusSnapshot == null ? null : focusSnapshot.timer;
        focusTimerPanel.render(timer, android.os.SystemClock.elapsedRealtime());
        // The "SESSION DATA" card used to sit on a static placeholder that never changed, so it
        // read as a broken widget. It now reports the session that is actually on screen.
        focusTimerPanel.setDailySummary(
                timer == null ? 0L : Math.max(0L, timer.elapsedMsAt(android.os.SystemClock.elapsedRealtime())),
                timer == null ? 0 : 1);
        if (timer != null && timer.isRunning() && activityResumed && !webMode) {
            scheduleFocusTimerTick();
        } else {
            stopFocusTimerTick();
        }
    }

    private void scheduleFocusTimerTick() {
        if (focusTimerTickScheduled || !activityResumed || webMode || focusSnapshot == null
                || !focusSnapshot.isRunning()) return;
        focusTimerTickScheduled = true;
        mainHandler.postDelayed(focusTimerTick, 1000L);
    }

    private void stopFocusTimerTick() {
        mainHandler.removeCallbacks(focusTimerTick);
        focusTimerTickScheduled = false;
    }

    private void tickFocusTimer() {
        focusTimerTickScheduled = false;
        if (!activityResumed || webMode || focusTimerPanel == null || focusSnapshot == null) return;
        TaskFocusTimer timer = focusSnapshot.timer;
        if (timer == null || !timer.isRunning()) {
            renderFocusTimerPanel();
            return;
        }
        long now = android.os.SystemClock.elapsedRealtime();
        focusTimerPanel.render(timer, now);
        if (timer.isCountdown() && timer.isExpiredAt(now)) {
            if (!focusExpiryRefreshPending && storageExecutor != null && focusSessionRuntime != null) {
                focusExpiryRefreshPending = true;
                List<Task> taskSnapshot = new ArrayList<>(tasks);
                storageExecutor.execute(() -> {
                    try {
                        TaskFocusSessionCoordinator.Snapshot finished =
                                focusSessionRuntime.reconcileTasks(taskSnapshot);
                        postActivityCallback(() -> {
                            focusExpiryRefreshPending = false;
                            applyFocusSnapshot(finished);
                        });
                    } catch (Exception failure) {
                        Log.w("DaymarkFocus", "Expired countdown could not be finalized yet", failure);
                        postActivityCallback(() -> {
                            focusExpiryRefreshPending = false;
                            showToast("Countdown reached zero. Reopen Daymark to reconcile its saved state.");
                        });
                    }
                });
            }
            return;
        }
        scheduleFocusTimerTick();
    }

    private void syncModeUi() {
        if (taskScreen == null || browserScreen == null || quickCaptureInput == null) return;
        syncBottomNavSelection();
        if (webMode) resetTaskChromeForModeSwitch();
        if (webMode && browserChromeHidden) setBrowserChromeHidden(false);
        // Web mode is a dedicated browser workspace. Hide the task composer/dashboard
        // instead of stacking Task + Web controls and wasting the viewport.
        // Web is a dedicated workspace: Task dashboard, Task/Web switcher, and app header
        // must not remain stacked above the browser.
        if (appTopBar != null) appTopBar.setVisibility(webMode ? View.GONE : View.VISIBLE);
        if (sharedComposer != null) sharedComposer.setVisibility(webMode ? View.GONE : View.VISIBLE);
        taskScreen.setVisibility(webMode ? View.GONE : View.VISIBLE);
        browserScreen.setVisibility(webMode ? View.VISIBLE : View.GONE);
        taskActions.setVisibility(webMode ? View.GONE : View.VISIBLE);
        webActions.setVisibility(View.GONE);
        pathButton.setVisibility(webMode ? View.GONE : View.VISIBLE);
        quickCaptureInput.setHint(webMode ? "Search or enter web address" : "Task title or quick note");
        quickCaptureInput.setContentDescription(webMode
                ? "Search the web or enter a web address. Browsing is ready; requests are sent only after you tap Go or a provider/site shortcut."
                : "What do you want to get done? Type a task");
        quickCaptureInput.setImeOptions(webMode ? EditorInfo.IME_ACTION_SEARCH : EditorInfo.IME_ACTION_DONE);
        // Bottom navigation is the sole Tasks/Web workspace switcher.
        if (undoBar != null) {
            if (webMode) undoBar.setVisibility(View.GONE);
            else if (pendingDeletedTask != null) undoBar.setVisibility(View.VISIBLE);
        }
        syncBrowserButtons();
    }

    private void setWebMode(boolean enabled) {
        if (webMode == enabled) {
            syncModeUi();
            return;
        }
        if (!webMode) {
            taskDraft = quickCaptureInput.getText() == null ? "" : quickCaptureInput.getText().toString();
        }
        // Switching workspaces must not destroy the browser session. Explicit tab
        // close/clear and Activity lifecycle paths own WebView disposal.

        webMode = enabled;
        quickCaptureInput.setText(enabled ? "" : taskDraft);
        quickCaptureInput.setError(null);
        if (enabled && browserStatus != null) {
            showBrowserStatus(browserNetworkPolicy.isOnlineEnabled()
                    ? "Online is enabled. No website opens until you tap Go or a site."
                    : "Website access is Offline. Turn Online on, then tap Go or a site.");
        }
        syncModeUi();
        animateModeTransition(enabled);
    }

    private void animateModeTransition(boolean enteringWeb) {
        WorkspaceMotion.animateWorkspaceSwitch(
                browserScreen, taskScreen, enteringWeb, dp(24), MOTION_ENTER);
    }

    private void setBrowserOnlineEnabled(boolean enabled) {
        if (browserNetworkPolicy.isOnlineEnabled() == enabled) return;
        browserNetworkPolicy.setOnlineEnabled(enabled);
        if (!enabled) BrowserWorkspaceController.enforceOffline(browserNetworkPolicy, browserTabs);
        if (enabled) {
            browserPreferences.edit().putBoolean(BROWSER_ONLINE_ENABLED_KEY, true)
                    .putBoolean(BROWSER_ONLINE_EXPLICIT_OPT_IN_KEY, true).apply();
            if (browserStatus != null) showBrowserStatus("Online access enabled. No website opens until you tap Go or a site.");
        } else {
            // Offline is the fail-closed default; remove both the Online choice and its consent marker.
            browserPreferences.edit().remove(BROWSER_ONLINE_ENABLED_KEY)
                    .remove(BROWSER_ONLINE_EXPLICIT_OPT_IN_KEY).apply();
            showBrowserHome();
            showBrowserOfflineStatus();
        }
        syncBrowserButtons();
        if (browserOnlineToggle != null) {
            browserOnlineToggle.setContentDescription(browserNetworkPolicy.isOnlineEnabled()
                    ? "Online browsing is enabled. Every search or site still requires a tap. Switch off to block Daymark page and resource loads; platform-managed Android System WebView Safe Browsing may make Google/Play Services checks separately."
                    : "Online browsing is off by default. Turn it on after reviewing the disclosure to allow Daymark page and resource loads, then tap Go or a site to send a request. The switch does not control platform-managed Android System WebView Safe Browsing, which may contact Google/Play Services for URL-hash or update checks.");
        }
    }

    private void confirmBrowserOnlineAccess() {
        confirmBrowserOnlineAccess(null);
    }

    private void confirmBrowserOnlineAccess(Runnable afterEnable) {
        new AlertDialog.Builder(this)
                .setTitle("Enable online browsing?")
                .setMessage("Online browsing sends a search query or requested URL, plus normal connection data such as your IP address and browser identification, to the selected provider/site; those services may log requests. Pages may contact their own or third-party endpoints, which may also be logged. Daymark's browser network policy controls page/resource loads only and does not control Android System WebView Safe Browsing, a separate platform-managed service that may contact Google/Play Services for threat-list updates or URL-hash-based checks; its provider is not selectable in Daymark, though its protection setting is available in Browser Settings. WebView M126+ may send a partial URL hash through a proxy for real-time checks; earlier versions use a local partial-hash database and may query a server on prefix match. This is not a claim that every full URL is sent; the method depends on WebView version and device settings. Daymark sends no task text and adds no app analytics; WebView diagnostic metrics are opted out. HTTP pages are allowed and labelled \"Not encrypted\"; HTTPS pages are encrypted. Enabling Online alone makes no page request; each search or site still requires a tap. This choice is saved on this device. Turning Online off stops and closes the active page.")
                .setNegativeButton("Stay offline", (dialog, which) -> showBrowserOfflineStatus())
                .setPositiveButton("Enable Online", (dialog, which) -> {
                    setBrowserOnlineEnabled(true);
                    if (browserOnlineToggle != null) {
                        suppressBrowserOnlineToggleListener = true;
                        browserOnlineToggle.setChecked(true);
                        suppressBrowserOnlineToggleListener = false;
                    }
                    if (afterEnable != null) afterEnable.run();
                })
                .setOnCancelListener(dialog -> showBrowserOfflineStatus())
                .show();
    }

    private boolean setBrowserSafeBrowsingEnabled(boolean enabled) {
        if (browserSettingsPolicy.isSafeBrowsingEnabled() == enabled) return true;
        boolean previous = browserSettingsPolicy.isSafeBrowsingEnabled();
        List<DaymarkWebView> tabsToUpdate = new ArrayList<>(browserTabs);
        if (browserWebView != null && !tabsToUpdate.contains(browserWebView)) {
            tabsToUpdate.add(browserWebView);
        }
        for (DaymarkWebView tab : tabsToUpdate) {
            try {
                tab.getSettings().setSafeBrowsingEnabled(enabled);
            } catch (RuntimeException updateFailed) {
                boolean rollbackComplete = true;
                for (DaymarkWebView rollback : tabsToUpdate) {
                    try {
                        rollback.getSettings().setSafeBrowsingEnabled(previous);
                    } catch (RuntimeException rollbackFailed) {
                        rollbackComplete = false;
                    }
                }
                showToast(rollbackComplete
                        ? "Safe Browsing could not be changed. The previous setting remains active."
                        : "Safe Browsing update failed and a tab could not be restored. Close and reopen that tab.");
                return false;
            }
        }
        browserSettingsPolicy.setSafeBrowsingEnabled(enabled);
        browserPreferences.edit().putBoolean(SAFE_BROWSING_ENABLED_KEY, enabled).apply();
        return true;
    }

    private boolean setBrowserImagesBlocked(boolean enabled) {
        if (browserImagesBlocked == enabled) return true;
        boolean previous = browserImagesBlocked;
        for (DaymarkWebView tab : browserTabs) {
            try {
                tab.getSettings().setBlockNetworkImage(enabled);
            } catch (RuntimeException applyFailed) {
                boolean rollbackComplete = true;
                for (DaymarkWebView rollback : browserTabs) {
                    try { rollback.getSettings().setBlockNetworkImage(previous); }
                    catch (RuntimeException rollbackFailed) { rollbackComplete = false; }
                }
                showToast(rollbackComplete
                        ? "Image setting could not be applied. The previous preference remains active."
                        : "Image setting failed and a tab could not be restored. Close and reopen that tab.");
                return false;
            }
        }
        browserImagesBlocked = enabled;
        browserPreferences.edit().putBoolean(BROWSER_BLOCK_IMAGES_KEY, enabled).apply();
        showToast(enabled
                ? "Network images blocked. Reload the current page to apply it to images already loaded."
                : "Network images allowed again. Previously blocked images may load automatically.");
        return true;
    }

    private void showBrowserSettingsDialog() {
        TextView explanation = text(
                "Safe Browsing helps protect against known harmful pages. Its platform-managed provider is not selectable in Daymark and may contact Google/Play Services for version/device-dependent threat-list updates or URL-hash checks. The image option blocks network image resources; it does not block all ads or tracking. Page/resource requests remain governed by Daymark's browser policy; HTTP and HTTPS pages both open and HTTP pages are labelled \"Not encrypted\".",
                14, palette.text, Typeface.NORMAL);
        explanation.setLineSpacing(dp(3), 1f);
        explanation.setPadding(dp(16), dp(8), dp(16), dp(8));

        CheckBox imagesToggle = new CheckBox(this);
        imagesToggle.setText("Block network images (save data)");
        imagesToggle.setMinHeight(dp(48));
        imagesToggle.setChecked(browserImagesBlocked);
        imagesToggle.setContentDescription(browserImagesBlocked
                ? "Network images are blocked for page loads. Turn off to allow images."
                : "Network images are allowed. Turn on to block network image resources.");

        CheckBox safeBrowsingToggle = new CheckBox(this);
        safeBrowsingToggle.setText("Safe Browsing (recommended)");
        safeBrowsingToggle.setMinHeight(dp(48));
        safeBrowsingToggle.setChecked(browserSettingsPolicy.isSafeBrowsingEnabled());
        safeBrowsingToggle.setContentDescription(browserSettingsPolicy.isSafeBrowsingEnabled()
                ? "Safe Browsing is enabled. Turn it off only after reviewing the protection warning."
                : "Safe Browsing is disabled. Turn it on to restore protection against known harmful pages.");

        CheckBox desktopDefaultToggle = new CheckBox(this);
        desktopDefaultToggle.setText("Request desktop site by default");
        desktopDefaultToggle.setMinHeight(dp(48));
        desktopDefaultToggle.setChecked(browserDesktopDefault);
        desktopDefaultToggle.setContentDescription(browserDesktopDefault
                ? "New browser tabs request desktop sites. Turn off for mobile sites."
                : "New browser tabs request mobile sites. Turn on to request desktop sites by default.");

        CheckBox searchFiltersToggle = new CheckBox(this);
        searchFiltersToggle.setText("Search filters row (Images, Videos, News, Maps)");
        searchFiltersToggle.setMinHeight(dp(48));
        searchFiltersToggle.setChecked(searchFiltersEnabled);
        searchFiltersToggle.setContentDescription(searchFiltersEnabled
                ? "Search filters row is on. Filter chips appear above web search results when a search is open."
                : "Search filters row is off. Turn on to show Images, Videos, News, and Maps chips above web search results.");
        searchFiltersToggle.setOnCheckedChangeListener((button, enabled) -> {
            if (!setSearchFiltersEnabled(enabled)) {
                button.setChecked(searchFiltersEnabled);
            }
            button.setContentDescription(searchFiltersEnabled
                    ? "Search filters row is on. Filter chips appear above web search results when a search is open."
                    : "Search filters row is off. Turn on to show Images, Videos, News, and Maps chips above web search results.");
        });

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.addView(explanation);
        // Browser settings owns every browser control (docs/TASK_BROWSER_PAGE_GAPS.md §2):
        // engine default, site history, extensions, images, and Safe Browsing in one place.
        addSettingsRow(content, "Default search engine",
                searchEngine.label + " · used for address-bar searches",
                () -> showSearchProviderPicker());
        addSettingsRow(content, "Site history",
                "Saved web origins · reopen, or clear history and site data",
                () -> showBrowserHistoryDialog());
        addSettingsRow(content, "Bookmarks",
                "Saved web origins · reopen or clear bookmarks",
                () -> showBrowserBookmarksDialog());
        addSettingsRow(content, "Extensions",
                "Manage page scripts and matching sites",
                () -> showBrowserExtensionsManager());
        content.addView(imagesToggle, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        content.addView(safeBrowsingToggle, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        content.addView(desktopDefaultToggle, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        content.addView(searchFiltersToggle, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        AlertDialog settingsDialog = new AlertDialog.Builder(this)
                .setTitle("Browser Settings")
                .setView(content)
                .setNeutralButton("Clear site data", null)
                .setPositiveButton("Done", null)
                .create();
        settingsDialog.setOnShowListener(ignored -> settingsDialog.getButton(AlertDialog.BUTTON_NEUTRAL)
                .setOnClickListener(view -> {
                    settingsDialog.dismiss();
                    new AlertDialog.Builder(this)
                            .setTitle("Clear site data?")
                            .setMessage("This clears Daymark's site history, WebView cache, cookies, storage, form data, and current page history. This action also closes all open Daymark browser tabs and returns to browser home. It can sign you out of websites opened in Daymark. Android Autofill and password-manager data are not changed.")
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Clear", (d, w) -> clearBrowserData())
                            .show();
                }));

        imagesToggle.setOnCheckedChangeListener((button, enabled) -> {
            if (!setBrowserImagesBlocked(enabled)) {
                button.setChecked(browserImagesBlocked);
            }
            button.setContentDescription(browserImagesBlocked
                    ? "Network images are blocked for page loads. Turn off to allow images."
                    : "Network images are allowed. Turn on to block network image resources.");
        });

        safeBrowsingToggle.setOnCheckedChangeListener((button, enabled) -> {
            if (suppressSafeBrowsingToggleListener) return;
            if (enabled) {
                if (!setBrowserSafeBrowsingEnabled(true)) {
                    suppressSafeBrowsingToggleListener = true;
                    button.setChecked(false);
                    suppressSafeBrowsingToggleListener = false;
                    button.setContentDescription("Safe Browsing remains disabled because the setting could not be applied.");
                } else {
                    button.setContentDescription("Safe Browsing is enabled. Turn it off only after reviewing the protection warning.");
                }
                return;
            }

            suppressSafeBrowsingToggleListener = true;
            button.setChecked(true);
            suppressSafeBrowsingToggleListener = false;
            new AlertDialog.Builder(this)
                    .setTitle("Disable Safe Browsing?")
                    .setMessage("Turning this off reduces protection. Known harmful or deceptive sites may no longer be blocked or warned about in Daymark's WebView. The choice is saved on this device and applied to the current and future Daymark WebViews. This does not guarantee zero platform network activity; Android/Google/Play Services may have independent behavior. Daymark's Online setting continues to control page/resource loads separately.")
                    .setNegativeButton("Keep Safe Browsing", null)
                    .setPositiveButton("Disable Safe Browsing", (warning, choice) -> {
                        if (setBrowserSafeBrowsingEnabled(false)) {
                            suppressSafeBrowsingToggleListener = true;
                            button.setChecked(false);
                            suppressSafeBrowsingToggleListener = false;
                            button.setContentDescription("Safe Browsing is disabled. Turn it on to restore protection against known harmful pages.");
                        }
                    })
                    .show();
        });

        desktopDefaultToggle.setOnCheckedChangeListener((button, enabled) -> {
            browserDesktopDefault = enabled;
            browserPreferences.edit().putBoolean(BROWSER_DESKTOP_DEFAULT_KEY, enabled).apply();
            button.setContentDescription(enabled
                    ? "New browser tabs request desktop sites. Turn off for mobile sites."
                    : "New browser tabs request mobile sites. Turn on to request desktop sites by default.");
        });
        settingsDialog.show();
    }

    private void renderFilters(LocalDate today) {
        // One pass over the tasks instead of one pass per filter. The row used to re-count every
        // filter with its own loop and parse each task's due date again for every filter, so a
        // single render parsed up to twelve date strings per task on the UI thread. render() is
        // called from dozens of places, so this was the app's hottest path.
        int[] counts = new int[filterKeys.size()];
        String todayIso = today.toString();
        for (Task task : tasks) {
            LocalDate due = task.dueDate == null ? null : LocalDate.parse(task.dueDate);
            for (int index = 0; index < filterKeys.size(); index++) {
                String key = filterKeys.get(index);
                if (TaskLogic.FILTER_ALL.equals(key)
                        || (TaskLogic.FILTER_TODAY.equals(key) && todayIso.equals(task.dueDate))
                        || (TaskLogic.FILTER_UPCOMING.equals(key) && due != null
                            && due.isAfter(today))
                        || (TaskLogic.FILTER_OVERDUE.equals(key) && !task.completed && due != null
                            && due.isBefore(today))
                        || (TaskLogic.FILTER_NO_DATE.equals(key) && task.dueDate == null)
                        || (TaskLogic.FILTER_COMPLETED.equals(key) && task.completed)) counts[index]++;
            }
        }
        for (int index = 0; index < filterKeys.size(); index++) {
            String key = filterKeys.get(index);
            Button button = filterButtons.get(index);
            int count = counts[index];
            String label;
            if (TaskLogic.FILTER_ALL.equals(key)) label = "All";
            else if (TaskLogic.FILTER_TODAY.equals(key)) label = "Today";
            else if (TaskLogic.FILTER_UPCOMING.equals(key)) label = "Upcoming";
            else if (TaskLogic.FILTER_OVERDUE.equals(key)) label = "Overdue";
            else if (TaskLogic.FILTER_NO_DATE.equals(key)) label = "No date";
            else label = "Completed";
            setControlEnabled(button, !storageLoading && !storageLoadFailed);
            button.setText(label + "  " + (storageLoading || storageLoadFailed ? "—" : count));
            boolean selected = key.equals(activeFilter);
            styleFilterChip(button, selected);
            button.setContentDescription(storageLoading
                    ? label + ", waiting for saved tasks to open"
                    : storageLoadFailed
                    ? label + ", unavailable because saved task data could not be opened"
                    : label + ", " + count + " tasks" + (selected ? ", selected" : ""));
        }
    }

    /**
     * Chips for the tags actually present in the store, so a filter never points at a tag no task
     * carries. Selecting one narrows the list to that exact tag; the chip row stays out of the way
     * in the compact layout and whenever there is nothing to filter.
     */
    private void renderTagFilters() {
        if (tagFilterRow == null || tagFilterScroll == null) return;
        List<String> tags = TaskLogic.availableTags(tasks);
        if (!activeTag.isEmpty() && !tags.contains(activeTag)) activeTag = "";
        boolean show = powerMode && !webMode && !storageLoading && !storageLoadFailed
                && !tags.isEmpty();
        tagFilterScroll.setVisibility(show ? View.VISIBLE : View.GONE);
        if (!show) {
            if (tagFilterRow.getChildCount() > 0) tagFilterRow.removeAllViews();
            renderedTagFilterSignature = null;
            return;
        }
        // The row used to be torn down and re-inflated on every render, including the renders
        // that followed a task edit with nothing to do with tags. It is rebuilt only when the
        // tags or the selection actually change.
        String signature = activeTag + "|" + String.join(",", tags);
        if (signature.equals(renderedTagFilterSignature)) return;
        renderedTagFilterSignature = signature;
        tagFilterRow.removeAllViews();
        for (String tag : tags) {
            boolean selected = tag.equals(activeTag);
            Button chip = tagChip(tag, selected);
        applyPressFeedback(chip);
            chip.setOnClickListener(view -> {
                activeTag = selected ? "" : tag;
                render();
            });
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(48));
            params.rightMargin = dp(6);
            tagFilterRow.addView(chip, params);
        }
    }

    /**
     * The single chip look shared by the filter row and the tag row.
     *
     * <p>They used to be built separately: the filter chips were 48dp tall with 12sp labels and
     * a flat background, the tag chips 44dp tall with 11sp labels and a press background. Two rows
     * of pills one screen apart looked like two different controls, and only one of them
     * acknowledged a touch. Both rows now share this look, so a chip always looks the same and
     * always reacts to a finger.
     */
    private void styleFilterChip(Button chip, boolean selected) {
        if (chip == null) return;
        chip.setTextSize(12 * textScale);
        chip.setMinHeight(dp(48));
        chip.setMinimumHeight(dp(48));
        chip.setMinimumWidth(dp(44));
        chip.setPadding(dp(12), 0, dp(12), 0);
        chip.setTextColor(selected ? palette.accent : palette.muted);
        chip.setBackground(pressable(selected ? palette.accentSoft : palette.surface,
                20, selected ? palette.accent : palette.line,
                selected ? palette.accent : palette.muted));
    }

    private Button tagChip(String tag, boolean selected) {
        Button chip = new Button(this);
        chip.setAllCaps(false);
        chip.setText("#" + tag);
        styleFilterChip(chip, selected);
        chip.setContentDescription(selected
                ? "Tag " + tag + ", selected. Filtering the list to this tag."
                : "Filter the list by tag " + tag);
        return chip;
    }

    /** Splits a comma-separated editor tags field; normalization happens in TaskLogic. */
    private List<String> parseEditorTags(String raw) {
        List<String> tags = new ArrayList<>();
        for (String part : raw.split(",")) {
            String tag = part.trim();
            if (!tag.isEmpty()) tags.add(tag);
        }
        return tags;
    }

    private SmartTaskDraft parseSmartTaskDraft(String raw) {
        NaturalLanguageTaskParse.Result parsed =
                NaturalLanguageTaskParse.parse(raw, LocalDate.now());
        return new SmartTaskDraft(parsed.title, parsed.dueDate, parsed.dueTime,
                parsed.priority, parsed.tags);
    }

    private String dueLabelForDate(String date) {
        if (date == null) return "no due date";
        LocalDate due = LocalDate.parse(date);
        if (due.equals(LocalDate.now())) return "due today";
        if (due.equals(LocalDate.now().plusDays(1))) return "due tomorrow";
        return "due " + TaskLogic.formatDate(due);
    }

    private static final class SmartTaskDraft {
        final String title;
        final String dueDate;
        final String dueTime;
        final String priority;
        final List<String> tags;
        SmartTaskDraft(String title, String dueDate, String dueTime, String priority, List<String> tags) {
            this.title = title;
            this.dueDate = dueDate;
            this.dueTime = dueTime;
            this.priority = priority;
            this.tags = tags;
        }
    }

    private int renderTaskList() {
        return renderTaskList(LocalDate.now());
    }

    /** Renders once and returns the same result count for the task-count label. */
    private int renderTaskList(LocalDate today) {
        if (storageLoading || storageLoadFailed) {
            taskListRenderGate.invalidate();
            taskList.removeAllViews();
            if (storageLoading) {
                emptyTitle.setText("Opening saved tasks");
                emptyCopy.setText("Checking encrypted storage on this device…");
            } else {
                emptyTitle.setText("Saved tasks unavailable");
                emptyCopy.setText(storageFailureDetails == null
                        ? "Saved task data could not be opened. Editing is paused; do not clear app data or reinstall."
                        : storageFailureDetails);
            }
            emptyStateView.setVisibility(View.VISIBLE);
            return 0; // The count label independently displays Loading or Unavailable.
        }
        String selectedFilter = powerMode ? activeFilter : TaskLogic.FILTER_ALL;
        String selectedQuery = powerMode ? searchQuery : "";
        String selectedTag = powerMode ? activeTag : "";
        List<Task> visible = TaskLogic.filter(tasks, selectedFilter, selectedQuery, selectedTag, today);
        if (!taskListRenderGate.shouldRebuild(selectedFilter, selectedQuery, selectedTag,
                visible, storageSaveFailed)) {
            return visible.size();
        }
        taskList.removeAllViews();
        TasksHomeLayoutPolicy.Layout homeLayout =
                TasksHomeLayoutPolicy.forWidthDp(getResources().getConfiguration().screenWidthDp);
        if (homeLayout.columns == 1) {
            for (Task task : visible) {
                taskList.addView(buildTaskRow(task), bottomMargin(dp(8)));
            }
        } else {
            LinearLayout row = null;
            for (int index = 0; index < visible.size(); index++) {
                if (index % homeLayout.columns == 0) {
                    row = new LinearLayout(this);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    row.setGravity(Gravity.TOP);
                    taskList.addView(row, bottomMargin(dp(homeLayout.rowGapDp)));
                }
                LinearLayout.LayoutParams itemParams = new LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                if (index % homeLayout.columns == 0) {
                    itemParams.setMargins(0, 0, dp(homeLayout.columnGapDp), 0);
                }
                row.addView(buildTaskRow(visible.get(index)), itemParams);
                if (index % homeLayout.columns == homeLayout.columns - 1) row = null;
            }
            if (row != null) {
                View spacer = new View(this);
                row.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));
            }
        }
        boolean showEmpty = visible.isEmpty();
        emptyStateView.setVisibility(showEmpty ? View.VISIBLE : View.GONE);
        if (showEmpty) {
            boolean narrowed = !selectedQuery.trim().isEmpty() || !selectedTag.isEmpty()
                    || (powerMode && !TaskLogic.FILTER_ALL.equals(selectedFilter));
            emptyClearButton.setVisibility(narrowed ? View.VISIBLE : View.GONE);
            if (storageSaveFailed) {
                emptyTitle.setText("Change not saved");
                emptyCopy.setText("The visible change is unsaved. Your last saved data remains on this device; editing is paused.");
            } else if (!selectedQuery.trim().isEmpty()) {
                emptyTitle.setText("No matching tasks");
                emptyCopy.setText("Try another search or clear the field above.");
            } else if (!selectedTag.isEmpty()) {
                emptyTitle.setText("No tasks tagged #" + selectedTag);
                emptyCopy.setText("Tap the selected tag chip again to show every task.");
            } else if (TaskLogic.FILTER_COMPLETED.equals(selectedFilter)) {
                emptyTitle.setText("No tasks done yet");
                emptyCopy.setText("Tasks you finish will appear here.");
            } else if (tasks.isEmpty()) {
                emptyTitle.setText("Your list is empty");
                emptyCopy.setText("Type a task above to get started.");
            } else if (TaskLogic.FILTER_TODAY.equals(selectedFilter)) {
                emptyTitle.setText("Nothing due today");
                emptyCopy.setText("Try another filter or add a task.");
            } else if (TaskLogic.FILTER_UPCOMING.equals(selectedFilter)) {
                emptyTitle.setText("Nothing coming up");
                emptyCopy.setText("Add a due date to plan ahead.");
            } else {
                emptyTitle.setText("No open tasks");
                emptyCopy.setText("Add a task above when you are ready.");
            }
        } else {
            emptyClearButton.setVisibility(View.GONE);
        }
        return visible.size();
    }

    private void renderTaskCount(int visible) {
        if (storageLoading) {
            taskCount.setText("Loading");
            searchClear.setVisibility(View.GONE);
            return;
        }
        if (storageLoadFailed) {
            taskCount.setText("Unavailable");
            searchClear.setVisibility(View.GONE);
            return;
        }
        String selectedQuery = powerMode ? searchQuery : "";
        String selectedTag = powerMode ? activeTag : "";
        boolean narrowed = !selectedQuery.trim().isEmpty() || !selectedTag.isEmpty();
        taskCount.setText(narrowed
                ? visible + (visible == 1 ? " match" : " matches")
                : visible + (visible == 1 ? " task" : " tasks"));
        searchClear.setVisibility(searchQuery.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void appendSmartToken(String token) {
        if (webMode || quickCaptureInput == null) return;
        String current = quickCaptureInput.getText() == null ? "" : quickCaptureInput.getText().toString().trim();
        String next = (current + token).trim().replaceAll("\\s{2,}", " ");
        quickCaptureInput.setText(next);
        quickCaptureInput.setSelection(next.length());
        quickCaptureInput.requestFocus();
    }

    private void addQuickTask() {
        if (webMode || !canEdit()) return;
        String rawTitle = quickCaptureInput.getText() == null ? "" : quickCaptureInput.getText().toString().trim();
        if (rawTitle.isEmpty()) {
            quickCaptureInput.setError("Type a task first");
            captureFeedback.setText("Type a task in the box above, or choose Add with a date or priority.");
            quickCaptureInput.requestFocus();
            haptic(quickCaptureInput, HapticFeedbackConstants.REJECT);
            return;
        }
        SmartTaskDraft draft = parseSmartTaskDraft(rawTitle);
        String title = draft.title;
        if (title.isEmpty()) {
            quickCaptureInput.setError("Type a task first");
            captureFeedback.setText("Type a task in the box above, or choose Add with a date or priority.");
            quickCaptureInput.requestFocus();
            haptic(quickCaptureInput, HapticFeedbackConstants.REJECT);
            return;
        }
        try {
            tasks.add(TaskLogic.create(title, draft.dueDate, draft.priority, "", draft.dueTime, null, null, null, draft.tags));
            quickCaptureInput.setText("");
            quickCaptureInput.setError(null);
            captureFeedback.setText("Task added" + (draft.dueDate == null ? "" : " with " + dueLabelForDate(draft.dueDate)) + " and " + draft.priority + " priority. Tap Edit for more options.");
            haptic(quickCaptureInput, HapticFeedbackConstants.CONFIRM);
            render();
            saveTasksAsync();
            showToast("Task added.");
        } catch (IllegalArgumentException exception) {
            quickCaptureInput.setError(exception.getMessage());
        }
    }

    private void renderSuggestions(LocalDate today) {
        if (suggestionList == null) return;
        if (storageLoading) {
            suggestionList.removeAllViews();
            TextView loading = text("Checking saved tasks…", 12, palette.muted, Typeface.NORMAL);
            suggestionList.addView(loading);
            renderedSuggestionSignature = null;
            return;
        }
        if (storageLoadFailed) {
            suggestionList.removeAllViews();
            TextView unavailable = text("Suggestions are unavailable until saved tasks can be opened.",
                    12, palette.muted, Typeface.NORMAL);
            suggestionList.addView(unavailable);
            renderedSuggestionSignature = null;
            return;
        }
        List<TaskLogic.Suggestion> suggestions = TaskLogic.suggestions(tasks, today);
        // The list used to be torn down and re-inflated on every render. It is rebuilt only when
        // the suggestions themselves change, so a task edit that does not touch them costs
        // nothing.
        StringBuilder signature = new StringBuilder();
        for (TaskLogic.Suggestion suggestion : suggestions) {
            signature.append(suggestion.task.id).append(':')
                    .append(suggestion.task.title).append(':')
                    .append(suggestion.reason).append(';');
        }
        if (signature.toString().equals(renderedSuggestionSignature)) return;
        renderedSuggestionSignature = signature.toString();
        suggestionList.removeAllViews();
        if (suggestions.isEmpty()) {
            TextView empty = text("Your open-task suggestions will appear here after you add a task.",
                    12, palette.muted, Typeface.NORMAL);
            suggestionList.addView(empty);
            return;
        }
        for (int index = 0; index < suggestions.size(); index++) {
            TaskLogic.Suggestion suggestion = suggestions.get(index);
            LinearLayout item = new LinearLayout(this);
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(dp(10), dp(9), dp(10), dp(9));
            item.setBackground(shape(palette.surface, 14, palette.line));
            TextView number = text(String.valueOf(index + 1), 11, palette.accent, Typeface.BOLD);
            number.setGravity(Gravity.CENTER);
            number.setBackground(shape(palette.accentSoft, 12, palette.accentSoft));
            item.addView(number, new LinearLayout.LayoutParams(dp(27), dp(27)));
            LinearLayout copy = new LinearLayout(this);
            copy.setOrientation(LinearLayout.VERTICAL);
            copy.setPadding(dp(9), 0, 0, 0);
            TextView taskTitle = text(suggestion.task.title, 13, palette.text, Typeface.BOLD);
            TextView reason = text(suggestion.reason, 12, palette.muted, Typeface.NORMAL);
            copy.addView(taskTitle);
            copy.addView(reason, topMargin(dp(2)));
            item.addView(copy, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            suggestionList.addView(item, bottomMargin(dp(6)));
        }
    }

    private View buildTaskRow(Task task) {
        SwipeTaskRow row = new SwipeTaskRow(this, direction -> {
            Task current = findTask(task.id);
            if (current == null || !canEdit()) return;
            if (direction > 0) {
                replaceTask(TaskLogic.toggleCompleted(current));
                render();
                saveTasksAsync();
                showToast(current.completed ? "Task reopened." : "Task completed.");
            } else {
                showTaskActions(current);
            }
        });
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(6), dp(7), dp(6), dp(7));
        row.setBackground(pressable(palette.surface, 20, palette.line,
                palette.text, palette.muted, palette.warning, palette.danger));
        row.setElevation(dp(1));
        row.setContentDescription("Task: " + task.title
                + ". Activate to open task actions. Swipe right to toggle completion; swipe left for task actions.");
        row.setOnClickListener(view -> {
            if (!canEdit()) {
                showToast("Task actions are temporarily unavailable while Daymark finishes the current operation.");
                return;
            }
            Task current = findTask(task.id);
            if (current == null) {
                showToast("This task is no longer available.");
                return;
            }
            showTaskActions(current);
        });

        CheckBox checkBox = new CheckBox(this);
        checkBox.setButtonTintList(ColorStateList.valueOf(task.completed ? palette.accent : palette.muted));
        checkBox.setChecked(task.completed);
        checkBox.setContentDescription(task.completed
                ? "Mark “" + task.title + "” as not done"
                : "Mark “" + task.title + "” as done");
        setControlEnabled(checkBox, canEdit());
        checkBox.setMinimumWidth(dp(48));
        checkBox.setMinimumHeight(dp(48));
        row.addView(checkBox, new LinearLayout.LayoutParams(dp(48), dp(48)));

        LinearLayout copy = new LinearLayout(this);
        copy.setOrientation(LinearLayout.VERTICAL);
        copy.setPadding(dp(4), dp(1), dp(4), dp(1));
        TextView title = text(task.title, 14, task.completed ? palette.muted : palette.text, Typeface.BOLD);
        title.setMaxLines(3);
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        title.setLineSpacing(dp(1), 1.0f);
        title.setContentDescription("Task name: " + task.title);
        if (task.completed) title.setPaintFlags(title.getPaintFlags() | Paint.STRIKE_THRU_TEXT_FLAG);
        copy.addView(title, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        String tagSummary = task.tags.isEmpty() ? "" : "  ·  #" + String.join(" #", task.tags);
        TextView details = text(dueLabel(task) + "  ·  " + task.priority.toUpperCase(Locale.ROOT) + tagSummary,
                11, dueColor(task), Typeface.NORMAL);
        details.setMaxLines(2);
        details.setEllipsize(android.text.TextUtils.TruncateAt.END);
        copy.addView(details, topMargin(dp(3)));

        LinearLayout chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        // Keep the task list visually quiet: an empty Files chip communicates no state and
        // consumes a full line of horizontal space. Attachment management remains available
        // from the row's overflow actions, so hiding this zero-count shortcut removes no feature.
        if (!task.attachments.isEmpty()) {
            Button attachments = compactButton("Files " + task.attachments.size(), false);
            attachments.setContentDescription("Manage " + task.attachments.size()
                    + " attachments for task: " + task.title);
            setControlEnabled(attachments, canEdit());
            attachments.setOnClickListener(view -> showAttachmentManager(task));
            attachments.setPadding(dp(8), 0, dp(8), 0);
            chips.addView(attachments, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        if (!task.subtasks.isEmpty()) {
            int doneCount = TaskLogic.completedSubtaskCount(task);
            Button subtasksChip = compactButton("Checklist " + doneCount + "/" + task.subtasks.size(), false);
            subtasksChip.setContentDescription("Checklist for task: " + task.title
                    + ". " + doneCount + " of " + task.subtasks.size() + " done. Open to update.");
            setControlEnabled(subtasksChip, canEdit());
            subtasksChip.setPadding(dp(8), 0, dp(8), 0);
            subtasksChip.setOnClickListener(view -> showSubtasksDialog(task));
            chips.addView(subtasksChip, taskChipMargin());
        }
        if (!task.notes.isEmpty()) {
            Button notes = compactButton("Note", false);
            notes.setContentDescription("Show the note for task: " + task.title);
            notes.setOnClickListener(view -> showNotesDialog(task));
            chips.addView(notes, taskChipMargin());
        }
        String reminder = reminderLabel(task);
        if (reminder != null && !task.completed) {
            // The reminder is shown for information only: this row has no reminder action, so a
            // button-styled chip that could never be tapped read as a control that was broken.
            // It is a plain label now, and it says what it is for screen readers.
            TextView reminderChip = text(reminder, 11 * textScale, palette.muted, Typeface.NORMAL);
            reminderChip.setGravity(Gravity.CENTER);
            reminderChip.setMinHeight(dp(48));
            reminderChip.setMinimumHeight(dp(48));
            reminderChip.setPadding(dp(8), 0, dp(8), 0);
            reminderChip.setBackground(shape(palette.surfaceAlt, 9, palette.line));
            reminderChip.setContentDescription("Reminder " + reminder + " for task: " + task.title);
            chips.addView(reminderChip, taskChipMargin());
        }
        // Do not reserve a metadata row when the task has no files, checklist, note or
        // reminder. This keeps plain tasks compact without removing any row action.
        if (chips.getChildCount() > 0) {
            HorizontalScrollView chipsScroll = new HorizontalScrollView(this);
            chipsScroll.setHorizontalScrollBarEnabled(false);
            chipsScroll.setFillViewport(false);
            chipsScroll.addView(chips, new HorizontalScrollView.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            copy.addView(chipsScroll, topMargin(dp(3)));
        }
        row.addView(copy, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button more = compactButton("⋮", false);
        more.setTextSize(20 * textScale);
        more.setMinWidth(dp(48));
        more.setMinimumWidth(dp(48));
        more.setMinHeight(dp(48));
        more.setMinimumHeight(dp(48));
        more.setPadding(0, 0, 0, 0);
        more.setContentDescription("Task actions for: " + task.title);
        setControlEnabled(more, canEdit());
        more.setOnClickListener(view -> showTaskActions(task));
        row.addView(more, new LinearLayout.LayoutParams(dp(48), ViewGroup.LayoutParams.WRAP_CONTENT));

        checkBox.setOnCheckedChangeListener((button, checked) -> {
            if (!canEdit() || checked == task.completed) return;
            hapticToggle(button, checked);
            replaceTask(TaskLogic.toggleCompleted(task));
            render();
            saveTasksAsync();
        });
        return row;
    }

    private final class SwipeTaskRow extends LinearLayout {
        private final java.util.function.IntConsumer listener;
        private float downX;
        private float downY;
        private boolean horizontalSwipe;
        private boolean consumedSwipe;

        SwipeTaskRow(Context context, java.util.function.IntConsumer listener) {
            super(context);
            this.listener = listener;
            setClickable(true);
            setFocusable(true);
        }

        @Override public boolean onInterceptTouchEvent(android.view.MotionEvent event) {
            if (event.getAction() == android.view.MotionEvent.ACTION_DOWN) {
                downX = event.getX();
                downY = event.getY();
                horizontalSwipe = false;
                consumedSwipe = false;
                return false;
            }
            if (event.getAction() == android.view.MotionEvent.ACTION_MOVE) {
                float dx = event.getX() - downX;
                float dy = event.getY() - downY;
                if (Math.abs(dx) > dp(48) && Math.abs(dx) > Math.abs(dy) * 1.35f) {
                    horizontalSwipe = true;
                    return true;
                }
            }
            return false;
        }

        @Override public boolean onTouchEvent(android.view.MotionEvent event) {
            // This row owns its gesture instead of delegating to View's default touch handling,
            // so the pressed state has to be driven explicitly. Without these two calls the row
            // never enters its press drawable and the background feedback is dead on touch.
            if (event.getAction() == android.view.MotionEvent.ACTION_DOWN) setPressed(true);
            else if (event.getAction() == android.view.MotionEvent.ACTION_UP
                    || event.getAction() == android.view.MotionEvent.ACTION_CANCEL) {
                setPressed(false);
            }
            if (event.getAction() == android.view.MotionEvent.ACTION_UP && horizontalSwipe && !consumedSwipe) {
                float dx = event.getX() - downX;
                if (Math.abs(dx) > dp(48)) {
                    consumedSwipe = true;
                    if (listener != null && canEdit()) {
                        haptic(this, HapticFeedbackConstants.CONFIRM);
                        listener.accept(dx > 0 ? 1 : -1);
                    } else if (listener != null) {
                        // A swipe that cannot be stored has to say so. Without this the row snaps
                        // back with no explanation while the encrypted task store is unavailable.
                        haptic(this, HapticFeedbackConstants.REJECT);
                    }
                }
                return true;
            }
            if (event.getAction() == android.view.MotionEvent.ACTION_UP
                    && !horizontalSwipe && !consumedSwipe) {
                performClick();
                return true;
            }
            if (event.getAction() == android.view.MotionEvent.ACTION_CANCEL) {
                horizontalSwipe = false;
                return true;
            }
            return true;
        }

        @Override public boolean performClick() {
            super.performClick();
            return true;
        }
    }

    /**
     * Everything that can move a reminder alarm, in one comparable string.
     *
     * <p>Every save and every return to the foreground used to cancel and re-create one
     * AlarmManager alarm per task with a reminder, so completing a single task re-armed every
     * alarm in the app and each resume did the same. That is alarm churn and extra wakeups for
     * a change that almost never touches a reminder.
     */
    private String reminderScheduleFingerprint() {
        StringBuilder fingerprint = new StringBuilder();
        for (Task task : tasks) {
            fingerprint.append(task.id).append('|')
                    .append(task.completed).append('|')
                    .append(task.dueDate).append('|')
                    .append(task.dueTime).append('|')
                    .append(task.reminderLeadMinutes).append('|')
                    .append(task.repeatRule).append('|')
                    .append(task.reminderShownFire).append('|')
                    .append(TaskReminderScheduler.snoozeRecord(this, task.id)).append(';');
        }
        return fingerprint.toString();
    }

    private void rescheduleTaskReminders() {
        String fingerprint = reminderScheduleFingerprint();
        if (fingerprint.equals(lastReminderScheduleFingerprint)) return;
        try {
            TaskReminderScheduler.rescheduleAll(this, tasks);
            lastReminderScheduleFingerprint = fingerprint;
        } catch (RuntimeException schedulingFailed) {
            // A failed schedule must be retried, so the fingerprint is not kept.
            lastReminderScheduleFingerprint = null;
            Log.w("DaymarkReminder", "Reminder alarms could not be rescheduled; they retry on the next save or app open.", schedulingFailed);
        }
    }

    private void advanceRepeatingTasksWithoutReminders() {
        ZoneId zone = ZoneId.systemDefault();
        Instant now = Instant.now();
        boolean changed = false;
        for (Task task : tasks) {
            if (task.completed || task.repeatRule == null || task.reminderLeadMinutes != null || task.dueDate == null) continue;
            Task advanced = TaskLogic.advanceRepeat(task, zone, now);
            if (advanced != task) {
                replaceTask(advanced);
                changed = true;
            }
        }
        if (changed) {
            render();
            saveTasksAsync();
        }
    }

    private void checkDueReminders() {
        if (!storageReady || webMode) return;
        rescheduleTaskReminders();
        advanceRepeatingTasksWithoutReminders();
        Instant now = Instant.now();
        ZoneId zone = ZoneId.systemDefault();
        List<Task> due = new ArrayList<>();
        for (Task task : tasks) {
            if (task.completed || task.reminderLeadMinutes == null) continue;
            Instant fire = TaskLogic.reminderFireInstant(task, zone);
            if (fire == null || now.isBefore(fire)) continue;
            if (fire.toString().equals(task.reminderShownFire)) continue;
            due.add(task);
        }
        if (due.isEmpty()) return;

        StringBuilder message = new StringBuilder();
        for (Task task : due) {
            if (message.length() > 0) message.append("\n\n");
            message.append("• ").append(task.title).append(" — ").append(dueLabel(task));
        }
        AlertDialog reminderDialog = new AlertDialog.Builder(this)
                .setTitle(due.size() == 1 ? "Reminder" : "Reminders (" + due.size() + ")")
                .setMessage(message.toString())
                .setPositiveButton("Done", null)
                .create();
        // Do not persist the shown marker until the dialog is actually visible. If Android
        // refuses to show it (for example while the Activity is finishing), the reminder
        // remains eligible to be shown the next time Daymark is opened.
        reminderDialog.setOnShowListener(shown -> {
            Instant shownAt = Instant.now();
            boolean changed = false;
            for (Task dueTask : due) {
                Task current = findTask(dueTask.id);
                if (current == null || current.completed || current.reminderLeadMinutes == null) continue;
                Instant fire = TaskLogic.reminderFireInstant(current, zone);
                if (fire == null || shownAt.isBefore(fire) || fire.toString().equals(current.reminderShownFire)) continue;
                if (current.repeatRule == null) {
                    replaceTask(current.withReminderShown(fire.toString(), shownAt.toString()));
                } else {
                    replaceTask(TaskLogic.advanceRepeat(current, zone, shownAt));
                }
                changed = true;
            }
            if (changed) saveTasksAsync();
        });
        try {
            reminderDialog.show();
        } catch (RuntimeException showFailed) {
            showToast("Reminder could not be shown. It will be retried the next time you open Daymark.");
        }
    }

    private void showTaskActions(Task task) {
        if (task == null || !canEdit()) return;
        String[] actions = {
                "Edit task", task.completed ? "Mark as not done" : "Mark as done",
                "Set due date", "Set priority", "Duplicate task", "Manage attachments",
                "Save as template", "Delete task"
        };
        new AlertDialog.Builder(this)
                .setTitle(task.title)
                .setItems(actions, (dialog, which) -> {
                    Task current = findTask(task.id);
                    if (current == null || !canEdit()) return;
                    try {
                        if (which == 0) {
                            showTaskEditor(current);
                        } else if (which == 1) {
                            replaceTask(TaskLogic.toggleCompleted(current));
                            render();
                            saveTasksAsync();
                        } else if (which == 2) {
                            showTaskDueDateActions(current);
                        } else if (which == 3) {
                            showTaskPriorityActions(current);
                        } else if (which == 4) {
                            String copyTitle = current.title;
                            if (!copyTitle.endsWith(" (copy)")) copyTitle += " (copy)";
                            tasks.add(TaskLogic.duplicate(current, copyTitle));
                            render();
                            saveTasksAsync();
                            showToast("Task duplicated.");
                        } else if (which == 5) {
                            showAttachmentManager(current);
                        } else if (which == 6) {
                            if (taskTemplates.size() >= TaskTemplateLogic.MAX_TEMPLATES) throw new IllegalStateException("Template limit reached.");
                            taskTemplates.add(TaskTemplateLogic.create(current.title, current.dueDate, current.priority));
                            saveTasksAsync("Saving templates");
                            render();
                            showToast("Template saved.");
                        } else if (which == 7) {
                            confirmDeleteTask(current);
                        }
                    } catch (Exception exception) {
                        showToast("Could not update this task.");
                    }
                }).show();
    }

    private void showTaskDueDateActions(Task task) {
        if (task == null || !canEdit()) return;
        String[] actions = {"Move due date to today", "Move due date to tomorrow", "Clear due date"};
        new AlertDialog.Builder(this)
                .setTitle("Set due date")
                .setItems(actions, (dialog, which) -> {
                    Task current = findTask(task.id);
                    if (current == null || !canEdit()) return;
                    try {
                        String dueDate = which == 0 ? LocalDate.now().toString()
                                : which == 1 ? LocalDate.now().plusDays(1).toString() : null;
                        replaceTask(TaskLogic.update(current, current.title, dueDate, current.priority));
                        render();
                        saveTasksAsync();
                        showToast(which == 0 ? "Due date moved to today."
                                : which == 1 ? "Due date moved to tomorrow." : "Due date cleared.");
                    } catch (Exception exception) {
                        showToast("Could not update this task.");
                    }
                }).show();
    }

    private void showTaskPriorityActions(Task task) {
        if (task == null || !canEdit()) return;
        String[] actions = {"Set high priority", "Set medium priority", "Set low priority"};
        new AlertDialog.Builder(this)
                .setTitle("Set priority")
                .setItems(actions, (dialog, which) -> {
                    Task current = findTask(task.id);
                    if (current == null || !canEdit()) return;
                    try {
                        String priority = which == 0 ? "high" : which == 1 ? "medium" : "low";
                        replaceTask(TaskLogic.update(current, current.title, current.dueDate, priority));
                        render();
                        saveTasksAsync();
                        showToast("Priority set to " + priority + ".");
                    } catch (Exception exception) {
                        showToast("Could not update this task.");
                    }
                }).show();
    }

    private String dueLabel(Task task) {
        if (task.dueDate == null) return "No due date";
        LocalDate due = LocalDate.parse(task.dueDate);
        LocalDate today = LocalDate.now();
        String label;
        if (due.isBefore(today)) label = "Overdue · " + TaskLogic.formatDate(due);
        else if (due.equals(today)) label = "Due today";
        else label = "Due " + TaskLogic.formatDate(due);
        if (task.dueTime != null) label += " · " + TaskLogic.formatTime(task.dueTime);
        return label;
    }

    private String reminderLabel(Task task) {
        if (task.reminderLeadMinutes == null) return null;
        if (task.reminderLeadMinutes == 0) return "Reminder at due time";
        if (task.reminderLeadMinutes % 1440 == 0) return "Reminder 1 day before";
        if (task.reminderLeadMinutes % 60 == 0) return "Reminder " + (task.reminderLeadMinutes / 60) + " hour before";
        return "Reminder " + task.reminderLeadMinutes + " minutes before";
    }

    private int dueColor(Task task) {
        if (task.completed || task.dueDate == null) return palette.muted;
        LocalDate due = LocalDate.parse(task.dueDate);
        if (due.isBefore(LocalDate.now())) return palette.danger;
        if (due.equals(LocalDate.now())) return palette.warning;
        if ("high".equals(task.priority)) return palette.danger;
        return palette.muted;
    }

    private boolean canEdit() {
        return storageReady && !attachmentBusy && !portableBusy;
    }

    private void showSubtasksDialog(Task task) {
        if (task == null || !canEdit()) return;
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(8));
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        content.addView(list);
        final Runnable[] rerender = new Runnable[1];
        rerender[0] = () -> {
            list.removeAllViews();
            Task current = findTask(task.id);
            if (current == null || current.subtasks.isEmpty()) {
                list.addView(text("No subtasks yet.", 12, palette.muted, Typeface.NORMAL));
                return;
            }
            for (Subtask subtask : current.subtasks) {
                CheckBox subtaskCheck = new CheckBox(this);
                subtaskCheck.setText(subtask.title);
                subtaskCheck.setTextColor(subtask.done ? palette.muted : palette.text);
                subtaskCheck.setTextSize(14 * textScale);
                subtaskCheck.setChecked(subtask.done);
                subtaskCheck.setContentDescription((subtask.done ? "Mark subtask as not done: " : "Mark subtask as done: ")
                        + subtask.title);
                subtaskCheck.setOnCheckedChangeListener((button, checked) -> {
                    if (!canEdit() || checked == subtask.done) return;
                    Task latest = findTask(task.id);
                    if (latest == null) return;
                    try {
                        replaceTask(TaskLogic.toggleSubtask(latest, subtask.id));
                        render();
                        saveTasksAsync();
                    } catch (IllegalArgumentException exception) {
                        showToast("Could not update this subtask.");
                    }
                    rerender[0].run();
                });
                // The row used to be a fixed 52dp, which cut a two-line subtask title in
                // half. It keeps that height for a single line and grows for more.
                subtaskCheck.setMinimumHeight(dp(52));
                list.addView(subtaskCheck, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            }
        };
        rerender[0].run();
        Button addSubtask = compactButton("Add subtask", false);
        addSubtask.setContentDescription("Add a subtask to task: " + task.title);
        addSubtask.setOnClickListener(view -> {
            Task current = findTask(task.id);
            if (current == null || !canEdit()) return;
            if (current.subtasks.size() >= TaskLogic.MAX_SUBTASKS) {
                showToast("A task can have at most " + TaskLogic.MAX_SUBTASKS + " subtasks.");
                return;
            }
            EditText input = new EditText(this);
            input.setHint("Subtask name");
            input.setSingleLine(true);
            input.setFilters(new InputFilter[] { new InputFilter.LengthFilter(TaskLogic.MAX_SUBTASK_TITLE) });
            input.setContentDescription("New subtask name");
            new AlertDialog.Builder(this)
                    .setTitle("Add subtask")
                    .setView(input)
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Add", (dialog, which) -> {
                        String title = input.getText() == null ? "" : input.getText().toString().trim();
                        Task latest = findTask(task.id);
                        if (latest == null || !canEdit()) return;
                        try {
                            replaceTask(TaskLogic.addSubtask(latest, title));
                            render();
                            saveTasksAsync();
                            rerender[0].run();
                        } catch (IllegalArgumentException exception) {
                            showToast(exception.getMessage());
                        }
                    })
                    .show();
        });
        content.addView(addSubtask, topMargin(dp(6)));
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(content);
        new AlertDialog.Builder(this)
                .setTitle("Subtasks · " + task.title)
                .setView(scroll)
                .setPositiveButton("Done", null)
                .show();
    }

    private void showNotesDialog(Task task) {
        if (task == null) return;
        List<NoteFormat.Span> spans = NoteFormat.spans(task.notes);
        TextView notes = text("", 14, palette.text, Typeface.NORMAL);
        // A tapped link navigates behind this dialog, so the dialog has to close first or the
        // browser change would be invisible under it.
        final AlertDialog[] holder = new AlertDialog[1];
        notes.setText(formatNote(task.notes, spans,
                () -> { if (holder[0] != null) holder[0].dismiss(); }));
        for (NoteFormat.Span span : spans) {
            if (span.kind == NoteFormat.Kind.LINK) {
                notes.setMovementMethod(LinkMovementMethod.getInstance());
                break;
            }
        }
        notes.setLineSpacing(dp(2), 1f);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(8));
        content.addView(notes);
        scroll.addView(content);
        holder[0] = new AlertDialog.Builder(this)
                .setTitle("Note · " + task.title)
                .setView(scroll)
                .setPositiveButton("Done", null)
                .show();
    }

    /**
     * Applies {@link NoteFormat} to a note: inline code in the monospace family, HTTP/HTTPS links
     * underlined in the accent color and tappable. The note text itself is never interpreted as
     * HTML or Markdown, so a stored note cannot inject markup into the dialog.
     */
    private CharSequence formatNote(String raw, List<NoteFormat.Span> spans, Runnable beforeOpen) {
        if (spans.isEmpty()) return raw;
        SpannableString styled = new SpannableString(raw);
        for (NoteFormat.Span span : spans) {
            if (span.kind == NoteFormat.Kind.CODE) {
                styled.setSpan(new TypefaceSpan("monospace"), span.start, span.end,
                        Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            } else if (span.target != null) {
                final String target = span.target;
                styled.setSpan(new ClickableSpan() {
                    @Override public void onClick(View widget) {
                        beforeOpen.run();
                        openNoteLink(target);
                    }

                    @Override public void updateDrawState(TextPaint paint) {
                        super.updateDrawState(paint);
                        paint.setColor(palette.accent);
                        paint.setUnderlineText(true);
                    }
                }, span.start, span.end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
        }
        return styled;
    }

    /** Opens a validated HTTP/HTTPS note link in the in-app browser. */
    private void openNoteLink(String url) {
        if (url == null || !BrowserAddress.isAllowedWebUrl(url)) {
            showToast("Only HTTP and HTTPS links can be opened from a note.");
            return;
        }
        setWebMode(true);
        if (!browserNetworkPolicy.allowsRemoteLoads()) {
            confirmBrowserOnlineAccess(() -> loadBrowserAddress(url));
            return;
        }
        loadBrowserAddress(url);
    }

    private void showAttachmentManager(Task task) {
        if (!canEdit()) return;
        Task current = findTask(task.id);
        if (current == null) return;
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(8));
        TextView limits = text("Up to 5 files per task and 100 files overall · 20 MiB each · 100 MiB total. Files are encrypted here. A limited format allowlist can be sent to another app only after you choose Open; all files remain untrusted, and unknown or active formats cannot be opened by Daymark.",
                12, palette.muted, Typeface.NORMAL);
        limits.setLineSpacing(dp(2), 1f);
        content.addView(limits, bottomMargin(dp(9)));
        if (current.attachments.isEmpty()) {
            content.addView(text("No files attached yet.", 13, palette.muted, Typeface.NORMAL), bottomMargin(dp(8)));
        }
        for (AttachmentRef attachment : current.attachments) {
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setPadding(dp(9), dp(7), dp(9), dp(7));
            item.setBackground(shape(palette.surface, 14, palette.line));
            boolean present = attachmentStore.exists(attachment.id);
            String detail = attachment.displayName + "\n" + formatFileSize(attachment.sizeBytes)
                    + " · " + attachment.mimeType + (present ? " · stored" : " · file unavailable");
            TextView label = text(detail, 12, present ? palette.text : palette.danger, Typeface.NORMAL);
            label.setContentDescription(detail);
            item.addView(label, bottomMargin(dp(3)));
            if (AttachmentLogic.isSafeToOpenExternally(attachment)) {
                Button open = compactButton("Open with another app", false);
                open.setContentDescription("Choose another app to open " + attachment.displayName);
                setControlEnabled(open, present);
                open.setOnClickListener(view -> confirmExternalOpen(attachment));
                item.addView(open, bottomMargin(dp(3)));
            }
            Button remove = compactButton("Remove attachment", true);
            remove.setContentDescription("Remove attachment " + attachment.displayName);
            remove.setOnClickListener(view -> {
                confirmRemoveAttachment(current.id, attachment);
            });
            item.addView(remove);
            content.addView(item, bottomMargin(dp(7)));
        }
        Button add = compactButton("Attach a photo, audio, video, or document", false);
        add.setContentDescription("Choose a photo, audio, video, or document using Android's document picker");
        add.setOnClickListener(view -> {
            Task latest = findTask(current.id);
            if (latest != null && AttachmentLogic.canAddToTask(latest, tasks)) {
                openAttachmentPicker(latest.id);
            } else {
                showToast("The attachment limit has been reached.");
            }
        });
        content.addView(add, topMargin(dp(4)));
        ScrollView scroll = new ScrollView(this);
        scroll.addView(content);
        new AlertDialog.Builder(this).setTitle("Attachments").setView(scroll)
                .setPositiveButton("Done", null).show();
    }

    private void confirmExternalOpen(AttachmentRef attachment) {
        if (!AttachmentLogic.isSafeToOpenExternally(attachment) || !attachmentStore.exists(attachment.id)) {
            showToast("No safe external opener is available for this file.");
            return;
        }
        new AlertDialog.Builder(this).setTitle("Share with another app?")
                .setMessage("Daymark will stream a read-only decrypted copy of “" + attachment.displayName
                        + "” to the app you choose. That app may retain it. Files are untrusted; Daymark never opens them automatically or executes them.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Choose app", (dialog, which) -> openWithAnotherApp(attachment))
                .show();
    }

    private void openWithAnotherApp(AttachmentRef attachment) {
        if (!AttachmentLogic.isSafeToOpenExternally(attachment) || !attachmentStore.exists(attachment.id)) {
            showToast("The attachment is no longer available.");
            return;
        }
        Uri uri = new Uri.Builder().scheme("content")
                .authority(getPackageName() + ".attachments")
                .appendPath(attachment.id).build();
        Intent view = new Intent(Intent.ACTION_VIEW);
        view.setDataAndType(uri, attachment.mimeType);
        view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        view.setClipData(ClipData.newRawUri(attachment.displayName, uri));
        try {
            startActivity(Intent.createChooser(view, "Choose an app to open attachment"));
        } catch (android.content.ActivityNotFoundException exception) {
            showToast("No app can open this file type. It remains attached in Daymark.");
        }
    }

    private void openAttachmentPicker(String taskId) {
        if (!canEdit()) return;
        Task task = findTask(taskId);
        if (task == null || !AttachmentLogic.canAddToTask(task, tasks)) {
            showToast("The attachment limit has been reached.");
            return;
        }
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("*/*");
        pendingAttachmentTaskId = taskId;
        try {
            startActivityForResult(picker, REQUEST_ATTACH_DOCUMENT);
        } catch (android.content.ActivityNotFoundException exception) {
            pendingAttachmentTaskId = null;
            showToast("Android's document picker is not available on this device.");
        }
    }

    private void importAttachment(String taskId, Uri selectedUri) {
        if (!canEdit()) return;
        Task target = findTask(taskId);
        if (target == null || !AttachmentLogic.canAddToTask(target, tasks)) {
            showToast("The task or available attachment space is no longer available.");
            return;
        }
        attachmentBusy = true;
        ++saveRevision;
        synchronized (attachmentCancelLock) {
            attachmentCancelRequested = false;
            attachmentCanCancel = true;
        }
        cancelAttachmentButton.setText("Cancel import");
        setControlEnabled(cancelAttachmentButton, true);
        cancelAttachmentButton.setVisibility(View.VISIBLE);
        List<Task> snapshot = new ArrayList<>(tasks);
        storageStatus.setText("Importing encrypted attachment…");
        storageStatus.setTextColor(palette.muted);
        render();
        storageExecutor.execute(() -> {
            String newId = AttachmentBlobStore.newId();
            List<Task> committed = null;
            Exception failure = null;
            boolean saveAttempted = false;
            boolean cleanupDeferred = false;
            try {
                synchronized (AndroidAttachmentStore.transactionLock()) {
                    AndroidAttachmentStore.Imported imported = attachmentStore.importSelected(selectedUri, taskId, newId,
                            AttachmentLogic.remainingBytes(snapshot), () -> {
                                synchronized (attachmentCancelLock) { return attachmentCancelRequested; }
                            });
                    Task current = findTaskIn(snapshot, taskId);
                    if (current == null) throw new AttachmentQuotaException();
                    List<AttachmentRef> references = new ArrayList<>(current.attachments);
                    references.add(new AttachmentRef(imported.id, imported.displayName, imported.mimeType,
                            imported.sizeBytes));
                    List<Task> next = replaceTaskInSnapshot(snapshot, current.withAttachments(references));
                    if (!TaskLogic.isValidTaskList(next)) throw new AttachmentQuotaException();
                    synchronized (attachmentCancelLock) {
                        if (attachmentCancelRequested) throw new AttachmentBlobStore.CancelledException();
                        attachmentCanCancel = false;
                    }
                    postActivityCallback(() -> {
                        storageStatus.setText("Saving attachment metadata…");
                        if (cancelAttachmentButton != null) cancelAttachmentButton.setVisibility(View.GONE);
                    });
                    saveAttempted = true;
                    taskStore.save(next);
                    committed = next;
                }
            } catch (Exception exception) {
                failure = exception;
                if (saveAttempted) {
                    // The task snapshot may have committed before a later verification failed.
                    // Keep the payload until a successful load can reconcile its references.
                    cleanupDeferred = true;
                } else {
                    try {
                        synchronized (AndroidAttachmentStore.transactionLock()) { attachmentStore.delete(newId); }
                    } catch (Exception ignored) { cleanupDeferred = true; }
                }
            } finally {
                synchronized (attachmentCancelLock) { attachmentCanCancel = false; }
            }
            List<Task> saved = committed;
            Exception error = failure;
            boolean saveOutcomeAmbiguous = saveAttempted && error != null;
            boolean cleanupPending = cleanupDeferred;
            postActivityCallback(() -> {
                attachmentBusy = false;
                if (cancelAttachmentButton != null) cancelAttachmentButton.setVisibility(View.GONE);
                if (error == null && saved != null) {
                    tasks.clear();
                    tasks.addAll(saved);
                    lastSavedTasks.clear();
                    lastSavedTasks.addAll(saved);
                    storageReady = true;
                    storageSaveFailed = false;
                    storageStatus.setText("Encrypted storage ready");
                    storageStatus.setTextColor(palette.accent);
                    showToast("Attachment saved privately on this device.");
                    if (pendingSharedAttachmentTaskId != null) {
                        pendingSharedAttachmentIndex++;
                        importNextSharedAttachment();
                    }
                } else if (saveOutcomeAmbiguous) {
                    clearPendingSharedAttachments();
                    storageReady = false;
                    storageSaveFailed = true;
                    storageStatus.setText("Attachment save could not be verified");
                    storageStatus.setTextColor(palette.danger);
                    captureFeedback.setText("The attachment save could not be verified. No automatic reset was performed; editing is paused. Reopen Daymark to reconcile the saved snapshot.");
                    showToast("Attachment save could not be verified. The encrypted copy was retained; reopen Daymark to check saved data.");
                } else {
                    storageStatus.setText(storageReady ? "Encrypted storage ready" : "Saved tasks unavailable");
                    storageStatus.setTextColor(storageReady ? palette.accent : palette.danger);
                    showToast(attachmentFailureMessage(error, cleanupPending));
                    if (pendingSharedAttachmentTaskId != null) {
                        clearPendingSharedAttachments();
                        showToast("The remaining shared files were not imported. Already saved attachments remain intact.");
                    }
                }
                render();
            });
        });
    }

    private void requestAttachmentCancel() {
        boolean accepted;
        synchronized (attachmentCancelLock) {
            accepted = attachmentBusy && attachmentCanCancel;
            if (accepted) attachmentCancelRequested = true;
        }
        if (accepted) {
            cancelAttachmentButton.setText("Cancelling…");
            setControlEnabled(cancelAttachmentButton, false);
        } else {
            showToast("The attachment is already being saved and can no longer be cancelled.");
        }
    }

    private String attachmentFailureMessage(Exception failure, boolean cleanupPending) {
        String message;
        if (failure instanceof AttachmentBlobStore.CancelledException) {
            message = "Attachment import cancelled. No attachment was saved.";
        } else if (failure instanceof AttachmentBlobStore.StorageSpaceException) {
            message = "There is not enough free space to copy this attachment safely.";
        } else if (failure instanceof AttachmentBlobStore.FileLimitException) {
            message = "That file exceeds the 20 MiB per-file limit.";
        } else if (failure instanceof AttachmentBlobStore.StorageLimitException
                || failure instanceof AttachmentQuotaException) {
            message = "The attachment count or 100 MiB total storage limit has been reached.";
        } else if (failure instanceof SecurityException || failure instanceof java.io.IOException) {
            message = "Daymark could not read or safely copy that file. It may be unavailable from the selected provider.";
        } else {
            message = "The attachment could not be saved.";
        }
        return cleanupPending ? message + " An encrypted copy was retained; the next successful task load will keep it if referenced or remove it if orphaned." : message;
    }

    private void confirmRemoveAttachment(String taskId, AttachmentRef attachment) {
        new AlertDialog.Builder(this).setTitle("Remove attachment?")
                .setMessage("Remove “" + attachment.displayName + "” from this task and delete its local encrypted copy?")
                .setNegativeButton("Keep", null)
                .setPositiveButton("Remove", (dialog, which) -> removeAttachment(taskId, attachment.id))
                .show();
    }

    private void removeAttachment(String taskId, String attachmentId) {
        if (!canEdit()) return;
        Task current = findTask(taskId);
        if (current == null) return;
        List<AttachmentRef> remaining = new ArrayList<>();
        for (AttachmentRef attachment : current.attachments) {
            if (!attachment.id.equals(attachmentId)) remaining.add(attachment);
        }
        if (remaining.size() == current.attachments.size()) return;
        List<Task> snapshot = replaceTaskInSnapshot(new ArrayList<>(tasks), current.withAttachments(remaining));
        attachmentBusy = true;
        long revision = ++saveRevision;
        storageStatus.setText("Removing attachment…");
        storageStatus.setTextColor(palette.muted);
        render();
        storageExecutor.execute(() -> {
            Exception failure = null;
            boolean deleted = false;
            try {
                synchronized (AndroidAttachmentStore.transactionLock()) {
                    taskStore.save(snapshot);
                    try {
                        attachmentStore.delete(attachmentId);
                        deleted = true;
                    } catch (Exception cleanupError) {
                        // The unreferenced encrypted payload is retried by startup cleanup.
                    }
                }
            } catch (Exception exception) {
                failure = exception;
            }
            Exception error = failure;
            boolean payloadDeleted = deleted;
            postActivityCallback(() -> {
                attachmentBusy = false;
                if (error == null) {
                    tasks.clear();
                    tasks.addAll(snapshot);
                    lastSavedTasks.clear();
                    lastSavedTasks.addAll(snapshot);
                    storageReady = true;
                    storageSaveFailed = false;
                    storageStatus.setText("Encrypted storage ready");
                    storageStatus.setTextColor(palette.accent);
                    showToast(payloadDeleted ? "Attachment removed and local copy deleted."
                            : "Attachment removed; local cleanup will retry on next launch.");
                } else if (revision == saveRevision) {
                    storageReady = false;
                    storageSaveFailed = true;
                    storageStatus.setText("Attachment removal not saved");
                    storageStatus.setTextColor(palette.danger);
                    captureFeedback.setText("Attachment removal was not saved. Editing is paused; the previous saved task remains.");
                    showToast("Attachment removal was not saved. Editing is paused.");
                }
                render();
            });
        });
    }

    private Task findTask(String id) {
        for (Task task : tasks) if (task.id.equals(id)) return task;
        return null;
    }

    private Task findTaskIn(List<Task> snapshot, String id) {
        for (Task task : snapshot) if (task.id.equals(id)) return task;
        return null;
    }

    private List<Task> replaceTaskInSnapshot(List<Task> snapshot, Task replacement) {
        for (int index = 0; index < snapshot.size(); index++) {
            if (snapshot.get(index).id.equals(replacement.id)) {
                snapshot.set(index, replacement);
                return snapshot;
            }
        }
        throw new IllegalArgumentException("The task is no longer available.");
    }

    private java.util.Set<String> attachmentIds(List<Task> source) {
        java.util.Set<String> ids = new java.util.HashSet<>();
        if (source != null) {
            for (Task task : source) for (AttachmentRef attachment : task.attachments) ids.add(attachment.id);
        }
        return ids;
    }

    private String formatFileSize(long bytes) {
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024L * 1024L) return String.format(Locale.ROOT, "%.1f KiB", bytes / 1024.0);
        return String.format(Locale.ROOT, "%.1f MiB", bytes / (1024.0 * 1024.0));
    }

    private static final class AttachmentQuotaException extends Exception { }

    private void showTaskTemplatesDialog() {
        if (!canEdit()) {
            showToast("Encrypted task storage is unavailable; templates are paused.");
            return;
        }
        LinearLayout rows = new LinearLayout(this);
        rows.setOrientation(LinearLayout.VERTICAL);
        rows.setPadding(dp(18), dp(4), dp(18), dp(4));
        if (taskTemplates.isEmpty()) {
            TextView empty = text("No templates saved yet. Create one here, or save a template from task details. Templates stay encrypted on this device.",
                    14, palette.muted, Typeface.NORMAL);
            rows.addView(empty, bottomMargin(dp(8)));
        }
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setVerticalScrollBarEnabled(true);
        scroll.addView(rows);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Task templates")
                .setView(scroll)
                .setNegativeButton("Close", null)
                .setNeutralButton("New template", null)
                .create();
        for (TaskTemplate template : new ArrayList<>(taskTemplates)) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(9), dp(7), dp(5), dp(7));
            row.setBackground(shape(palette.background, 14, palette.line));
            LinearLayout copy = new LinearLayout(this);
            copy.setOrientation(LinearLayout.VERTICAL);
            copy.addView(text(template.title, 14, palette.text, Typeface.BOLD));
            String due = template.dueDate == null ? "No due date" : dateButtonLabel(template.dueDate);
            copy.addView(text(due + " · " + template.priority.toUpperCase(Locale.ROOT) + " priority",
                    12, palette.muted, Typeface.NORMAL));
            row.addView(copy, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            Button use = compactButton("Use", false);
            use.setContentDescription("Review and edit " + template.title + " before creating a task");
            use.setOnClickListener(view -> {
                dialog.dismiss();
                showTaskEditorFromTemplate(template);
            });
            row.addView(use, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44)));
            Button remove = compactButton("Remove", false);
            remove.setContentDescription("Remove the " + template.title + " task template");
            LinearLayout.LayoutParams removeParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, dp(44));
            removeParams.leftMargin = dp(4);
            row.addView(remove, removeParams);
            remove.setOnClickListener(view -> new AlertDialog.Builder(this)
                    .setTitle("Remove template?")
                    .setMessage("Remove \"" + template.title + "\" from this device? Existing tasks will not change.")
                    .setNegativeButton("Keep", null)
                    .setPositiveButton("Remove", (confirm, which) -> {
                        removeTaskTemplate(template.id);
                        dialog.dismiss();
                        showTaskTemplatesDialog();
                    })
                    .show());
            LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rowParams.bottomMargin = dp(7);
            rows.addView(row, rowParams);
        }
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_NEUTRAL)
                .setOnClickListener(view -> {
                    dialog.dismiss();
                    showNewTemplateEditor();
                }));
        dialog.show();
        if (dialog.getWindow() != null) dialog.getWindow().setLayout(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.min(dp(480), dp(120 + taskTemplates.size() * 88)));
    }

    private void removeTaskTemplate(String id) {
        for (int index = 0; index < taskTemplates.size(); index++) {
            if (taskTemplates.get(index).id.equals(id)) {
                taskTemplates.remove(index);
                render();
                saveTasksAsync("Saving encrypted templates…");
                showToast("Template removed. Existing tasks are unchanged.");
                return;
            }
        }
    }

    private boolean saveTaskTemplate(String title, String dueDate, String priority,
                                     EditText titleInput, TextView validation) {
        if (!canEdit()) {
            showToast("Encrypted task storage is unavailable; templates are paused.");
            return false;
        }
        if (taskTemplates.size() >= TaskTemplateLogic.MAX_TEMPLATES) {
            validation.setText("You can save up to 100 templates. Remove one before adding another.");
            validation.setVisibility(View.VISIBLE);
            return false;
        }
        try {
            taskTemplates.add(TaskTemplateLogic.create(title, dueDate, priority));
            render();
            saveTasksAsync("Saving encrypted templates…");
            showToast("Template saved on this device. No task was created.");
            return true;
        } catch (IllegalArgumentException exception) {
            validation.setText(exception.getMessage());
            validation.setVisibility(View.VISIBLE);
            titleInput.setError(exception.getMessage());
            titleInput.requestFocus();
            return false;
        }
    }

    /**
     * The reminder hint must never promise a system notification the user has switched off, so it
     * follows the live permission state and offers the way to undo a block.
     */
    private void refreshReminderNotificationState(TextView hint, Button settingsButton) {
        boolean allowed = TaskReminderScheduler.notificationsAllowed(this);
        if (hint != null) hint.setText(allowed ? REMINDER_HINT_ALLOWED : REMINDER_HINT_BLOCKED);
        if (settingsButton != null) {
            settingsButton.setVisibility(allowed ? View.GONE : View.VISIBLE);
        }
    }

    /** Live state of Daymark notifications, so the app never claims an alert it cannot deliver. */
    private String notificationStatusLabel() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return "Blocked · allow notifications to get reminders";
        }
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager == null || !manager.areNotificationsEnabled()) {
            return "Off in system settings · reminders stay in the app";
        }
        return "On · reminders appear in your shade";
    }

    /** Opens this app's notification settings, because only the user can undo a notification block. */
    private void openNotificationSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } catch (RuntimeException noSettingsScreen) {
            showToast("System notification settings are not available on this device.");
        }
    }

    /** Posts one sample reminder so the user can confirm reminders reach their shade. */
    private void sendTestNotification() {
        if (!TaskReminderScheduler.notificationsAllowed(this)) {
            showToast("Notifications are blocked for Daymark. Allow them in system settings first.");
            return;
        }
        if (TaskReminderReceiver.postTestNotification(this)) {
            showToast("Test reminder sent. Check your notification shade.");
            return;
        }
        showToast("The test reminder could not be posted. Check your notification settings.");
    }

    private void showTaskEditor(Task editing) {
        showTaskEditor(editing, "", "", editing == null ? null : editing.dueDate,
                editing == null ? "medium" : editing.priority, null, false);
    }

    private void showTaskEditor(Task editing, String draftTitle) {
        showTaskEditor(editing, draftTitle, "", editing == null ? null : editing.dueDate,
                editing == null ? "medium" : editing.priority, null, false);
    }

    /** Opens the editor with a title and notes prefilled, used by the share intake. */
    private void showTaskEditor(Task editing, String draftTitle, String draftNotes) {
        showTaskEditor(editing, draftTitle, draftNotes, editing == null ? null : editing.dueDate,
                editing == null ? "medium" : editing.priority, null, false);
    }

    private void showTaskEditorFromTemplate(TaskTemplate template) {
        showTaskEditor(null, template.title, "", template.dueDate, template.priority, template, false);
    }

    private void showNewTemplateEditor() {
        showTaskEditor(null, "", "", null, "medium", null, true);
    }

    private void showTaskEditor(Task editing, String draftTitle, String draftNotes,
                                String initialDueDate, String initialPriority,
                                TaskTemplate sourceTemplate, boolean templateOnly) {
        if (webMode) return;
        if (!canEdit()) {
            showToast("Encrypted task storage is unavailable; edits are paused.");
            return;
        }
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(22), dp(8), dp(22), dp(5));

        EditText titleInput = new EditText(this);
        titleInput.setSingleLine(true);
        titleInput.setTextSize(16 * textScale);
        titleInput.setHint("What do you want to get done?");
        titleInput.setContentDescription("Task name. You can edit this before saving.");
        titleInput.setFilters(new InputFilter[] { new InputFilter.LengthFilter(160) });
        titleInput.setImeOptions(EditorInfo.IME_ACTION_DONE);
        if (editing != null) titleInput.setText(editing.title);
        else if (draftTitle != null && !draftTitle.trim().isEmpty()) titleInput.setText(draftTitle.trim());
        form.addView(titleInput, bottomMargin(dp(4)));
        TextView titleCounter = text((titleInput.getText() == null ? 0 : titleInput.getText().length()) + " / 160",
                11, palette.muted, Typeface.NORMAL);
        titleCounter.setGravity(Gravity.END);
        form.addView(titleCounter, bottomMargin(dp(10)));
        titleInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                titleCounter.setText((s == null ? 0 : s.length()) + " / 160");
            }
            @Override public void afterTextChanged(Editable s) { }
        });

        EditText notesInput = new EditText(this);
        notesInput.setTextSize(14 * textScale);
        notesInput.setHint("Notes (optional)");
        notesInput.setContentDescription("Optional notes for this task, up to 4000 characters");
        notesInput.setFilters(new InputFilter[] { new InputFilter.LengthFilter(TaskLogic.MAX_NOTES_CHARS) });
        notesInput.setMinLines(2);
        notesInput.setGravity(Gravity.TOP | Gravity.START);
        if (editing != null) notesInput.setText(editing.notes);
        else if (draftNotes != null && !draftNotes.trim().isEmpty()) notesInput.setText(draftNotes);

        EditText tagsInput = new EditText(this);
        tagsInput.setSingleLine(true);
        tagsInput.setTextSize(14 * textScale);
        tagsInput.setHint("Tags (optional, comma separated)");
        tagsInput.setContentDescription("Optional tags for this task, up to 5, comma separated");
        tagsInput.setFilters(new InputFilter[] { new InputFilter.LengthFilter(160) });
        if (editing != null && !editing.tags.isEmpty()) {
            tagsInput.setText(String.join(", ", editing.tags));
        }

        TextView fieldLabel = text("Due date (optional)", 13, palette.muted, Typeface.BOLD);
        fieldLabel.setLetterSpacing(0.08f);
        form.addView(fieldLabel, bottomMargin(dp(4)));

        final String[] selectedDate = { initialDueDate };
        LinearLayout dateActions = new LinearLayout(this);
        dateActions.setGravity(Gravity.CENTER_VERTICAL);
        Button dateButton = compactButton(dateButtonLabel(selectedDate[0]), false);
        dateButton.setOnClickListener(view -> showDatePicker(selectedDate, dateButton));
        dateActions.addView(dateButton, new LinearLayout.LayoutParams(0, dp(48), 1f));
        Button clearDate = compactButton("Clear", false);
        dateButton.setContentDescription("Choose the due date");
        clearDate.setContentDescription("Clear the due date");
        dateActions.addView(clearDate, new LinearLayout.LayoutParams(dp(76), dp(48)));
        form.addView(dateActions, bottomMargin(dp(6)));

        LinearLayout quickDates = new LinearLayout(this);
        quickDates.setGravity(Gravity.CENTER_VERTICAL);
        Button todayButton = compactButton("Today", false);
        Button tomorrowButton = compactButton("Tomorrow", false);
        Button nextWeekButton = compactButton("Next week", false);
        todayButton.setOnClickListener(view -> {
            selectedDate[0] = LocalDate.now().toString();
            dateButton.setText(dateButtonLabel(selectedDate[0]));
        });
        tomorrowButton.setOnClickListener(view -> {
            selectedDate[0] = LocalDate.now().plusDays(1).toString();
            dateButton.setText(dateButtonLabel(selectedDate[0]));
        });
        nextWeekButton.setOnClickListener(view -> {
            selectedDate[0] = LocalDate.now().plusWeeks(1).toString();
            dateButton.setText(dateButtonLabel(selectedDate[0]));
        });
        quickDates.addView(todayButton, new LinearLayout.LayoutParams(0, dp(48), 1f));
        LinearLayout.LayoutParams tomorrowParams = new LinearLayout.LayoutParams(0, dp(48), 1f);
        tomorrowParams.leftMargin = dp(5);
        quickDates.addView(tomorrowButton, tomorrowParams);
        LinearLayout.LayoutParams nextWeekParams = new LinearLayout.LayoutParams(0, dp(48), 1f);
        nextWeekParams.leftMargin = dp(5);
        quickDates.addView(nextWeekButton, nextWeekParams);
        form.addView(quickDates, bottomMargin(dp(14)));

        if (!templateOnly) form.addView(notesInput, bottomMargin(dp(10)));
        if (!templateOnly) form.addView(tagsInput, bottomMargin(dp(10)));

        final String[] selectedTime = { editing == null ? null : editing.dueTime };
        LinearLayout timeActions = new LinearLayout(this);
        timeActions.setGravity(Gravity.CENTER_VERTICAL);
        Button timeButton = compactButton(selectedTime[0] == null
                ? "No time" : TaskLogic.formatTime(selectedTime[0]), false);
        timeButton.setContentDescription("Choose an optional due time");
        timeButton.setOnClickListener(view -> showTimePicker(selectedTime, timeButton));
        timeActions.addView(timeButton, new LinearLayout.LayoutParams(0, dp(48), 1f));
        Button clearTime = compactButton("Clear", false);
        clearTime.setContentDescription("Clear the optional due time");
        clearTime.setOnClickListener(view -> {
            selectedTime[0] = null;
            timeButton.setText("No time");
        });
        timeActions.addView(clearTime, new LinearLayout.LayoutParams(dp(76), dp(48)));
        Runnable syncTimeWithDate = () -> {
            if (selectedDate[0] == null && selectedTime[0] != null) {
                selectedTime[0] = null;
                timeButton.setText("No time");
            }
        };
        clearDate.setOnClickListener(view -> {
            selectedDate[0] = null;
            dateButton.setText("Choose a date");
            syncTimeWithDate.run();
        });
        if (!templateOnly) {
            TextView timeLabel = text("Due time (optional)", 13, palette.muted, Typeface.BOLD);
            timeLabel.setLetterSpacing(0.08f);
            form.addView(timeLabel, bottomMargin(dp(4)));
            form.addView(timeActions, bottomMargin(dp(6)));
        }

        TextView priorityLabel = text("Priority", 13, palette.muted, Typeface.BOLD);
        form.addView(priorityLabel, bottomMargin(dp(4)));
        Spinner prioritySpinner = new Spinner(this);
        prioritySpinner.setContentDescription("Choose low, medium, or high priority");
        String[] priorities = { "Low priority", "Medium priority", "High priority" };
        ArrayAdapter<String> adapter = new ArrayAdapter<String>(this,
                android.R.layout.simple_spinner_item, priorities) {
            @Override
            public View getView(int position, View convertView, ViewGroup parent) {
                TextView item = (TextView) super.getView(position, convertView, parent);
                item.setTextSize(14 * textScale);
                item.setTextColor(palette.text);
                return item;
            }

            @Override
            public View getDropDownView(int position, View convertView, ViewGroup parent) {
                TextView item = (TextView) super.getDropDownView(position, convertView, parent);
                item.setTextSize(14 * textScale);
                item.setTextColor(palette.text);
                return item;
            }
        };
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        prioritySpinner.setAdapter(adapter);
        prioritySpinner.setMinimumHeight(dp(48));
        prioritySpinner.setSelection(priorityIndex(initialPriority));
        form.addView(prioritySpinner, bottomMargin(dp(8)));

        Spinner reminderSpinner = new Spinner(this);
        reminderSpinner.setContentDescription("Choose when Daymark should remind you about this task");
        String[] reminderOptions = { "No reminder", "At due time", "30 minutes before", "1 hour before", "1 day before" };
        ArrayAdapter<String> reminderAdapter = new ArrayAdapter<String>(this,
                android.R.layout.simple_spinner_item, reminderOptions) {
            @Override
            public View getView(int position, View convertView, ViewGroup parent) {
                TextView item = (TextView) super.getView(position, convertView, parent);
                item.setTextSize(14 * textScale);
                item.setTextColor(palette.text);
                return item;
            }

            @Override
            public View getDropDownView(int position, View convertView, ViewGroup parent) {
                TextView item = (TextView) super.getDropDownView(position, convertView, parent);
                item.setTextSize(14 * textScale);
                item.setTextColor(palette.text);
                return item;
            }
        };
        reminderAdapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        reminderSpinner.setAdapter(reminderAdapter);
        reminderSpinner.setMinimumHeight(dp(48));
        reminderSpinner.setSelection(reminderIndex(editing == null ? null : editing.reminderLeadMinutes));
        TextView reminderHint = text(
                TaskReminderScheduler.notificationsAllowed(this)
                        ? REMINDER_HINT_ALLOWED : REMINDER_HINT_BLOCKED,
                11, palette.muted, Typeface.NORMAL);
        reminderHint.setLineSpacing(dp(2), 1f);
        Button notificationSettingsButton = compactButton("Open notification settings", false);
        notificationSettingsButton.setContentDescription(
                "Open system notification settings for Daymark");
        notificationSettingsButton.setOnClickListener(view -> openNotificationSettings());
        notificationSettingsButton.setVisibility(
                TaskReminderScheduler.notificationsAllowed(this) ? View.GONE : View.VISIBLE);
        reminderSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                if (position > 0) TaskReminderScheduler.requestNotificationPermissionIfNeeded(MainActivity.this);
                refreshReminderNotificationState(reminderHint, notificationSettingsButton);
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {
            }
        });
        Spinner repeatSpinner = new Spinner(this);
        repeatSpinner.setContentDescription("Choose how often this task repeats");
        String[] repeatOptions = { "No repeat", "Daily", "Weekly", "Monthly", "Weekdays", "Yearly" };
        ArrayAdapter<String> repeatAdapter = new ArrayAdapter<String>(this,
                android.R.layout.simple_spinner_item, repeatOptions) {
            @Override
            public View getView(int position, View convertView, ViewGroup parent) {
                TextView item = (TextView) super.getView(position, convertView, parent);
                item.setTextSize(14 * textScale);
                item.setTextColor(palette.text);
                return item;
            }

            @Override
            public View getDropDownView(int position, View convertView, ViewGroup parent) {
                TextView item = (TextView) super.getDropDownView(position, convertView, parent);
                item.setTextSize(14 * textScale);
                item.setTextColor(palette.text);
                return item;
            }
        };
        repeatAdapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        repeatSpinner.setAdapter(repeatAdapter);
        repeatSpinner.setMinimumHeight(dp(48));
        repeatSpinner.setSelection(repeatIndex(editing == null ? null : editing.repeatRule));
        Button reminderSoundButton = compactButton(reminderSoundLabel(), false);
        reminderSoundButton.setContentDescription("Choose the notification sound for task reminders");
        reminderSoundButton.setOnClickListener(view -> showReminderSoundPicker());
        if (!templateOnly) {
            TextView reminderLabel = text("Reminder", 13, palette.muted, Typeface.BOLD);
            reminderLabel.setLetterSpacing(0.08f);
            form.addView(reminderLabel, bottomMargin(dp(4)));
            form.addView(reminderSpinner, bottomMargin(dp(4)));
            form.addView(reminderHint, bottomMargin(dp(8)));
            form.addView(notificationSettingsButton, bottomMargin(dp(8)));
            TextView repeatLabel = text("Repeat", 13, palette.muted, Typeface.BOLD);
            repeatLabel.setLetterSpacing(0.08f);
            form.addView(repeatLabel, bottomMargin(dp(4)));
            form.addView(repeatSpinner, bottomMargin(dp(4)));
            form.addView(reminderSoundButton, bottomMargin(dp(8)));
        }

        final List<Subtask> draftSubtasks = new ArrayList<>();
        if (editing != null) draftSubtasks.addAll(editing.subtasks);
        LinearLayout subtasksList = new LinearLayout(this);
        subtasksList.setOrientation(LinearLayout.VERTICAL);
        LinearLayout subtasksSection = new LinearLayout(this);
        subtasksSection.setOrientation(LinearLayout.VERTICAL);
        TextView subtasksLabel = text("Subtasks", 13, palette.muted, Typeface.BOLD);
        subtasksLabel.setLetterSpacing(0.08f);
        subtasksSection.addView(subtasksLabel, bottomMargin(dp(4)));
        subtasksSection.addView(subtasksList);
        Button addSubtaskButton = compactButton("Add subtask", false);
        addSubtaskButton.setContentDescription("Add a subtask to this task");
        addSubtaskButton.setOnClickListener(view -> showAddSubtaskDialog(draftSubtasks, subtasksList));
        subtasksSection.addView(addSubtaskButton, topMargin(dp(6)));
        renderDraftSubtasks(subtasksList, draftSubtasks);
        subtasksSection.setVisibility(View.GONE);
        CheckBox moreOptions = new CheckBox(this);
        moreOptions.setText("More options (subtasks)");
        moreOptions.setTextColor(palette.text);
        moreOptions.setTextSize(14 * textScale);
        moreOptions.setContentDescription("Show the optional subtask checklist editor");
        moreOptions.setOnCheckedChangeListener((button, checked) ->
                subtasksSection.setVisibility(checked ? View.VISIBLE : View.GONE));
        if (!templateOnly) {
            form.addView(moreOptions, bottomMargin(dp(6)));
            form.addView(subtasksSection, bottomMargin(dp(4)));
        }

        TextView validation = text("Please enter a task title.", 12, palette.danger, Typeface.NORMAL);
        validation.setVisibility(View.GONE);
        form.addView(validation);

        ScrollView formScroll = new ScrollView(this);
        formScroll.setFillViewport(false);
        formScroll.addView(form);
        AlertDialog.Builder editorBuilder = new AlertDialog.Builder(this)
                .setTitle(templateOnly ? "New task template"
                        : sourceTemplate != null ? "Review task from template"
                        : editing == null ? "Add task details" : "Edit task")
                .setView(formScroll)
                .setNegativeButton("Cancel", null)
                .setPositiveButton(templateOnly ? "Save template"
                        : editing != null ? "Save changes"
                        : sourceTemplate != null ? "Create task" : "Add task", null);
        if (!templateOnly) editorBuilder.setNeutralButton("Save as template", null);
        AlertDialog dialog = editorBuilder.create();
        if (!stagedSharedAttachmentUris.isEmpty()) {
            dialog.setOnDismissListener(ignored -> {
                if (!stagedSharedAttachmentUris.isEmpty()) {
                    stagedSharedAttachmentUris.clear();
                    pendingSharedTaskTitle = null;
                    pendingSharedTaskNotes = null;
                    showToast("Shared files were not attached because task creation was cancelled.");
                }
            });
        }
        dialog.setOnShowListener(ignored -> {
            Button saveButton = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
            titleInput.setOnEditorActionListener((view, actionId, event) -> {
                if (actionId == EditorInfo.IME_ACTION_DONE) {
                    saveButton.performClick();
                    return true;
                }
                return false;
            });
            saveButton.setOnClickListener(view -> {
                String normalized = titleInput.getText() == null ? "" : titleInput.getText().toString().trim();
                if (normalized.isEmpty()) {
                    validation.setVisibility(View.VISIBLE);
                    titleInput.setError("Enter a task title");
                    titleInput.requestFocus();
                    return;
                }
                String priority = priorityValue(prioritySpinner.getSelectedItemPosition());
                List<String> editorTags = parseEditorTags(
                        tagsInput.getText() == null ? "" : tagsInput.getText().toString());
                if (!templateOnly) {
                    String normalizedKey = normalized.toLowerCase(Locale.ROOT);
                    for (Task existing : tasks) {
                        if (editing != null && existing.id.equals(editing.id)) continue;
                        if (existing.title != null
                                && existing.title.trim().toLowerCase(Locale.ROOT).equals(normalizedKey)) {
                            new AlertDialog.Builder(this)
                                    .setTitle("Possible duplicate task")
                                    .setMessage("A task with the same title already exists. Add another one anyway?")
                                    .setNegativeButton("Cancel", null)
                                    .setPositiveButton("Add anyway", (d, w) ->
                                            saveTaskFromEditor(dialog, editing, normalized, selectedDate[0], priority, sourceTemplate,
                                                    notesInput.getText() == null ? "" : notesInput.getText().toString(),
                                                    selectedTime[0],
                                                    reminderLeadValue(reminderSpinner.getSelectedItemPosition()),
                                                    draftSubtasks,
                                                    repeatValue(repeatSpinner.getSelectedItemPosition()),
                                                    editorTags))
                                    .show();
                            return;
                        }
                    }
                }
                if (templateOnly) {
                    if (saveTaskTemplate(normalized, selectedDate[0], priority, titleInput, validation)) {
                        dialog.dismiss();
                    }
                    return;
                }
                try {
                    if (editing == null) {
                        tasks.add(sourceTemplate == null
                                ? TaskLogic.create(normalized, selectedDate[0], priority,
                                        notesInput.getText() == null ? "" : notesInput.getText().toString(),
                                        selectedTime[0],
                                        reminderLeadValue(reminderSpinner.getSelectedItemPosition()),
                                        draftSubtasks,
                                        repeatValue(repeatSpinner.getSelectedItemPosition()),
                                        editorTags)
                                : TaskTemplateLogic.instantiate(sourceTemplate, normalized, selectedDate[0], priority));
                        if (sourceTemplate == null) quickCaptureInput.setText("");
                        captureFeedback.setText(sourceTemplate == null
                                ? "Task added. You can edit it later in your list."
                                : "Task created from the reviewed template. You can edit it later in your list.");
                    } else {
                        replaceTask(TaskLogic.update(editing, normalized,
                                notesInput.getText() == null ? "" : notesInput.getText().toString(),
                                selectedDate[0], selectedTime[0], priority,
                                reminderLeadValue(reminderSpinner.getSelectedItemPosition()),
                                draftSubtasks,
                                repeatValue(repeatSpinner.getSelectedItemPosition()),
                                editorTags));
                    }
                    dialog.dismiss();
                    render();
                    saveTasksAsync();
                    showToast(editing == null
                            ? sourceTemplate == null ? "Task added." : "Task created from template."
                            : "Task updated.");
                } catch (IllegalArgumentException exception) {
                    validation.setText(exception.getMessage());
                    validation.setVisibility(View.VISIBLE);
                }
            });
            if (!templateOnly) {
                Button saveTemplateButton = dialog.getButton(AlertDialog.BUTTON_NEUTRAL);
                saveTemplateButton.setOnClickListener(view -> {
                    String normalized = titleInput.getText() == null
                            ? "" : titleInput.getText().toString().trim();
                    if (normalized.isEmpty()) {
                        validation.setText("Please enter a task title.");
                        validation.setVisibility(View.VISIBLE);
                        titleInput.setError("Enter a task title");
                        titleInput.requestFocus();
                        return;
                    }
                    String priority = priorityValue(prioritySpinner.getSelectedItemPosition());
                    if (saveTaskTemplate(normalized, selectedDate[0], priority, titleInput, validation)) {
                        dialog.dismiss();
                    }
                });
            }
        });
        int editorSoftInputMode = WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE
                | (Build.VERSION.SDK_INT >= 30
                        ? WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING
                        : WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        Window dialogWindow = dialog.getWindow();
        if (dialogWindow != null) dialogWindow.setSoftInputMode(editorSoftInputMode);
        dialog.show();
        // API 30+ edge-to-edge windows must consume IME insets explicitly. ADJUST_NOTHING
        // keeps the floating dialog stable while its decor padding moves the action panel
        // above the keyboard; API 26-29 retain the platform resize behavior.
        Window shownDialogWindow = dialog.getWindow();
        if (shownDialogWindow != null) {
            shownDialogWindow.setSoftInputMode(editorSoftInputMode);
            if (Build.VERSION.SDK_INT >= 30) configureDialogImeInsets(shownDialogWindow);
        }
        titleInput.requestFocus();
        if (Build.VERSION.SDK_INT >= 30 && shownDialogWindow != null) {
            shownDialogWindow.getDecorView().requestApplyInsets();
        }
    }

    private void configureDialogImeInsets(Window dialogWindow) {
        if (Build.VERSION.SDK_INT < 30) return;
        Api30Window.setDecorFits(dialogWindow, WindowInsetsPolicy.DECOR_FITS_SYSTEM_WINDOWS);
        View dialogDecor = dialogWindow.getDecorView();
        dialogDecor.setOnApplyWindowInsetsListener((view, insets) -> {
            Api30Window.applyDialogImeInsets(MainActivity.this, dialogWindow, insets);
            return insets;
        });
        dialogDecor.requestApplyInsets();
    }

    private void saveTaskFromEditor(AlertDialog dialog, Task editing, String normalized,
                                    String selectedDate, String priority, TaskTemplate sourceTemplate,
                                    String notes, String selectedTime, Integer reminderLead,
                                    List<Subtask> subtasks, String repeatRule, List<String> tags) {
        String createdTaskId = null;
        try {
            if (editing == null) {
                Task created = sourceTemplate == null
                        ? TaskLogic.create(normalized, selectedDate, priority, notes,
                                selectedTime, reminderLead, subtasks, repeatRule, tags)
                        : TaskTemplateLogic.instantiate(sourceTemplate, normalized, selectedDate, priority);
                tasks.add(created);
                createdTaskId = created.id;
                if (sourceTemplate == null && !stagedSharedAttachmentUris.isEmpty()) {
                    pendingSharedAttachmentUris.clear();
                    pendingSharedAttachmentUris.addAll(stagedSharedAttachmentUris);
                    stagedSharedAttachmentUris.clear();
                    pendingSharedAttachmentTaskId = created.id;
                    pendingSharedAttachmentIndex = 0;
                    pendingSharedTaskTitle = null;
                    pendingSharedTaskNotes = null;
                }
                if (sourceTemplate == null) quickCaptureInput.setText("");
                captureFeedback.setText(sourceTemplate == null
                        ? "Task added. You can edit it later in your list."
                        : "Task created from the reviewed template. You can edit it later in your list.");
            } else {
                replaceTask(TaskLogic.update(editing, normalized, notes, selectedDate,
                        selectedTime, priority, reminderLead, subtasks, repeatRule, tags));
            }
            dialog.dismiss();
            render();
            saveTasksAsync();
            if (createdTaskId != null && createdTaskId.equals(pendingSharedAttachmentTaskId)) {
                importNextSharedAttachment();
            }
            showToast(editing == null
                    ? sourceTemplate == null ? "Task added." : "Task created from template."
                    : "Task updated.");
        } catch (IllegalArgumentException exception) {
            showToast(exception.getMessage());
        }
    }

    private void showDatePicker(String[] selectedDate, Button dateButton) {
        LocalDate initial = selectedDate[0] == null ? LocalDate.now() : LocalDate.parse(selectedDate[0]);
        DatePickerDialog picker = new DatePickerDialog(this, (view, year, month, day) -> {
            selectedDate[0] = String.format(Locale.ROOT, "%04d-%02d-%02d", year, month + 1, day);
            dateButton.setText(dateButtonLabel(selectedDate[0]));
        }, initial.getYear(), initial.getMonthValue() - 1, initial.getDayOfMonth());
        picker.show();
    }

    private String dateButtonLabel(String isoDate) {
        if (isoDate == null) return "Choose a date";
        return DateTimeFormatter.ofPattern("EEE, MMM d, yyyy", Locale.getDefault()).format(LocalDate.parse(isoDate));
    }

    private void showTimePicker(String[] selectedTime, Button timeButton) {
        java.time.LocalTime initial = TaskDuePresets.isTimeOnly(selectedTime[0])
                ? java.time.LocalTime.parse(selectedTime[0]) : java.time.LocalTime.now();
        TimePickerDialog picker = new TimePickerDialog(this, (view, hour, minute) -> {
            selectedTime[0] = String.format(Locale.ROOT, "%02d:%02d", hour, minute);
            timeButton.setText(TaskLogic.formatTime(selectedTime[0]));
        }, initial.getHour(), initial.getMinute(), false);
        picker.show();
    }

    private int reminderIndex(Integer leadMinutes) {
        if (leadMinutes == null) return 0;
        for (int index = 0; index < TaskLogic.REMINDER_LEADS.length; index++) {
            if (TaskLogic.REMINDER_LEADS[index] == leadMinutes) return index + 1;
        }
        return 0;
    }

    private Integer reminderLeadValue(int spinnerIndex) {
        if (spinnerIndex <= 0 || spinnerIndex > TaskLogic.REMINDER_LEADS.length) return null;
        return TaskLogic.REMINDER_LEADS[spinnerIndex - 1];
    }

    private int repeatIndex(String repeatRule) {
        if (repeatRule == null) return 0;
        if (TaskLogic.REPEAT_DAILY.equals(repeatRule)) return 1;
        if (TaskLogic.REPEAT_WEEKLY.equals(repeatRule)) return 2;
        if (TaskLogic.REPEAT_MONTHLY.equals(repeatRule)) return 3;
        if (TaskLogic.REPEAT_WEEKDAYS.equals(repeatRule)) return 4;
        if (TaskLogic.REPEAT_YEARLY.equals(repeatRule)) return 5;
        return 0;
    }

    private String repeatValue(int spinnerIndex) {
        if (spinnerIndex == 1) return TaskLogic.REPEAT_DAILY;
        if (spinnerIndex == 2) return TaskLogic.REPEAT_WEEKLY;
        if (spinnerIndex == 3) return TaskLogic.REPEAT_MONTHLY;
        if (spinnerIndex == 4) return TaskLogic.REPEAT_WEEKDAYS;
        if (spinnerIndex == 5) return TaskLogic.REPEAT_YEARLY;
        return null;
    }

    private String reminderSoundLabel() {
        String uri = getSharedPreferences(TaskReminderScheduler.REMINDER_PREFERENCES, MODE_PRIVATE)
                .getString(TaskReminderScheduler.NOTIFICATION_SOUND_URI_KEY, null);
        return uri == null ? "Notification sound: Default" : "Notification sound: Custom";
    }

    private void showReminderSoundPicker() {
        Intent picker = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
        picker.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_NOTIFICATION);
        picker.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
        picker.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
        picker.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Task reminder sound");
        String existing = getSharedPreferences(TaskReminderScheduler.REMINDER_PREFERENCES, MODE_PRIVATE)
                .getString(TaskReminderScheduler.NOTIFICATION_SOUND_URI_KEY, null);
        if (existing != null) picker.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(existing));
        try {
            startActivityForResult(picker, REQUEST_REMINDER_SOUND);
        } catch (RuntimeException pickerFailed) {
            showToast("The system ringtone picker is not available on this device.");
        }
    }

    private void renderDraftSubtasks(LinearLayout subtasksList, List<Subtask> draftSubtasks) {
        subtasksList.removeAllViews();
        if (draftSubtasks.isEmpty()) {
            subtasksList.addView(text("No subtasks yet.", 12, palette.muted, Typeface.NORMAL));
            return;
        }
        for (int index = 0; index < draftSubtasks.size(); index++) {
            final Subtask subtask = draftSubtasks.get(index);
            final int position = index;
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            CheckBox subtaskCheck = new CheckBox(this);
            subtaskCheck.setText(subtask.title);
            subtaskCheck.setTextColor(subtask.done ? palette.muted : palette.text);
            subtaskCheck.setTextSize(14 * textScale);
            subtaskCheck.setChecked(subtask.done);
            subtaskCheck.setContentDescription((subtask.done ? "Mark subtask as not done: " : "Mark subtask as done: ")
                    + subtask.title);
            subtaskCheck.setOnCheckedChangeListener((button, checked) -> {
                if (checked == subtask.done) return;
                draftSubtasks.set(position, subtask.withDone(checked));
                renderDraftSubtasks(subtasksList, draftSubtasks);
            });
            row.addView(subtaskCheck, new LinearLayout.LayoutParams(0, dp(48), 1f));
            Button removeSubtask = compactButton("Remove", true);
            removeSubtask.setContentDescription("Remove subtask " + subtask.title);
            removeSubtask.setOnClickListener(view -> {
                draftSubtasks.remove(position);
                renderDraftSubtasks(subtasksList, draftSubtasks);
            });
            row.addView(removeSubtask, new LinearLayout.LayoutParams(dp(96), dp(48)));
            subtasksList.addView(row, bottomMargin(dp(4)));
        }
    }

    private void showAddSubtaskDialog(List<Subtask> draftSubtasks, LinearLayout subtasksList) {
        if (draftSubtasks.size() >= TaskLogic.MAX_SUBTASKS) {
            showToast("A task can have at most " + TaskLogic.MAX_SUBTASKS + " subtasks.");
            return;
        }
        EditText input = new EditText(this);
        input.setHint("Subtask name");
        input.setSingleLine(true);
        input.setFilters(new InputFilter[] { new InputFilter.LengthFilter(TaskLogic.MAX_SUBTASK_TITLE) });
        input.setContentDescription("New subtask name");
        new AlertDialog.Builder(this)
                .setTitle("Add subtask")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Add", (dialog, which) -> {
                    String title = input.getText() == null ? "" : input.getText().toString().trim();
                    if (title.isEmpty()) {
                        showToast("Enter a subtask name.");
                        return;
                    }
                    if (title.length() > TaskLogic.MAX_SUBTASK_TITLE) {
                        showToast("Subtasks can be at most " + TaskLogic.MAX_SUBTASK_TITLE + " characters.");
                        return;
                    }
                    draftSubtasks.add(new Subtask(UUID.randomUUID().toString(), title, false));
                    renderDraftSubtasks(subtasksList, draftSubtasks);
                })
                .show();
    }

    private int priorityIndex(String priority) {
        if ("low".equals(priority)) return 0;
        if ("high".equals(priority)) return 2;
        return 1;
    }

    private String priorityValue(int index) {
        if (index == 0) return "low";
        if (index == 2) return "high";
        return "medium";
    }

    private void replaceTask(Task replacement) {
        for (int index = 0; index < tasks.size(); index++) {
            if (tasks.get(index).id.equals(replacement.id)) {
                tasks.set(index, replacement);
                return;
            }
        }
    }

    private void deleteTask(Task task) {
        if (!canEdit() || pendingDeletedTask != null) return;
        int index = -1;
        for (int i = 0; i < tasks.size(); i++) {
            if (tasks.get(i).id.equals(task.id)) { index = i; break; }
        }
        if (index < 0) return;
        pendingDeletedIndex = index;
        pendingDeletedTask = tasks.remove(index);
        pendingAttachmentCleanupTask = pendingDeletedTask;
        pendingAttachmentCleanupSaved = false;
        pendingAttachmentCleanupExpired = false;
        undoMessage.setText("Task deleted.");
        undoBar.setVisibility(View.VISIBLE);
        haptic(undoButton, HapticFeedbackConstants.CONFIRM);
        // Bring focus to Undo so screen-reader and keyboard users can act on the
        // seven-second recovery window without having to find the control.
        undoButton.requestFocus();
        if (undoDismissal != null) mainHandler.removeCallbacks(undoDismissal);
        undoDismissal = this::expireUndoWindow;
        mainHandler.postDelayed(undoDismissal, 7000);
        render();
        saveTasksAsync();
    }

    private void confirmDeleteTask(Task task) {
        new AlertDialog.Builder(this)
                .setTitle("Delete this task?")
                .setMessage("“" + task.title + "” will be removed. You can use Undo for 7 seconds.")
                .setNegativeButton("Keep task", null)
                .setPositiveButton("Delete task", (dialog, which) -> deleteTask(task))
                .show();
    }

    private void undoDelete() {
        if (pendingDeletedTask == null || !canEdit()) return;
        for (Task task : tasks) {
            if (task.id.equals(pendingDeletedTask.id)) {
                pendingAttachmentCleanupTask = null;
                pendingAttachmentCleanupSaved = false;
                pendingAttachmentCleanupExpired = false;
                hideUndoBar();
                return;
            }
        }
        tasks.add(Math.min(pendingDeletedIndex, tasks.size()), pendingDeletedTask);
        pendingAttachmentCleanupTask = null;
        pendingAttachmentCleanupSaved = false;
        pendingAttachmentCleanupExpired = false;
        pendingDeletedTask = null;
        // Buzz before the bar disappears: the button the user just tapped must still be the
        // visible, attached view carrying the confirmation.
        haptic(undoButton, HapticFeedbackConstants.CONFIRM);
        hideUndoBar();
        render();
        saveTasksAsync();
        showToast("Task restored.");
    }

    private void expireUndoWindow() {
        pendingAttachmentCleanupExpired = true;
        hideUndoBar();
        cleanupDeletedAttachmentsIfReady();
    }

    private void cleanupDeletedAttachmentsIfReady() {
        if (pendingAttachmentCleanupTask == null || !pendingAttachmentCleanupSaved
                || !pendingAttachmentCleanupExpired) return;
        pendingAttachmentCleanupTask = null;
        pendingAttachmentCleanupSaved = false;
        pendingAttachmentCleanupExpired = false;
        storageExecutor.execute(() -> {
            try {
                synchronized (AndroidAttachmentStore.transactionLock()) {
                    List<Task> latest = taskStore.load();
                    attachmentStore.cleanupOrphans(attachmentIds(latest));
                }
            } catch (Exception ignored) {
                // A later launch retries cleanup; task metadata is already durably removed.
            }
        });
    }

    private void hideUndoBar() {
        if (undoDismissal != null) mainHandler.removeCallbacks(undoDismissal);
        undoDismissal = null;
        pendingDeletedTask = null;
        if (undoBar != null) undoBar.setVisibility(View.GONE);
    }

    private String themeLabel() {
        if (themeMode == THEME_LIGHT) return "Light";
        if (themeMode == THEME_DARK) return "Dark";
        return "System";
    }

    private void toggleExperienceMode() {
        if (webMode) return;
        powerMode = !powerMode;
        getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit().putBoolean(POWER_MODE_KEY, powerMode).apply();
        activeFilter = TaskLogic.FILTER_ALL;
        searchQuery = "";
        if (searchInput != null) searchInput.setText("");
        pathButton.setText(powerMode ? "Simple mode" : "Power mode");
        pathButton.setContentDescription(powerMode
                ? "Switch to Simple mode. Your tasks will stay the same."
                : "Switch to Power mode for search, filters, and suggestions. Your tasks will stay the same.");
        captureFeedback.setText(powerMode
                ? "Power mode adds search, filters, and ranked task suggestions. It uses the same tasks."
                : "Simple mode shows your tasks without extra filters. Your tasks are unchanged.");
        render();
    }

    private void showPortableBackupDialog() {
        if (!canEdit()) {
            showToast("Encrypted storage must be ready before creating or restoring a backup.");
            return;
        }
        String message = "Create a new encrypted .dmbackup file or add tasks from one. Restore never replaces tasks; repeated imports of the same backup are blocked on this device.\n\n"
                + "Attachment payloads are limited to 20 MiB each and 100 MiB total (100 attachments overall, five per task). The complete archive is limited to 110 MiB, measured from streamed bytes; import does not trust provider size hints.\n\n"
                + "Export uses a randomly generated recovery key shown once. Loss of that key means no restore, and Daymark cannot verify where you save it. No passphrase or online service is used.\n\n"
                + "Task text, attachment names, MIME types and contents are encrypted. The outer format/version, backup ID, record-type flags, record count, exact attachment sizes and opaque task-association tokens remain visible. Daymark has no vendor login, network client, upload or sync; the document provider you choose may be remote and use its own network or sign-in.";
        new AlertDialog.Builder(this)
                .setTitle("Encrypted portable backup")
                .setMessage(message)
                .setItems(new String[] { "Export encrypted backup", "Import backup as new tasks" },
                        (dialog, selected) -> {
                            if (selected == 0) showRecoveryKeyAcknowledgement();
                            else choosePortableImport();
                        })
                .setNegativeButton("Close", null)
                .show();
    }

    private void showRecoveryKeyAcknowledgement() {
        if (!canEdit()) return;
        byte[] key = PortableBackupCodec.newRecoveryKey(new SecureRandom());
        String printable;
        try {
            printable = PortableBackupCodec.encodeRecoveryKey(key);
        } catch (Exception failure) {
            PortableBackupCodec.clear(key);
            showToast("A recovery key could not be generated securely.");
            return;
        }
        pendingRecoveryKey = key;
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(22), dp(8), dp(22), dp(8));
        TextView warning = text("Save this key somewhere separate from the backup file. Anyone with the backup and key can read its contents. If you lose the key, the backup cannot be restored. Daymark does not keep a copy.",
                14, palette.text, Typeface.NORMAL);
        warning.setLineSpacing(dp(3), 1f);
        content.addView(warning, bottomMargin(dp(12)));
        TextView keyView = text(printable, 18, palette.text, Typeface.BOLD);
        keyView.setTextIsSelectable(false);
        keyView.setGravity(Gravity.CENTER);
        keyView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        content.addView(keyView, bottomMargin(dp(12)));
        CheckBox acknowledgement = new CheckBox(this);
        acknowledgement.setText("I saved the key separately. I understand losing it means no restore.");
        acknowledgement.setTextColor(palette.text);
        acknowledgement.setTextSize(14 * textScale);
        content.addView(acknowledgement);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(content);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Save your recovery key")
                .setView(scroll)
                .setNegativeButton("Cancel export", null)
                .setPositiveButton("Continue to create file", null)
                .create();
        Window dialogWindow = dialog.getWindow();
        if (dialogWindow != null) {
            dialogWindow.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
        final boolean[] continueExport = { false };
        dialog.setOnShowListener(ignored -> {
            Button positive = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
            setControlEnabled(positive, false);
            acknowledgement.setOnCheckedChangeListener((button, checked) -> setControlEnabled(positive, checked));
            positive.setOnClickListener(view -> {
                if (!acknowledgement.isChecked()) return;
                continueExport[0] = true;
                dialog.dismiss();
                beginPortableExport(key);
            });
        });
        dialog.setOnDismissListener(ignored -> {
            keyView.setText("");
            Window window = dialog.getWindow();
            if (window != null) window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            if (!continueExport[0]) {
                PortableBackupCodec.clear(key);
                if (pendingRecoveryKey == key) pendingRecoveryKey = null;
            }
        });
        dialog.show();
    }

    private void beginPortableExport(byte[] recoveryKey) {
        if (!canEdit()) {
            PortableBackupCodec.clear(recoveryKey);
            pendingRecoveryKey = null;
            showToast("Encrypted storage is not ready for export.");
            return;
        }
        pendingRecoveryKey = recoveryKey;
        portableBusy = true;
        portableCanCancel = true;
        portableCancelRequested = false;
        cancelAttachmentButton.setText("Cancel backup");
        setControlEnabled(cancelAttachmentButton, true);
        cancelAttachmentButton.setVisibility(View.VISIBLE);
        List<Task> snapshot = new ArrayList<>(tasks);
        storageStatus.setText("Encrypting private backup…");
        storageStatus.setTextColor(palette.muted);
        render();
        storageExecutor.execute(() -> {
            File staged = null;
            Exception failure = null;
            try {
                staged = portableBackupManager.createExportStageFile();
                try (FileOutputStream output = new FileOutputStream(staged)) {
                    PortableBackupCodec.writeArchive(output, recoveryKey, snapshot,
                            (task, attachment) -> attachmentStore.openDecrypted(task.id, attachment.id),
                            new SecureRandom(), () -> portableCancelRequested);
                    output.flush();
                    output.getFD().sync();
                }
            } catch (Exception exception) {
                failure = exception;
            }
            File completedStage = staged;
            Exception error = failure;
            mainHandler.post(() -> {
                if (isFinishing() || isDestroyed()) {
                    if (completedStage != null && completedStage.exists()) completedStage.delete();
                    PortableBackupCodec.clear(recoveryKey);
                    return;
                }
                pendingExportArchive = completedStage;
                if (error != null || completedStage == null) {
                    String reason = portableCancelRequested
                            ? "Backup export cancelled. No task data was changed."
                            : "Daymark could not create a safe encrypted backup. No task data was changed.";
                    finishPortableExport(reason);
                    return;
                }
                storageStatus.setText("Choose a destination for the new backup file…");
                Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);
                picker.setType("application/octet-stream");
                picker.putExtra(Intent.EXTRA_TITLE, "daymark-backup.dmbackup");
                try {
                    startActivityForResult(picker, REQUEST_PORTABLE_EXPORT);
                } catch (android.content.ActivityNotFoundException exception) {
                    finishPortableExport("Android's document picker is not available. No task data was changed.");
                }
            });
        });
    }

    private void writePortableExport(Uri destination, File stagedArchive) {
        portableBusy = true;
        portableCanCancel = true;
        portableCancelRequested = false;
        storageStatus.setText("Writing encrypted backup through Android's document picker…");
        storageStatus.setTextColor(palette.muted);
        render();
        storageExecutor.execute(() -> {
            Exception failure = null;
            OutputStream output = null;
            try (InputStream input = new FileInputStream(stagedArchive)) {
                output = getContentResolver().openOutputStream(destination, "w");
                if (output == null) throw new IOException("The document provider did not open the new file.");
                byte[] buffer = new byte[32 * 1024];
                long copied = 0;
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (portableCancelRequested) throw new IOException("Portable backup cancelled.");
                    if (copied > PortableBackupCodec.MAX_ARCHIVE_BYTES - read) throw new IOException("The encrypted backup exceeded its size limit.");
                    output.write(buffer, 0, read);
                    copied += read;
                }
                if (portableCancelRequested) throw new IOException("Portable backup cancelled.");
                output.flush();
            } catch (Exception exception) {
                failure = exception;
            } finally {
                if (output != null) {
                    try { output.close(); }
                    catch (Exception closeFailure) {
                        if (failure == null) failure = closeFailure;
                        else failure.addSuppressed(closeFailure);
                    }
                }
            }
            Exception error = failure;
            mainHandler.post(() -> {
                if (isFinishing() || isDestroyed()) {
                    if (error != null) deleteCreatedDocument(destination);
                    cleanupPortableExportStage(stagedArchive);
                    PortableBackupCodec.clear(pendingRecoveryKey);
                    pendingRecoveryKey = null;
                    return;
                }
                if (error != null) {
                    boolean removed = deleteCreatedDocument(destination);
                    String detail = portableCancelRequested
                            ? "Backup export cancelled. " : "The encrypted backup could not be written. ";
                    if (!removed) detail += "A partial encrypted document may remain; it contains no plaintext. ";
                    detail += "Task data was not changed.";
                    finishPortableExport(detail);
                } else {
                    finishPortableExport("Encrypted backup saved. Keep its recovery key separate; Daymark does not store it.");
                }
            });
        });
    }

    private void finishPortableExport(String message) {
        cleanupPortableExportStage(pendingExportArchive);
        pendingExportArchive = null;
        PortableBackupCodec.clear(pendingRecoveryKey);
        pendingRecoveryKey = null;
        portableBusy = false;
        portableCanCancel = false;
        portableCancelRequested = false;
        cancelAttachmentButton.setVisibility(View.GONE);
        storageStatus.setText(storageReady ? "Encrypted storage ready" : "Saved tasks unavailable");
        storageStatus.setTextColor(storageReady ? palette.accent : palette.danger);
        render();
        showToast(message);
    }

    private void cleanupPortableExportStage(File stagedArchive) {
        if (stagedArchive != null && stagedArchive.exists()) stagedArchive.delete();
    }

    private boolean deleteCreatedDocument(Uri uri) {
        try { return DocumentsContract.deleteDocument(getContentResolver(), uri); }
        catch (Exception exception) {
            StartupDiagnostics.record(StartupDiagnostics.EXPORT_STAGE_CLEANUP_FAILED, exception);
            return false;
        }
    }

    private void choosePortableImport() {
        if (portableRestoreWorkerActive || portableImportCleanupActive || activePortableImportUri != null) {
            showToast("A backup restore is already being finished. Try again after it completes.");
            return;
        }
        if (pendingPortableImportUri != null) {
            showPortableImportKeyDialog();
            return;
        }
        if (!canEdit()) {
            showToast("Encrypted storage must be ready before restoring a backup.");
            return;
        }
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("*/*");
        picker.putExtra(Intent.EXTRA_MIME_TYPES,
                new String[] { "application/octet-stream", "application/vnd.daymark.dmbackup" });
        try {
            startActivityForResult(picker, REQUEST_PORTABLE_IMPORT);
        } catch (android.content.ActivityNotFoundException exception) {
            showToast("Android's document picker is not available on this device.");
        }
    }

    private boolean retainPortableImportUri(Uri uri, int resultFlags) {
        if (portableRestoreWorkerActive || portableImportCleanupActive || activePortableImportUri != null) {
            showToast("A backup restore is already being finished. Try again after it completes.");
            return false;
        }
        if (pendingPortableImportUri != null) {
            if (pendingPortableImportUri.equals(uri) && pendingPortableImportOperationToken != null
                    && hasPersistedPortableReadGrant(uri)) return true;
            showToast("Finish or cancel the selected backup before choosing another one.");
            return false;
        }
        int readFlag = resultFlags & Intent.FLAG_GRANT_READ_URI_PERMISSION;
        if (uri == null || !android.content.ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())
                || readFlag == 0 || (resultFlags & Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION) == 0) {
            showToast("Android could not keep access to that backup. Choose it again to restore.");
            return false;
        }
        try {
            getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException | IllegalArgumentException failure) {
            showToast("Android could not keep access to that backup. Choose it again to restore.");
            return false;
        }
        if (!hasPersistedPortableReadGrant(uri)) {
            releasePersistablePortableReadGrant(uri);
            showToast("Android could not keep access to that backup. Choose it again to restore.");
            return false;
        }
        PortableImportGrantRecovery.Selection selection;
        try {
            selection = portableBackupManager.recordActivePortableImportUri(uri);
        } catch (IOException journalFailure) {
            // The manager immediately releases only this URI if its durable journal write fails.
            showToast("The restore could not be prepared safely. Reopen Daymark before trying again.");
            return false;
        }
        pendingPortableImportUri = uri;
        pendingPortableImportOperationToken = selection.operationToken;
        return true;
    }

    private PortableImportGrantRecovery.Selection pendingPortableImportSelection() {
        if (pendingPortableImportUri == null || pendingPortableImportOperationToken == null) return null;
        return new PortableImportGrantRecovery.Selection(pendingPortableImportOperationToken,
                pendingPortableImportUri.toString());
    }

    private boolean hasPersistedPortableReadGrant(Uri uri) {
        if (uri == null) return false;
        try {
            for (android.content.UriPermission permission : getContentResolver().getPersistedUriPermissions()) {
                if (uri.equals(permission.getUri()) && permission.isReadPermission()) return true;
            }
        } catch (RuntimeException ignored) {
            // Treat an unavailable grant list as a lost grant and require a fresh picker selection.
        }
        return false;
    }

    private void discardPendingPortableImport() {
        discardPendingPortableImport(null);
    }

    private void discardPendingPortableImport(PortableImportGrantRecovery.Selection expected) {
        PortableImportGrantRecovery.Selection selected = pendingPortableImportSelection();
        if (selected == null || (expected != null && !expected.matches(selected))) return;
        pendingPortableImportUri = null;
        pendingPortableImportOperationToken = null;
        reconcileAndReleasePortableImportSelection(selected);
    }

    private void reconcileAndReleasePortableImportSelection(PortableImportGrantRecovery.Selection selected) {
        if (selected == null) return;
        portableImportCleanupActive = true;
        try {
            storageExecutor.execute(() -> {
                Exception failure = null;
                try {
                    synchronized (AndroidAttachmentStore.transactionLock()) {
                        List<Task> latest = taskStore.load();
                        portableBackupManager.finishPortableImportSelection(selected, latest, attachmentStore);
                    }
                } catch (Exception cleanupFailure) {
                    failure = cleanupFailure;
                }
                Exception result = failure;
                postActivityCallback(() -> {
                    if (result == null) {
                        portableImportCleanupActive = false;
                    } else {
                        showToast("Temporary backup access could not be safely released. Reopen Daymark to recover it.");
                    }
                });
            });
        } catch (RuntimeException schedulingFailure) {
            if (!isFinishing() && !isDestroyed()) {
                showToast("Temporary backup access could not be safely released. Reopen Daymark to recover it.");
            }
        }
    }

    private void releasePersistablePortableReadGrant(Uri uri) {
        if (!hasPersistedPortableReadGrant(uri)) return;
        try {
            getContentResolver().releasePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException | IllegalArgumentException ignored) {
            // A provider may revoke the grant independently; there is no retained app data to clean up.
        }
    }

    private void showPortableImportKeyDialog() {
        PortableImportGrantRecovery.Selection selectedOperation = pendingPortableImportSelection();
        if (selectedOperation == null) return;
        Uri selected = Uri.parse(selectedOperation.uri);
        if (!hasPersistedPortableReadGrant(selected)) {
            pendingPortableImportUri = null;
            pendingPortableImportOperationToken = null;
            reconcileAndReleasePortableImportSelection(selectedOperation);
            showToast("Access to the selected backup was not retained. Choose it again to restore.");
            return;
        }
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(22), dp(8), dp(22), dp(8));
        TextView notice = text("Enter the recovery key for this encrypted backup. Restore adds separate copies with fresh task and attachment IDs; it never replaces existing tasks. Importing the same backup again on this device is blocked.",
                14, palette.text, Typeface.NORMAL);
        notice.setLineSpacing(dp(3), 1f);
        content.addView(notice, bottomMargin(dp(10)));
        EditText keyInput = new EditText(this);
        keyInput.setSingleLine(true);
        keyInput.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
                | android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        keyInput.setFilters(new InputFilter[] { new InputFilter.LengthFilter(100) });
        keyInput.setSaveEnabled(false);
        keyInput.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        keyInput.setHint("Recovery key (DMK1-…)");
        content.addView(keyInput);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(content);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Restore encrypted backup")
                .setView(scroll)
                .setNegativeButton("Cancel", (ignored, which) -> discardPendingPortableImport(selectedOperation))
                .setPositiveButton("Restore as new tasks", null)
                .create();
        dialog.setOnCancelListener(ignored -> {
            if (!isChangingConfigurations()) discardPendingPortableImport(selectedOperation);
        });
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            byte[] key;
            try {
                String entered = keyInput.getText() == null ? "" : keyInput.getText().toString().trim().toUpperCase(Locale.ROOT);
                key = PortableBackupCodec.decodeRecoveryKey(entered);
            } catch (Exception failure) {
                keyInput.setError("Check the recovery key and try again.");
                return;
            }
            keyInput.setText("");
            pendingPortableImportUri = null;
            pendingPortableImportOperationToken = null;
            dialog.dismiss();
            beginPortableRestore(selectedOperation, key);
        }));
        dialog.setOnDismissListener(ignored -> keyInput.setText(""));
        dialog.show();
    }

    private void beginPortableRestore(PortableImportGrantRecovery.Selection selectedOperation, byte[] recoveryKey) {
        Uri selected = Uri.parse(selectedOperation.uri);
        if (!canEdit()) {
            PortableBackupCodec.clear(recoveryKey);
            reconcileAndReleasePortableImportSelection(selectedOperation);
            showToast("Encrypted storage is not ready for restore.");
            return;
        }
        activePortableImportUri = selected;
        activePortableImportOperationToken = selectedOperation.operationToken;
        pendingRecoveryKey = recoveryKey;
        portableBusy = true;
        portableCanCancel = true;
        portableCancelRequested = false;
        cancelAttachmentButton.setText("Cancel restore");
        setControlEnabled(cancelAttachmentButton, true);
        cancelAttachmentButton.setVisibility(View.VISIBLE);
        int originalCount = tasks.size();
        storageStatus.setText("Authenticating and validating the full backup privately…");
        storageStatus.setTextColor(palette.muted);
        render();
        portableRestoreWorkerActive = true;
        PortableImportGrantRecovery.activityRestoreWorkerStarted();
        try {
            storageExecutor.execute(() -> {
                List<Task> restored = null;
                List<Task> currentTasksAfterRestore = null;
                Exception failure = null;
                try {
                    synchronized (AndroidAttachmentStore.transactionLock()) {
                        try (InputStream source = getContentResolver().openInputStream(selected)) {
                            if (source == null) throw new IOException("The selected backup could not be opened.");
                            restored = portableBackupManager.restore(source, recoveryKey, taskStore, attachmentStore,
                                    () -> portableCancelRequested, () -> {
                                        portableCanCancel = false;
                                        mainHandler.post(() -> {
                                            if (isFinishing() || isDestroyed()) return;
                                            cancelAttachmentButton.setText("Finishing restore…");
                                            setControlEnabled(cancelAttachmentButton, false);
                                            storageStatus.setText("Committing encrypted task snapshot…");
                                            storageStatus.setTextColor(palette.muted);
                                        });
                                    });
                        } catch (Exception exception) {
                            failure = exception;
                            PortableBackupCodec.clear(recoveryKey);
                        } finally {
                            try {
                                currentTasksAfterRestore = taskStore.load();
                                portableBackupManager.finishActivePortableImportUri(
                                        selectedOperation, currentTasksAfterRestore, attachmentStore);
                            } catch (Exception cleanupFailure) {
                                if (failure == null) {
                                    failure = new PortableBackupManager.RestoreOutcomeUncertainException(
                                            "The restore URI grant could not be safely reconciled. Reopen Daymark before retrying.",
                                            cleanupFailure);
                                } else {
                                    failure.addSuppressed(cleanupFailure);
                                }
                            }
                        }
                    }
                } finally {
                    PortableBackupCodec.clear(recoveryKey);
                    portableRestoreWorkerActive = false;
                    PortableImportGrantRecovery.activityRestoreWorkerFinished();
                }
                TaskFocusSessionCoordinator.Snapshot focusAfterRestore = null;
                boolean focusWasReconciled = false;
                if (currentTasksAfterRestore != null && focusSessionRuntime != null) {
                    try {
                        focusAfterRestore = focusSessionRuntime.reconcileTasks(currentTasksAfterRestore);
                        focusWasReconciled = true;
                    } catch (Exception focusFailure) {
                        Log.w("DaymarkFocus", "Portable restore committed; focus record reconciliation will retry on next task load", focusFailure);
                    }
                }
            List<Task> result = restored;
            Exception error = failure;
            TaskFocusSessionCoordinator.Snapshot focusResult = focusAfterRestore;
            boolean focusReconciled = focusWasReconciled;
            postActivityCallback(() -> {
                if (activePortableImportUri == selected
                        && selectedOperation.operationToken.equals(activePortableImportOperationToken)) {
                    activePortableImportUri = null;
                    activePortableImportOperationToken = null;
                }
                PortableBackupCodec.clear(pendingRecoveryKey);
                pendingRecoveryKey = null;
                pendingPortableImportUri = null;
                pendingPortableImportOperationToken = null;
                portableBusy = false;
                portableCanCancel = false;
                portableCancelRequested = false;
                cancelAttachmentButton.setVisibility(View.GONE);
                if (focusReconciled) applyFocusSnapshot(focusResult);
                if (error == null && result != null) {
                    tasks.clear();
                    tasks.addAll(result);
                    lastSavedTasks.clear();
                    lastSavedTasks.addAll(result);
                    storageReady = true;
                    storageLoadFailed = false;
                    storageSaveFailed = false;
                    storageFailureDetails = null;
                    storageStatus.setText("Encrypted storage ready");
                    storageStatus.setTextColor(palette.accent);
                    int added = Math.max(0, result.size() - originalCount);
                    showToast(added == 0 ? "Backup checked. It contained no new tasks." : "Restored " + added + " tasks as new copies.");
                } else if (error instanceof PortableBackupManager.RestoreOutcomeUncertainException) {
                    storageReady = false;
                    storageLoadFailed = true;
                    storageSaveFailed = true;
                    storageStatus.setText("Restore outcome not verified · reopen Daymark");
                    storageStatus.setTextColor(palette.danger);
                    captureFeedback.setText("Restore commit status could not be verified. Editing is paused; reopen Daymark to reconcile the encrypted snapshot and restore journal.");
                    showToast("Restore outcome could not be verified. Reopen Daymark before retrying.");
                } else {
                    storageStatus.setText(storageReady ? "Encrypted storage ready" : "Saved tasks unavailable");
                    storageStatus.setTextColor(storageReady ? palette.accent : palette.danger);
                    showToast(portableRestoreFailure(error));
                }
                render();
            });
            });
        } catch (RuntimeException schedulingFailure) {
            portableRestoreWorkerActive = false;
            PortableImportGrantRecovery.activityRestoreWorkerFinished();
            PortableBackupCodec.clear(recoveryKey);
            activePortableImportUri = null;
            activePortableImportOperationToken = null;
            reconcileAndReleasePortableImportSelection(selectedOperation);
            pendingRecoveryKey = null;
            showToast("The restore did not start. Reopen Daymark to recover its temporary document access.");
        }
    }

    private String portableRestoreFailure(Exception failure) {
        if (portableCancelRequested || (failure != null && failure.getMessage() != null
                && failure.getMessage().toLowerCase(Locale.ROOT).contains("cancelled"))) {
            return "Restore cancelled. Existing tasks were not replaced.";
        }
        if (failure != null && failure.getMessage() != null
                && failure.getMessage().toLowerCase(Locale.ROOT).contains("already imported")) {
            return "This backup was already imported on this device; repeated restore was blocked.";
        }
        return "Backup was not restored. It may be damaged, unsupported, or paired with the wrong recovery key; existing tasks were not replaced.";
    }

    private void requestOperationCancel() {
        if (portableBusy) {
            if (!portableCanCancel) {
                showToast("The restore is committing its task snapshot and can no longer be cancelled.");
                return;
            }
            portableCancelRequested = true;
            cancelAttachmentButton.setText("Cancelling…");
            setControlEnabled(cancelAttachmentButton, false);
            return;
        }
        requestAttachmentCancel();
    }

    private void showIntegrationCatalogDialog() {
        IntegrationCatalogPanel panel = new IntegrationCatalogPanel(this, null);
        int availableHeight = getResources().getDisplayMetrics().heightPixels - dp(160);
        int panelHeight = Math.max(dp(360), Math.min(dp(560), availableHeight));
        panel.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, panelHeight));
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Apps & services")
                .setView(panel)
                .setNegativeButton("Close", null)
                .create();
        panel.setListener(entry -> {
            dialog.dismiss();
            useIntegrationCatalogEntry(entry);
        });
        dialog.show();
    }

    private void useIntegrationCatalogEntry(IntegrationCatalog.Entry entry) {
        if (entry == null || !entry.canConnect()) {
            showToast("This integration is not available in this build.");
            return;
        }
        switch (entry.id) {
            case "android.share.text":
                showInfo("Share into Daymark",
                        "Open any app, choose Share, and select Daymark. Shared text opens a reviewable task draft. "
                                + "Shared files are attached only after you review and save the new task.");
                return;
            case "android.documents.import":
                showIntegrationTaskPicker(false);
                return;
            case "android.attachments.open":
                showIntegrationTaskPicker(true);
                return;
            default:
                showToast("This integration does not have an action in this build yet.");
        }
    }

    private void showIntegrationTaskPicker(boolean manageAttachments) {
        if (!canEdit()) {
            showToast("Unlock encrypted tasks before using this integration.");
            return;
        }
        List<Task> candidates = new ArrayList<>();
        for (Task task : tasks) {
            if (manageAttachments ? !task.attachments.isEmpty()
                    : AttachmentLogic.canAddToTask(task, tasks)) {
                candidates.add(task);
            }
        }
        if (candidates.isEmpty()) {
            showToast(manageAttachments
                    ? "No tasks have attachments to open yet."
                    : "Create a task before importing a document.");
            return;
        }
        String[] labels = new String[candidates.size()];
        for (int index = 0; index < candidates.size(); index++) {
            Task task = candidates.get(index);
            labels[index] = task.title + (manageAttachments
                    ? " · " + task.attachments.size() + " files" : "");
        }
        new AlertDialog.Builder(this)
                .setTitle(manageAttachments ? "Choose a task's attachments" : "Attach a document to a task")
                .setItems(labels, (dialog, which) -> {
                    if (which < 0 || which >= candidates.size()) return;
                    Task latest = findTask(candidates.get(which).id);
                    if (latest == null) {
                        showToast("That task is no longer available.");
                    } else if (manageAttachments) {
                        showAttachmentManager(latest);
                    } else {
                        openAttachmentPicker(latest.id);
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showSettingsDialog() {
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(4), dp(16), dp(8));

        TextView intro = text(
                "Make Daymark feel right, manage your data, and open power features when you need them.",
                13, palette.muted, Typeface.NORMAL);
        intro.setLineSpacing(dp(2), 1f);
        content.addView(intro, bottomMargin(dp(12)));

        addSettingsSection(content, "PERSONALIZE");
        addSettingsRow(content, "Appearance", themeLabel(),
                () -> showThemePicker());
        addSettingsRow(content, "Text size", textSizeLabel(),
                () -> showTextSizePicker());
        addSettingsRow(content, "High contrast", highContrast ? "On · stronger contrast" : "Off · standard colors",
                () -> toggleHighContrast());

        addSettingsSection(content, "ACCESSIBILITY & DATA");
        addSettingsRow(content, "Accessibility", "Screen reader and motion support",
                () -> showScreenReaderInfo());
        addSettingsRow(content, "Permission status", permissionStatusLabel(),
                () -> showPermissionStatus());
        addSettingsRow(content, "Encrypted backup & restore", "Export or add tasks from a .dmbackup file",
                () -> showPortableBackupDialog());

        addSettingsSection(content, "CONNECTIONS");
        addSettingsRow(content, "Apps & services", "Search supported app handoffs and planned integrations",
                () -> showIntegrationCatalogDialog());

        addSettingsSection(content, "TASK TOOLS");
        addSettingsRow(content, "Task templates", "Save and reuse local encrypted task templates",
                () -> showTaskTemplatesDialog());

        addSettingsSection(content, "NOTIFICATIONS");
        addSettingsRow(content, "Reminder notifications", notificationStatusLabel(),
                () -> openNotificationSettings());
        addSettingsRow(content, "Send a test notification", "Check that reminders reach your shade",
                () -> sendTestNotification());

        addSettingsSection(content, "POWER FEATURES");
        addSettingsRow(content, "Keyboard shortcuts", "Physical keyboard and Chromebook chords",
                () -> showKeyboardShortcutsDialog());
        addSettingsRow(content, "Check for updates", "Check the signed sideload release channel",
                () -> checkForUpdates(true));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setClipToPadding(false);
        scroll.addView(content);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Settings")
                .setView(scroll)
                .setNegativeButton("Done", null)
                .create();
        content.setAlpha(0f);
        content.setTranslationY(dp(8));
        dialog.show();
        content.animate().alpha(1f).translationY(0f).setDuration(160L).start();
    }

    private void addSettingsSection(LinearLayout parent, String label) {
        TextView heading = text(label, 10, palette.muted, Typeface.BOLD);
        heading.setLetterSpacing(0.12f);
        heading.setPadding(dp(3), dp(12), dp(3), dp(5));
        parent.addView(heading);
    }

    /**
     * One field that searches tasks and runs the few global commands, so a keyboard user never
     * has to leave the home row. Results are ranked by {@link CommandPalette} and bounded; the
     * fixed commands only appear while the query is empty.
     */
    private void showCommandPalette() {
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(4));

        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setTextSize(15 * textScale);
        input.setHint("Search tasks or run a command");
        input.setContentDescription("Command palette search");
        input.setBackground(shape(palette.surfaceAlt, 14, palette.line));
        input.setPadding(dp(12), dp(8), dp(12), dp(8));
        content.addView(input, bottomMargin(dp(8)));

        LinearLayout results = new LinearLayout(this);
        results.setOrientation(LinearLayout.VERTICAL);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(results);
        content.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(320)));

        final AlertDialog[] holder = new AlertDialog[1];
        Runnable refresh = () -> {
            results.removeAllViews();
            String query = input.getText() == null ? "" : input.getText().toString();
            List<Task> matches = CommandPalette.matchingTasks(tasks, query,
                    CommandPalette.MAX_RESULTS);
            for (Task task : matches) {
                String detail = (task.completed ? "Completed · " : "") + dueLabelForDate(task.dueDate);
                addSettingsRow(results, task.title, detail, () -> {
                    if (holder[0] != null) holder[0].dismiss();
                    showTaskEditor(task);
                });
            }
            if (query.trim().isEmpty()) {
                addSettingsRow(results, "New task", "Open the full editor", () -> {
                    if (holder[0] != null) holder[0].dismiss();
                    showTaskEditor(null);
                });
                addSettingsRow(results, "Open settings", "Appearance, data and power features", () -> {
                    if (holder[0] != null) holder[0].dismiss();
                    showSettingsDialog();
                });
                addSettingsRow(results, "Open browser", "Switch to the Web workspace", () -> {
                    if (holder[0] != null) holder[0].dismiss();
                    setWebMode(true);
                });
            }
            if (results.getChildCount() == 0) {
                TextView empty = text("No matching tasks.", 12, palette.muted, Typeface.NORMAL);
                empty.setPadding(dp(4), dp(12), dp(4), dp(12));
                results.addView(empty);
            }
        };
        input.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { refresh.run(); }
            @Override public void afterTextChanged(Editable s) { }
        });
        refresh.run();
        holder[0] = new AlertDialog.Builder(this)
                .setTitle("Commands")
                .setView(content)
                .setNegativeButton("Close", null)
                .show();
        input.requestFocus();
    }

    /** Lists the chords {@link KeyShortcuts} actually handles, so they are discoverable. */
    private void showKeyboardShortcutsDialog() {
        String[][] shortcuts = {
                { "Ctrl + Shift + P", "Open the command palette" },
                { "Ctrl + K", "Jump to quick add" },
                { "Ctrl + F", "Find a task, or search the page in the browser" },
                { "Ctrl + L", "Jump to task search, or to the browser address bar" },
                { "Ctrl + T", "Open a new browser tab" },
                { "Ctrl + W", "Close the current browser tab" },
                { "Ctrl + R", "Reload the current page" },
                { "Esc", "Clear the search and tag filter" },
        };
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(18), dp(8), dp(18), dp(8));
        TextView intro = text("These work with a physical keyboard or a Chromebook. "
                + "Browser chords only act while the Web workspace is open.", 12,
                palette.muted, Typeface.NORMAL);
        intro.setLineSpacing(dp(2), 1f);
        content.addView(intro, bottomMargin(dp(10)));
        for (String[] shortcut : shortcuts) {
            LinearLayout row = horizontalCard(palette.surface);
            row.setPadding(dp(12), dp(10), dp(12), dp(10));
            row.setContentDescription(shortcut[0] + ". " + shortcut[1]);
            TextView chord = text(shortcut[0], 13, palette.accent, Typeface.BOLD);
            chord.setMinWidth(dp(96));
            row.addView(chord, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            TextView meaning = text(shortcut[1], 12, palette.text, Typeface.NORMAL);
            LinearLayout.LayoutParams meaningParams = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            meaningParams.leftMargin = dp(10);
            row.addView(meaning, meaningParams);
            content.addView(row, bottomMargin(dp(6)));
        }
        ScrollView scroll = new ScrollView(this);
        scroll.addView(content);
        new AlertDialog.Builder(this)
                .setTitle("Keyboard shortcuts")
                .setView(scroll)
                .setPositiveButton("Done", null)
                .show();
    }

    private void addSettingsRow(LinearLayout parent, String title, String subtitle, Runnable action) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(12), dp(10), dp(12), dp(10));
        row.setBackground(pressable(palette.surface, 16, palette.line,
                palette.text, palette.muted));
        row.setClickable(true);
        row.setFocusable(true);
        row.setContentDescription(title + ". " + subtitle);
        LinearLayout copy = new LinearLayout(this);
        copy.setOrientation(LinearLayout.VERTICAL);
        TextView heading = text(title, 14, palette.text, Typeface.BOLD);
        TextView detail = text(subtitle, 12, palette.muted, Typeface.NORMAL);
        detail.setLineSpacing(dp(1), 1f);
        copy.addView(heading);
        copy.addView(detail, topMargin(dp(3)));
        row.addView(copy, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView arrow = text("›", 24, palette.muted, Typeface.NORMAL);
        arrow.setGravity(Gravity.CENTER);
        row.addView(arrow, new LinearLayout.LayoutParams(dp(28), ViewGroup.LayoutParams.WRAP_CONTENT));
        row.setOnClickListener(view -> action.run());
        parent.addView(row, bottomMargin(dp(6)));
    }

    private void showThemePicker() {
        String[] themes = { "Follow device settings", "Light", "Dark" };
        new AlertDialog.Builder(this)
                .setTitle("Appearance")
                .setSingleChoiceItems(themes, themeMode, (dialog, selected) -> {
                    themeMode = selected;
                    getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit().putInt(THEME_KEY, themeMode).apply();
                    dialog.dismiss();
                    recreate();
                })
                .setPositiveButton("Done", null)
                .show();
    }

    private String textSizeLabel() {
        if (textSizeMode == 0) return "Compact";
        if (textSizeMode == 2) return "Extra large";
        return "Standard";
    }

    private void showTextSizePicker() {
        String[] sizes = { "Compact", "Standard", "Extra large" };
        new AlertDialog.Builder(this)
                .setTitle("Text size")
                .setSingleChoiceItems(sizes, textSizeMode, (dialog, selected) -> {
                    textSizeMode = selected;
                    textScale = TextScalePolicy.combined(
                            selected == 0 ? 0.9f : selected == 2 ? 1.25f : 1.0f,
                            getResources().getConfiguration().fontScale);
                    getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit()
                            .putInt(TEXT_SIZE_KEY, textSizeMode).apply();
                    dialog.dismiss();
                    recreate();
                })
                .setPositiveButton("Done", null)
                .show();
    }

    private void toggleHighContrast() {
        highContrast = !highContrast;
        getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit()
                .putBoolean(HIGH_CONTRAST_KEY, highContrast).apply();
        recreate();
    }

    private void showLanguageInfo() {
        showInfo("Language", "This prototype's screen text is English only. Dates and number formatting follow your device language. Other translations are not bundled yet.");
    }

    private void showScreenReaderInfo() {
        showInfo("Screen reader support", "Buttons and task controls have spoken labels, and this screen uses native Android controls. TalkBack and other screen readers are provided by Android under Accessibility settings.");
    }

    private void showReducedMotionInfo() {
        showInfo("Reduced motion", "This version has no looping or auto-playing animation. Android system controls still apply to platform dialogs and touch feedback; there is no separate in-app motion switch.");
    }

    @SuppressWarnings("deprecation")
    private PackageInfo readPermissionPackageInfo() throws PackageManager.NameNotFoundException {
        return getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_PERMISSIONS);
    }

    private String permissionStatusLabel() {
        try {
            String[] requested = readPermissionPackageInfo().requestedPermissions;
            if (requested == null || requested.length == 0) return "None needed";
            if (requested.length == 1 && "android.permission.INTERNET".equals(requested[0])) return "Browser only";
            return requested.length + " declared";
        } catch (Exception ignored) {
            return "Unavailable";
        }
    }

    private void showPermissionStatus() {
        String message;
        try {
            String[] requested = readPermissionPackageInfo().requestedPermissions;
            if (requested == null || requested.length == 0) {
                message = "Status: no Android permissions are declared by this version.\n\n"
                        + "Task capture, editing, completion, deletion, and encrypted on-device storage need no permission. The browser needs INTERNET to load pages; if it is absent, Web mode cannot connect. Daymark does not show a runtime permission prompt when it opens.\n\n"
                        + "No task synchronization or background search is enabled. Special app access would open Android Settings. An ordinary app cannot grant signature-only or privileged permissions. Daymark does not request root or superuser access.";
            } else {
                StringBuilder details = new StringBuilder("Permissions declared by this app:\n");
                boolean internetDeclared = false;
                boolean notificationRemindersDeclared = false;
                for (String permission : requested) {
                    details.append("• ").append(permission).append('\n');
                    if ("android.permission.INTERNET".equals(permission)) internetDeclared = true;
                    if ("android.permission.POST_NOTIFICATIONS".equals(permission)) notificationRemindersDeclared = true;
                }
                if (internetDeclared) {
                    details.append("\nINTERNET is used for embedded browser requests only after you tap Go or choose a listed site. It does not synchronize tasks or copy task text automatically. Open pages may contact their own or third-party endpoints, which may log requests.");
                }
                if (notificationRemindersDeclared) {
                    details.append("\n\nPOST_NOTIFICATIONS (Android 13+), RECEIVE_BOOT_COMPLETED, and VIBRATE exist only for task reminders. The notification permission is requested only when you enable a reminder, never at app open; if it is denied, in-app reminder dialogs still work. Alarms are inexact, so Doze or battery saver may delay a notification. The boot receiver only reschedules Daymark's own reminder alarms after a restart. No reminder text leaves the device.");
                }
                details.append("\nThis screen reports manifest declarations; it does not request or grant access. INTERNET is a normal permission and does not show a runtime prompt. Other runtime permission requests must follow a user action for the feature that needs them.");
                message = details.toString();
            }
        } catch (Exception ignored) {
            message = "Permission status could not be read. No permission was requested by this screen.";
        }
        showInfo("Permission status", message);
    }

    private void checkForUpdates(boolean manual) {
        boolean publisherConfigured = UpdaterPublisherConfig.isUpdaterConfigured();
        if (!UpdaterCore.isNetworkCheckAllowed(hasInternetPermission(), publisherConfigured)) {
            if (manual) {
                String reason = !BuildConfig.UPDATER_ENABLED
                        ? "Update checks are available only in the GitHub sideload distribution."
                        : publisherConfigured
                        ? "This build does not declare the Internet permission."
                        : "Update checks are disabled for this build; a release build and trusted publisher signing certificate are required.";
                showInfo("Updates unavailable", reason + " No network request was made. "
                        + "Your tasks remain available offline.");
            }
            return;
        }
        if (updateCheckRunning) {
            if (manual) Toast.makeText(this, "An update check is already running.", Toast.LENGTH_SHORT).show();
            return;
        }
        SharedPreferences preferences = getSharedPreferences(PREFERENCES, MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long lastCheck = preferences.getLong(LAST_UPDATE_CHECK_KEY, 0L);
        if (!UpdaterCore.shouldCheck(lastCheck, now, manual)) return;
        updateCheckRunning = true;
        preferences.edit().putLong(LAST_UPDATE_CHECK_KEY, now).apply();
        updaterExecutor.execute(() -> {
            UpdaterCore.CheckResult result = null;
            UpdaterCore.UpdateException failure = null;
            try {
                long installedVersionCode = currentVersionCode();
                result = UpdaterCore.check(new GitHubReleaseClient(), getPackageName(), installedVersionCode);
            } catch (UpdaterCore.UpdateException exception) {
                failure = exception;
            } catch (Exception exception) {
                failure = new UpdaterCore.UpdateException(UpdaterCore.Failure.HTTP,
                        "Update metadata could not be read.", exception);
            }
            final UpdaterCore.CheckResult checked = result;
            final UpdaterCore.UpdateException error = failure;
            mainHandler.post(() -> {
                updateCheckRunning = false;
                if (!activityResumed || isFinishing() || isDestroyed()) return;
                if (error != null) {
                    if (manual) showInfo("Update check", updateFailureMessage(error));
                    return;
                }
                if (checked == null || checked.status == UpdaterCore.CheckStatus.NO_UPDATE) {
                    if (manual) showInfo("Update check", "No newer stable Daymark release was found. The app remains usable offline.");
                    return;
                }
                String dismissedTag = preferences.getString(DISMISSED_UPDATE_TAG_KEY, "");
                if (!manual && checked.release.tag.equals(dismissedTag)) return;
                showUpdateDetails(checked.release);
            });
        });
    }

    private boolean hasInternetPermission() {
        return getPackageManager().checkPermission(Manifest.permission.INTERNET, getPackageName())
                == PackageManager.PERMISSION_GRANTED;
    }

    @SuppressWarnings("deprecation")
    private long currentVersionCode() throws PackageManager.NameNotFoundException {
        PackageInfo packageInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
        return Build.VERSION.SDK_INT >= 28 ? packageInfo.getLongVersionCode() : packageInfo.versionCode;
    }

    private String updateFailureMessage(UpdaterCore.UpdateException error) {
        switch (error.failure) {
            case OFFLINE:
                return "GitHub could not be reached. Check your connection and try Check now later. Daymark tasks remain available offline.";
            case RATE_LIMITED:
                return "GitHub is rate-limiting update checks. Wait before trying Check now again. Daymark tasks remain available.";
            case NETWORK_POLICY:
                return "Wi-Fi only was selected. Connect to Wi-Fi or explicitly allow mobile data before downloading. No APK was saved.";
            case INVALID_METADATA:
                return "GitHub release metadata could not be validated. No APK was downloaded. Details: "
                        + (error.getMessage() == null ? "unknown metadata validation error" : error.getMessage());
            case INCOMPATIBLE_INSTALL:
                return "This installed Daymark package cannot be updated by the current release channel. "
                        + "Your existing app and encrypted tasks are untouched. Do not uninstall it; "
                        + "a compatible migration path is required.";
            case HTTP:
                return "GitHub did not return a usable release response. No APK was downloaded.";
            case APK_MISMATCH:
                return "The downloaded APK did not match the release metadata or Daymark package/version. Nothing was installed.";
            case SIGNER_MISMATCH:
                return "The release signing certificate did not exactly match this installed app and publisher configuration. Nothing was installed. Do not uninstall Daymark; encrypted local tasks may be lost.";
            case DOWNLOAD:
                return "The APK download did not complete. Nothing was installed; Daymark tasks remain available.";
            case CANCELLED:
                return "The APK download was cancelled. No verified APK was saved; Daymark tasks remain available.";
            default:
                return "The update check could not be completed. No APK was downloaded.";
        }
    }

    private void showUpdateDetails(UpdaterCore.Release release) {
        boolean updaterConfigured = BuildConfig.UPDATER_ENABLED
                && UpdaterPublisherConfig.isUpdaterConfigured() && hasInternetPermission();
        String message = "Version " + release.versionName + "\n"
                + release.name + "\n\n"
                + (release.notes.trim().isEmpty() ? "No release notes were provided." : release.notes.trim())
                + "\n\nAPK size: " + NumberFormat.getIntegerInstance(Locale.getDefault()).format(release.apkSizeBytes)
                + " bytes. Choose Wi-Fi only (the default) or explicitly allow mobile data below. No APK is downloaded until you choose Download and verify."
                + "\n\nDaymark sends no task data or history in an update request. Update checks contact the fixed public GitHub Releases endpoint only while the app is foregrounded or when you choose Check now."
                + "\n\nAfter verification, you choose where to save the APK and open it yourself from Files if you want to continue. Daymark does not open an installer or install it; Android controls any install-source approval and final confirmation."
                + "\n\nDo not uninstall to work around a signing mismatch; encrypted local tasks may be lost.";
        AlertDialog.Builder dialog = new AlertDialog.Builder(this)
                .setTitle("Update available")
                .setMessage(message);
        if (updaterConfigured) {
            boolean[] allowMobileData = { false };
            dialog.setSingleChoiceItems(new String[] { "Wi-Fi only (recommended)", "Allow mobile data" }, 0,
                    (choiceDialog, selected) -> allowMobileData[0] = selected == 1);
            dialog.setPositiveButton("Download and verify",
                    (ignored, which) -> beginUpdateDownload(release, allowMobileData[0]));
            dialog.setNegativeButton("Cancel", null);
            dialog.setNeutralButton("Dismiss release", (ignored, which) -> rememberDismissedRelease(release.tag));
        } else {
            dialog.setPositiveButton("OK", (ignored, which) -> rememberDismissedRelease(release.tag));
            dialog.setNegativeButton("Close", null);
        }
        dialog.show();
    }

    private void beginUpdateDownload(UpdaterCore.Release release, boolean allowMobileData) {
        if (updateTransferRunning) {
            Toast.makeText(this, "An update download is already running.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!BuildConfig.UPDATER_ENABLED || !UpdaterPublisherConfig.isUpdaterConfigured()
                || !hasInternetPermission()) {
            showInfo("Update unavailable", "The GitHub sideload build, Internet access, and a protected publisher signer are required. No APK was downloaded; tasks remain usable.");
            return;
        }
        try {
            updaterRecoveryStore.recordPending(release);
        } catch (Exception exception) {
            showInfo("Update not started", "A prior verified update must be recovered or explicitly discarded before another download. No APK was downloaded.");
            return;
        }
        updateTransferRunning = true;
        GitHubApkDownloader downloader = new GitHubApkDownloader(getApplicationContext(), allowMobileData,
                () -> UpdaterNetworkAccess.isWifiConnected(getApplicationContext()));
        activeUpdateDownloader = downloader;
        updateDownloadDialog = new AlertDialog.Builder(this)
                .setTitle("Downloading and verifying")
                .setMessage("The APK is being downloaded to temporary app storage. Cancel stops active transfer or verification. A fully verified APK remains private until you choose Save or Discard.")
                .setNegativeButton("Cancel", (dialog, which) -> downloader.cancel())
                .create();
        updateDownloadDialog.setCancelable(false);
        updateDownloadDialog.show();
        Toast.makeText(this, allowMobileData
                ? "Downloading and verifying the APK using the network you allowed."
                : "Downloading and verifying the APK over Wi-Fi only.", Toast.LENGTH_LONG).show();
        updaterExecutor.execute(() -> {
            UpdaterCore.VerificationResult result = null;
            UpdaterCore.UpdateException failure = null;
            try {
                AndroidApkVerifier verifier = new AndroidApkVerifier(getApplicationContext());
                String installedSigner = verifier.installedSignerSha256();
                result = UpdaterCore.downloadAndVerify(release,
                        getPackageName(), currentVersionCode(), Build.VERSION.SDK_INT,
                        installedSigner, UpdaterPublisherConfig.PUBLISHER_SIGNER_SHA256,
                        consentedRelease -> true,
                        downloader, verifier);
            } catch (UpdaterCore.UpdateException exception) {
                failure = exception;
            } catch (Exception exception) {
                failure = new UpdaterCore.UpdateException(UpdaterCore.Failure.APK_MISMATCH,
                        "Downloaded update could not be safely verified.", exception);
            }
            if (failure != null || (result != null && result.status == UpdaterCore.VerificationStatus.CANCELLED)) {
                try { updaterRecoveryStore.clearIfNoVerifiedArtifact(release); }
                catch (Exception exception) { StartupDiagnostics.record(StartupDiagnostics.UPDATER_RECOVERY_CLEAR_FAILED, exception); }
            }
            final UpdaterCore.VerificationResult completedResult = result;
            final UpdaterCore.UpdateException completedFailure = failure;
            mainHandler.post(() -> {
                updateTransferRunning = false;
                if (updateDownloadDialog != null && updateDownloadDialog.isShowing()) {
                    updateDownloadDialog.dismiss();
                }
                updateDownloadDialog = null;
                if (activeUpdateDownloader == downloader) activeUpdateDownloader = null;
                if (!activityResumed || isFinishing() || isDestroyed()) {
                    // A verified result remains paired with its persistent recovery record.
                    return;
                }
                if (completedFailure != null) {
                    showInfo(completedFailure.failure == UpdaterCore.Failure.CANCELLED
                            ? "Download cancelled" : "Update verification failed",
                            updateFailureMessage(completedFailure));
                } else if (completedResult != null
                        && completedResult.status == UpdaterCore.VerificationStatus.VERIFIED
                        && completedResult.verifiedApk != null) {
                    offerManualApkSave(release, completedResult.verifiedApk);
                } else {
                    showInfo("Verification cancelled", "No update was installed. The existing app and encrypted tasks remain unchanged.");
                }
            });
        });
    }

    /** Revalidate any retained artifact before offering it; no verified cache file is swept at startup. */
    private boolean recoverPendingVerifiedUpdate() {
        if (updaterRecoveryStore == null || recoveryPromptShowing) return recoveryPromptShowing;
        boolean hasRecord = updaterRecoveryStore.hasPendingRecord();
        if (!hasRecord) {
            try {
                List<File> orphanedArtifacts = updaterRecoveryStore.listVerifiedArtifacts();
                if (!orphanedArtifacts.isEmpty()) {
                    offerUnrecoverableArtifact(orphanedArtifacts.get(0));
                    return true;
                }
            } catch (IOException exception) { StartupDiagnostics.record(StartupDiagnostics.UPDATER_ARTIFACT_LIST_FAILED, exception); }
            return false;
        }
        if (recoveryCheckRunning) return true;
        recoveryCheckRunning = true;
        updaterExecutor.execute(() -> {
            UpdaterRecoveryStore.PendingUpdate pending = null;
            UpdaterCore.UpdateException failure = null;
            boolean unreadableRecord = false;
            try {
                pending = updaterRecoveryStore.readPending();
                if (pending != null && !pending.verifiedApk.isFile()) {
                    updaterRecoveryStore.clearIfNoVerifiedArtifact(pending.release);
                    pending = null;
                } else if (pending != null) {
                    AndroidApkVerifier verifier = new AndroidApkVerifier(getApplicationContext());
                    UpdaterCore.verifyDownloadedArtifact(pending.release, pending.verifiedApk,
                            getPackageName(), currentVersionCode(), Build.VERSION.SDK_INT,
                            verifier.installedSignerSha256(),
                            UpdaterPublisherConfig.PUBLISHER_SIGNER_SHA256, verifier);
                }
            } catch (UpdaterCore.UpdateException exception) {
                failure = exception;
                unreadableRecord = pending == null;
            } catch (Exception exception) {
                failure = new UpdaterCore.UpdateException(UpdaterCore.Failure.APK_MISMATCH,
                        "Retained update could not be safely revalidated.", exception);
                unreadableRecord = pending == null;
            }
            final UpdaterRecoveryStore.PendingUpdate recovered = pending;
            final UpdaterCore.UpdateException recoveryFailure = failure;
            final boolean recoveryRecordUnreadable = unreadableRecord;
            mainHandler.post(() -> {
                recoveryCheckRunning = false;
                if (!activityResumed || isFinishing() || isDestroyed()) return;
                if (recovered != null) {
                    if (recoveryFailure == null) offerManualApkSave(recovered.release, recovered.verifiedApk);
                    else offerInvalidRecovery(recovered);
                } else if (recoveryRecordUnreadable) {
                    offerUnreadableRecoveryRecord();
                } else if (!recoverPendingVerifiedUpdate()) {
                    checkForUpdates(false);
                }
            });
        });
        return true;
    }

    private void offerInvalidRecovery(UpdaterRecoveryStore.PendingUpdate pending) {
        if (recoveryPromptShowing) return;
        recoveryPromptShowing = true;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Update recovery not verified")
                .setMessage("The retained APK no longer matches its stored digest, package, version, or signer expectations. It will not be offered for saving or opening. Keep it in private storage or explicitly discard it.")
                .setPositiveButton("Discard retained APK", (ignored, which) -> discardVerifiedUpdate(pending.release))
                .setNegativeButton("Keep for now", null)
                .setCancelable(false)
                .create();
        dialog.setOnDismissListener(ignored -> recoveryPromptShowing = false);
        dialog.show();
    }

    private void offerUnreadableRecoveryRecord() {
        try {
            List<File> artifacts = updaterRecoveryStore.listVerifiedArtifacts();
            if (!artifacts.isEmpty()) {
                offerUnrecoverableArtifact(artifacts.get(0));
                return;
            }
        } catch (IOException exception) { StartupDiagnostics.record(StartupDiagnostics.UPDATER_ARTIFACT_LIST_FAILED, exception); }
        if (recoveryPromptShowing) return;
        recoveryPromptShowing = true;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Update recovery unavailable")
                .setMessage("The retained update record could not be validated and no APK will be offered. Clear only the invalid recovery record, or keep it for now?")
                .setPositiveButton("Clear invalid record", (ignored, which) -> {
                    try { updaterRecoveryStore.clearInvalidRecordAfterUserChoice(); }
                    catch (IOException exception) {
                        showInfo("Recovery record retained", "The invalid update record could not be cleared safely.");
                    }
                })
                .setNegativeButton("Keep for now", null)
                .setCancelable(false)
                .create();
        dialog.setOnDismissListener(ignored -> recoveryPromptShowing = false);
        dialog.show();
    }

    private void offerUnrecoverableArtifact(File artifact) {
        if (recoveryPromptShowing) return;
        recoveryPromptShowing = true;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Retained APK needs review")
                .setMessage("A verified-cache APK has no readable recovery metadata, so Daymark cannot safely offer it for saving or opening. It will remain in private storage unless you explicitly discard it.")
                .setPositiveButton("Discard retained APK", (ignored, which) -> {
                    try {
                        updaterRecoveryStore.discardOrphanAfterUserChoice(artifact);
                        Toast.makeText(this, "Retained APK discarded. Nothing was installed.", Toast.LENGTH_LONG).show();
                    } catch (IOException exception) {
                        showInfo("APK retained", "The retained update could not be discarded safely.");
                    }
                    mainHandler.post(() -> {
                        if (activityResumed && !recoverPendingVerifiedUpdate()) checkForUpdates(false);
                    });
                })
                .setNegativeButton("Keep for now", null)
                .setCancelable(false)
                .create();
        dialog.setOnDismissListener(ignored -> recoveryPromptShowing = false);
        dialog.show();
    }

    @SuppressWarnings("deprecation")
    private void offerManualApkSave(UpdaterCore.Release release, File verifiedApk) {
        if (recoveryPromptShowing) return;
        recoveryPromptShowing = true;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("APK verified — not installed")
                .setMessage("The APK passed the declared size, SHA-256, package, version, minimum Android version, and signer checks. The verified app-private copy is retained across restarts until you explicitly discard it. Daymark will not open an installer. Save a copy to a location you choose; if you decide to continue, open it yourself from Files. Android controls any install-source approval and final confirmation.")
                .setPositiveButton("Save verified APK", (ignored, which) -> startVerifiedApkSave(release, verifiedApk))
                .setNegativeButton("Discard", (ignored, which) -> discardVerifiedUpdate(release))
                .setCancelable(false)
                .create();
        dialog.setOnDismissListener(ignored -> recoveryPromptShowing = false);
        dialog.show();
    }

    @SuppressWarnings("deprecation")
    private void startVerifiedApkSave(UpdaterCore.Release release, File verifiedApk) {
        String token = UUID.randomUUID().toString().replace("-", "").toLowerCase(Locale.ROOT);
        PendingSaveTransaction transaction = new PendingSaveTransaction(release, token);
        pendingVerifiedApk = verifiedApk;
        pendingVerifiedRelease = release;
        pendingSaveTransaction = transaction;
        Intent saveIntent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        saveIntent.addCategory(Intent.CATEGORY_OPENABLE);
        saveIntent.setType("application/vnd.android.package-archive");
        saveIntent.putExtra(Intent.EXTRA_TITLE, transaction.pickerTitle);
        try {
            startActivityForResult(saveIntent, REQUEST_SAVE_VERIFIED_APK);
        } catch (Exception exception) {
            pendingVerifiedApk = null;
            pendingVerifiedRelease = null;
            pendingSaveTransaction = null;
            postActivityCallback(() -> showSaveFailureChoices(release, verifiedApk,
                    "Android's file picker could not be opened. The verified update remains in app-private storage."));
        }
    }

    private void discardVerifiedUpdate(UpdaterCore.Release release) {
        try {
            updaterRecoveryStore.removeAfterUserChoice(release);
            Toast.makeText(this, "Verified update discarded. Nothing was installed.", Toast.LENGTH_LONG).show();
        } catch (Exception exception) {
            showInfo("Update retained", "The verified update could not be discarded safely and remains in app-private storage.");
        }
    }

    private void showSaveFailureChoices(UpdaterCore.Release release, File verifiedApk, String message) {
        if (recoveryPromptShowing) return;
        recoveryPromptShowing = true;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("APK not saved")
                .setMessage(message + " No update was installed.")
                .setPositiveButton("Try saving again", (ignored, which) -> startVerifiedApkSave(release, verifiedApk))
                .setNegativeButton("Discard", (ignored, which) -> discardVerifiedUpdate(release))
                .setNeutralButton("Keep for later", null)
                .setCancelable(false)
                .create();
        dialog.setOnDismissListener(ignored -> recoveryPromptShowing = false);
        dialog.show();
    }

    private void copyVerifiedApkToDocument(File source, Uri destination, UpdaterCore.Release release,
            PendingSaveTransaction transaction) throws Exception {
        // ACTION_CREATE_DOCUMENT returns a newly created document; all operations remain scoped
        // to that URI. Never open an existing document by a guessed display name.
        SafApkSaver.copyVerifiedApk(source, release, new SafApkSaver.Document() {
            private Uri documentUri = destination;

            @Override public String displayName() throws IOException {
                return queryDocumentDisplayName(documentUri);
            }

            @Override public String renameTo(String requestedName) throws IOException {
                try {
                    Uri renamed = DocumentsContract.renameDocument(getContentResolver(), documentUri, requestedName);
                    if (renamed == null) return null;
                    documentUri = renamed;
                    return queryDocumentDisplayName(documentUri);
                } catch (Exception exception) {
                    throw new IOException("The selected document provider could not rename the app-created document.", exception);
                }
            }

            @Override public OutputStream openForWrite() throws IOException {
                try {
                    return getContentResolver().openOutputStream(documentUri, "w");
                } catch (Exception exception) {
                    throw new IOException("The selected document could not be opened for writing.", exception);
                }
            }

            @Override public InputStream openForRead() throws IOException {
                try {
                    return getContentResolver().openInputStream(documentUri);
                } catch (Exception exception) {
                    throw new IOException("The selected document could not be read back for verification.", exception);
                }
            }

            @Override public boolean delete() throws IOException {
                try {
                    return DocumentsContract.deleteDocument(getContentResolver(), documentUri);
                } catch (Exception exception) {
                    throw new IOException("The app-created document could not be removed.", exception);
                }
            }
        }, transaction.token, transaction.pickerTitle, transaction.preferredFinalName);
    }

    private String queryDocumentDisplayName(Uri documentUri) throws IOException {
        try (Cursor cursor = getContentResolver().query(documentUri,
                new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst()) {
                throw new IOException("The selected document name could not be read.");
            }
            int nameColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            if (nameColumn < 0) throw new IOException("The selected provider omitted the document name.");
            return cursor.getString(nameColumn);
        } catch (IOException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new IOException("The selected document name could not be read.", exception);
        }
    }

    private void rememberDismissedRelease(String tag) {
        getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit()
                .putString(DISMISSED_UPDATE_TAG_KEY, tag).apply();
    }

    private void showAdvancedDetails() {
        String version = "unknown";
        try {
            version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception exception) { StartupDiagnostics.record(StartupDiagnostics.PACKAGE_INFO_FAILED, exception); }
        String distributionDetails = BuildConfig.UPDATER_ENABLED
                ? "GitHub sideload distribution: declares INTERNET and ACCESS_NETWORK_STATE for foreground checks and consented, Wi-Fi/mobile-choice downloads. Verified APKs can be saved for manual opening; Daymark does not launch an installer. The protected publisher release gate is closed."
                : "Play distribution: no network or package-install permissions are declared. Tasks remain local and offline.";
        String details = "Daymark " + version + "\n\n"
                + "Tasks: encrypted in an app-private file; attachment references use schema v2. Existing v1 task data remains readable.\n\n"
                + "Encryption: AES-GCM; the key is stored in Android Keystore. Hardware protection depends on the device.\n\n"
                + "Attachments: encrypted app-private payloads; up to 20 MiB per file, 100 MiB total, and five per task. No attachment is opened or executed by Daymark.\n\n"
                + "Suggestions: due-date and priority rules only; no AI service.\n\n"
                + "Tasks stay local and are never sent automatically. The embedded browser uses the Internet only after Go or an AI-site tap; page resources may also contact their own or third-party endpoints. No account, task sync, analytics, or background search is built in.\n\n"
                + "Not included: voice input, GGUF models, command-line bridge, plugins, or app/OS updates.\n\n"
                + "Copied diagnostics contain version, Android API, theme, task count, and storage status. They never contain task titles.";
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(22), dp(8), dp(22), dp(8));
        TextView body = text(details, 14, palette.text, Typeface.NORMAL);
        body.setLineSpacing(dp(3), 1f);
        content.addView(body);
        Button copy = compactButton("Copy non-sensitive diagnostics", false);
        copy.setOnClickListener(view -> copyDiagnostics());
        content.addView(copy, topMargin(dp(12)));
        ScrollView scroll = new ScrollView(this);
        scroll.addView(content);
        new AlertDialog.Builder(this).setTitle("Advanced details").setView(scroll)
                .setPositiveButton("Done", null).show();
    }

    private void copyDiagnostics() {
        String version = "unknown";
        try {
            version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception exception) { StartupDiagnostics.record(StartupDiagnostics.PACKAGE_INFO_FAILED, exception); }
        String report = "Daymark " + version + " | Android API " + Build.VERSION.SDK_INT
                + " | theme " + themeLabel() + " | tasks " + tasks.size()
                + " | encrypted storage " + (storageReady ? "ready" : "unavailable");
        ClipboardManager clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        if (clipboard == null) {
            showToast("Clipboard is not available on this device.");
            return;
        }
        clipboard.setPrimaryClip(ClipData.newPlainText("Daymark diagnostics", report));
        showToast("Diagnostics copied. Task titles were not included.");
    }

    private void showInfo(String title, String message) {
        new AlertDialog.Builder(this).setTitle(title).setMessage(message)
                .setPositiveButton("Done", null).show();
    }

    private void showToast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private Button primaryButton(String label) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setTextSize(14 * textScale);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setTextColor(palette.dark ? palette.background : Color.WHITE);
        button.setMinHeight(dp(50));
        button.setMinimumHeight(dp(50));
        button.setBackground(pressable(palette.accent, 22, palette.accent,
                palette.dark ? palette.background : Color.WHITE));
        return button;
    }

    private Button plainButton(String label) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setTextSize(11 * textScale);
        button.setTextColor(palette.accent);
        button.setMinHeight(dp(48));
        button.setMinimumHeight(dp(48));
        button.setPadding(dp(8), 0, dp(8), 0);
        button.setBackground(pressable(palette.accentSoft, 22, palette.line, palette.accent));
        return button;
    }

    private Button compactButton(String label, boolean danger) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setTextSize(11 * textScale);
        button.setMinHeight(dp(48));
        button.setMinimumHeight(dp(48));
        button.setMinimumWidth(dp(60));
        button.setPadding(dp(5), 0, dp(5), 0);
        int labelColor = danger ? palette.danger : palette.accent;
        int fillColor = danger ? palette.dangerSoft : palette.surfaceAlt;
        button.setTextColor(labelColor);
        button.setBackground(pressable(fillColor, 9, palette.line, labelColor));
        return button;
    }

    private LinearLayout horizontalCard(int color) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setBackground(shape(color, 14, palette.line));
        card.setElevation(dp(1));
        return card;
    }

    private TextView text(String value, float size, int color, int style) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size * textScale);
        view.setTextColor(color);
        view.setTypeface(Typeface.create("sans-serif", style));
        view.setIncludeFontPadding(true);
        return view;
    }

    /**
     * How far a control that cannot act right now recedes.
     *
     * <p>The Focus Timer panel already used a dimmed look for its locked controls; this is the
     * same value, adopted app-wide so that "working" and "not working" are told apart the same
     * way everywhere in Daymark.
     */
    private static final float DISABLED_CONTROL_ALPHA = 0.45f;

    /**
     * The single "this control cannot act right now" treatment for the whole app.
     *
     * <p>Disabled controls used to keep the full accent fill and a full-strength label, so a
     * button that could do nothing looked exactly like one that could: the browser's back and
     * forward pair, the task chips, the "Add task" button and the editor's Clear buttons all
     * looked ready and silently swallowed the tap. One helper gives every control the same
     * recessed look, so the difference is visible at a glance.
     *
     * <p>The whole surface recedes rather than only the label. The palette's 4.5:1 contrast
     * promise still holds for every control that is in use, and WCAG 1.4.3 and 1.4.11 exempt
     * inactive components, which is precisely what this state is.
     *
     * @param control the control to update; {@code null} is ignored
     * @param enabled whether the control can act right now
     */
    private void setControlEnabled(View control, boolean enabled) {
        if (control == null) return;
        control.setEnabled(enabled);
        control.setAlpha(enabled ? 1f : DISABLED_CONTROL_ALPHA);
    }

    private GradientDrawable shape(int fill, int radiusDp, int stroke) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(fill);
        drawable.setCornerRadius(dp(radiusDp));
        drawable.setStroke(dp(1), stroke);
        return drawable;
    }

    /**
     * Background for a surface the user can actually act on: the resting appearance plus a press
     * state. Before this, every tappable card and button was a flat {@link GradientDrawable} that
     * looked identical under a finger, so a tap produced no visible confirmation.
     *
     * <p>The pressed appearance brightens the border to the accent and tints the fill by as much as
     * every label drawn on this surface can absorb without dropping below the palette's 4.5:1
     * guarantee — see {@link PressSurface}. The clamp is live, not theoretical: the dark theme's
     * muted task row is reduced from the preferred 15&nbsp;% overlay to 12.2&nbsp;%, and a surface
     * with no headroom at all would keep its exact fill and be distinguished by the border alone.
     *
     * @param fillColor   resting fill of the surface
     * @param radiusDp    corner radius shared with {@link #shape(int, int, int)}
     * @param strokeColor resting border color
     * @param labelColors every text color actually drawn on this surface; the weakest binds, so a
     *                    row that can render an overdue task in {@code danger} must list it too
     */
    private StateListDrawable pressable(int fillColor, int radiusDp, int strokeColor,
            int... labelColors) {
        int pressedFill = PressSurface.pressedFill(labelColors, fillColor, palette.dark,
                highContrast ? PressSurface.HIGH_CONTRAST_ALPHA : PressSurface.PREFERRED_ALPHA);
        StateListDrawable states = new StateListDrawable();
        // Pressed and focused share the active appearance: focus is the same confirmation for a
        // keyboard or D-pad user. state_selected is deliberately absent — a selected-but-idle row
        // would otherwise sit in its pressed look permanently.
        int[] active = { android.R.attr.state_pressed, android.R.attr.state_focused };
        for (int state : active) {
            states.addState(new int[] { state }, shape(pressedFill, radiusDp, palette.accent));
        }
        states.addState(new int[] {}, shape(fillColor, radiusDp, strokeColor));
        return states;
    }

    /**
     * Touch confirmation for actions that commit, toggle, or refuse a change to saved data. The
     * framework applies the device's own touch-feedback setting, so this stays silent when the user
     * has disabled haptics.
     *
     * <p>The semantic kinds only exist from API 29 and {@code minSdk} is 26, so older releases fall
     * back to {@link HapticFeedbackConstants#LONG_PRESS} — the oldest non-deprecated constant that
     * still reads as a deliberate confirmation rather than a keypress.
     */
    private void haptic(View source, int modernKind) {
        if (source == null) return;
        source.performHapticFeedback(Build.VERSION.SDK_INT >= 29
                ? modernKind : HapticFeedbackConstants.LONG_PRESS);
    }

    /** Completion is a switch, so it gets the switch kinds rather than a generic click. */
    private void hapticToggle(View source, boolean nowCompleted) {
        haptic(source, nowCompleted
                ? HapticFeedbackConstants.TOGGLE_ON : HapticFeedbackConstants.TOGGLE_OFF);
    }

    private LinearLayout.LayoutParams bottomMargin(int value) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.bottomMargin = value;
        return params;
    }

    private LinearLayout.LayoutParams chipMargin() {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(48));
        params.leftMargin = dp(5);
        return params;
    }

    /** Metadata buttons keep a 48 dp minimum while growing for larger text. */
    private LinearLayout.LayoutParams taskChipMargin() {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMarginStart(dp(5));
        return params;
    }

    private LinearLayout.LayoutParams topMargin(int value) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.topMargin = value;
        return params;
    }

    private int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static final class Palette {
        final boolean dark;
        final int background, surface, surfaceAlt, suggestionSurface, text, muted, line;
        final int accent, accentSoft, warning, danger, dangerSoft;

        private Palette(boolean dark, boolean highContrast) {
            this.dark = dark;
            if (dark) {
                background = Color.rgb(14, 18, 22);
                surface = Color.rgb(22, 28, 34);
                surfaceAlt = Color.rgb(30, 38, 46);
                suggestionSurface = Color.rgb(26, 33, 40);
                text = highContrast ? Color.WHITE : Color.rgb(232, 238, 242);
                muted = highContrast ? Color.rgb(206, 216, 222) : Color.rgb(148, 161, 172);
                line = highContrast ? Color.rgb(122, 138, 148) : Color.rgb(48, 58, 68);
                accent = highContrast ? Color.rgb(168, 232, 212) : Color.rgb(122, 204, 178);
                accentSoft = highContrast ? Color.rgb(26, 56, 48) : Color.rgb(32, 52, 47);
                warning = highContrast ? Color.rgb(255, 216, 152) : Color.rgb(235, 190, 122);
                danger = highContrast ? Color.rgb(255, 176, 168) : Color.rgb(238, 150, 142);
                dangerSoft = highContrast ? Color.rgb(74, 34, 32) : Color.rgb(58, 38, 38);
            } else {
                background = Color.rgb(242, 245, 247);
                surface = Color.WHITE;
                surfaceAlt = Color.rgb(235, 240, 243);
                suggestionSurface = Color.rgb(238, 243, 243);
                text = highContrast ? Color.BLACK : Color.rgb(28, 35, 42);
                muted = highContrast ? Color.rgb(46, 54, 60) : Color.rgb(82, 95, 105);
                line = highContrast ? Color.rgb(100, 112, 120) : Color.rgb(219, 226, 232);
                accent = highContrast ? Color.rgb(13, 84, 73) : Color.rgb(22, 112, 95);
                accentSoft = highContrast ? Color.rgb(219, 240, 235) : Color.rgb(226, 240, 236);
                warning = highContrast ? Color.rgb(120, 70, 15) : Color.rgb(148, 88, 30);
                danger = highContrast ? Color.rgb(140, 38, 30) : Color.rgb(168, 62, 56);
                dangerSoft = highContrast ? Color.rgb(255, 231, 228) : Color.rgb(251, 238, 237);
            }
        }

        static Palette from(Activity activity, int mode, boolean highContrast) {
            boolean dark;
            if (mode == THEME_DARK) dark = true;
            else if (mode == THEME_LIGHT) dark = false;
            else dark = (activity.getResources().getConfiguration().uiMode
                    & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
            return new Palette(dark, highContrast);
        }
    }
}
