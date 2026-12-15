package com.abrar.daymark;

/** Host-only regression tests for the shared UI motion timing policy. */
public final class UiMotionPolicySmoke {
    private static int assertions;

    private UiMotionPolicySmoke() {}

    public static void main(String[] args) {
        check(UiMotionPolicy.TAB_SWITCH_MS == 220L, "workspace transition duration is pinned");
        check(UiMotionPolicy.TAB_INDICATOR_MS == 180L, "tab indicator duration is pinned");
        check(UiMotionPolicy.CARD_EXPAND_MS == 240L, "task-card expand duration is pinned");
        check(UiMotionPolicy.SHEET_PRESENT_MS == 260L, "sheet presentation duration is pinned");
        check(UiMotionPolicy.CHROME_HIDE_MS == 160L, "chrome hide duration is pinned");
        check(UiMotionPolicy.CHROME_SHOW_MS == 180L, "chrome show duration is pinned");
        check(UiMotionPolicy.EXPAND_DEBOUNCE_MS == 120L, "expand debounce duration is pinned");
        check(UiMotionPolicy.tabSlideFraction() > 0f && UiMotionPolicy.tabSlideFraction() < 1f,
                "tab slide fraction remains subtle and bounded");

        check(!hasDeclaredMethod("chromeActionForScrollDelta"),
                "task chrome stays pinned: no scroll-driven hide/show policy remains");
        check(!hasDeclaredClass("ChromeScrollAction"),
                "task chrome stays pinned: no scroll chrome action enum remains");
        check(!hasDeclaredField("CHROME_AUTO_RESTORE_MS"),
                "task chrome stays pinned: no idle restore timer constant remains");
        check(!hasDeclaredMethod("setTaskChromeHidden"),
                "task chrome stays pinned: no programmatic hide entry point remains");

        check(UiMotionPolicy.shouldAcceptCollapse(0L, 0L),
                "unknown expand start accepts collapse without blocking");
        check(!UiMotionPolicy.shouldAcceptCollapse(1_000L, 1_119L),
                "collapse is rejected before the debounce boundary");
        check(UiMotionPolicy.shouldAcceptCollapse(1_000L, 1_120L),
                "collapse is accepted exactly at the debounce boundary");
        check(!UiMotionPolicy.shouldAcceptCollapse(1_000L, 999L),
                "reversed small timestamps are not treated as a long elapsed duration");
        check(!UiMotionPolicy.shouldAcceptCollapse(Long.MAX_VALUE, Long.MIN_VALUE),
                "reversed extreme timestamps cannot overflow into an accepted collapse");
        check(UiMotionPolicy.shouldAcceptCollapse(Long.MAX_VALUE - 120L, Long.MAX_VALUE),
                "elapsed-time comparison remains correct near the long limit");

        System.out.println("PASS UiMotionPolicy host regression tests: " + assertions + " assertions");
    }

    private static void check(boolean condition, String message) {
        assertions++;
        if (!condition) throw new AssertionError(message);
    }

    private static boolean hasDeclaredMethod(String name) {
        for (java.lang.reflect.Method method : UiMotionPolicy.class.getDeclaredMethods()) {
            if (method.getName().equals(name)) return true;
        }
        return false;
    }

    private static boolean hasDeclaredField(String name) {
        for (java.lang.reflect.Field field : UiMotionPolicy.class.getDeclaredFields()) {
            if (field.getName().equals(name)) return true;
        }
        return false;
    }

    private static boolean hasDeclaredClass(String name) {
        for (Class<?> nested : UiMotionPolicy.class.getDeclaredClasses()) {
            if (nested.getSimpleName().equals(name)) return true;
        }
        return false;
    }
}
