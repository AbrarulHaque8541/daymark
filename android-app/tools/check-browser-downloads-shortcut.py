#!/usr/bin/env python3
"""Guard browser Downloads discoverability and its accessible overflow action."""
from pathlib import Path
import sys

root = Path(sys.argv[1]).resolve()
activity = (
    root / "app/src/main/java/com/abrar/daymark/MainActivity.java"
).read_text(encoding="utf-8")
browser_screen = activity.split("private LinearLayout buildBrowserScreen()", 1)[1].split(
    "private void selectSearchEngine(", 1
)[0]

policy = (root / "app/src/main/java/com/abrar/daymark/BrowserToolsSheetPolicy.java").read_text(encoding="utf-8")
labels = (root / "app/src/main/java/com/abrar/daymark/BrowserToolsSheetLabels.java").read_text(encoding="utf-8")
overflow_start = activity.index("private void showBrowserOverflowMenu(View anchor)")
dispatch_start = activity.index("private void dispatchBrowserToolAction(String actionId)")
overflow_end = activity.index("private ", dispatch_start + len("private void "))
overflow_menu = activity[overflow_start:overflow_end]
tools_sheet = activity[overflow_start:overflow_end]
assert '"downloads"' in policy, "the Downloads action must stay in the browser tools policy"
assert 'case "downloads":' in labels and 'return "Downloads";' in labels, \
    "the Downloads action must keep a visible label in the browser tools sheet"
assert "BrowserToolsSheetPolicy.actionsFor(group)" in overflow_menu \
    and "BrowserToolsSheetLabels.label(actionId)" in overflow_menu, \
    "the browser actions menu must build its entries from the policy and label layer"
assert 'case "downloads":' in tools_sheet and 'showBrowserDownloadsDialog();' in tools_sheet, \
    "the Downloads overflow action must open the existing in-app DownloadManager list"
assert 'compactButton("Downloads", false)' not in browser_screen, \
    "the redundant persistent Downloads toolbar button should stay removed"

print("PASS browser Downloads shortcut: overflow discoverability and existing status-list action")
