package com.abrar.daymark;

/** JDK-only checks for the embedded browser's auto-hiding top chrome. */
public final class BrowserChromeScrollPolicySmoke {
    private static final int HIDE = 18;
    private static final int SHOW = 12;
    private static final int TAP = 6;

    private BrowserChromeScrollPolicySmoke() { }

    private static BrowserChromeScrollPolicy policy() {
        return new BrowserChromeScrollPolicy(HIDE, SHOW, TAP);
    }

    public static void main(String[] args) {
        BrowserChromeScrollPolicy fresh = policy();
        fresh.beginGesture();
        assert fresh.onMove(-5, false) == BrowserChromeScrollPolicy.Action.NONE
                : "a 5px drag is jitter and must not hide the bar";
        assert fresh.onMove(5, false) == BrowserChromeScrollPolicy.Action.NONE
                : "direction reversal below the threshold must not hide or show";

        BrowserChromeScrollPolicy reader = policy();
        reader.beginGesture();
        int hiddenAt = 0;
        BrowserChromeScrollPolicy.Action action = BrowserChromeScrollPolicy.Action.NONE;
        for (int i = 0; i < 20 && action == BrowserChromeScrollPolicy.Action.NONE; i++) {
            action = reader.onMove(-3, false);
            if (action != BrowserChromeScrollPolicy.Action.NONE) hiddenAt = (i + 1) * 3;
        }
        assert action == BrowserChromeScrollPolicy.Action.HIDE && hiddenAt == HIDE
                : "accumulated forward drag must hide the bar exactly at the threshold";

        assert reader.onMove(-40, true) == BrowserChromeScrollPolicy.Action.NONE
                : "already hidden: further forward drag must stay hidden";
        assert reader.onMove(20, true) == BrowserChromeScrollPolicy.Action.SHOW
                : "downward drag must bring a hidden bar back";

        BrowserChromeScrollPolicy reversal = policy();
        reversal.beginGesture();
        assert reversal.onMove(-17, false) == BrowserChromeScrollPolicy.Action.NONE
                : "17px is still short of the hide threshold";
        assert reversal.onMove(17, false) == BrowserChromeScrollPolicy.Action.NONE
                : "a reversal must discard the forward distance instead of hiding";
        assert reversal.onMove(-18, false) == BrowserChromeScrollPolicy.Action.HIDE
                : "a full forward threshold after a reversal must hide";

        BrowserChromeScrollPolicy tap = policy();
        tap.beginGesture();
        assert tap.onMove(-2, true) == BrowserChromeScrollPolicy.Action.NONE;
        assert tap.onRelease(true) == BrowserChromeScrollPolicy.Action.SHOW
                : "a tap on the page must always bring a hidden bar back";
        tap.beginGesture();
        tap.onMove(-2, false);
        assert tap.onRelease(false) == BrowserChromeScrollPolicy.Action.NONE
                : "a tap with the bar already visible must not animate anything";

        BrowserChromeScrollPolicy dragRelease = policy();
        dragRelease.beginGesture();
        dragRelease.onMove(-HIDE, false);
        assert dragRelease.onRelease(false) == BrowserChromeScrollPolicy.Action.NONE
                : "releasing after a real drag must not snap the bar back";
        assert dragRelease.onMove(-HIDE + 1, false) == BrowserChromeScrollPolicy.Action.NONE
                : "release must reset the accumulator so the next gesture starts clean";

        assert new BrowserChromeScrollPolicy(0, 0, 0).onMove(-1, false)
                == BrowserChromeScrollPolicy.Action.HIDE
                : "degenerate thresholds must clamp instead of dividing by zero";
        assert new BrowserChromeScrollPolicy(3f).onMove(-1, false)
                == BrowserChromeScrollPolicy.Action.NONE
                : "density scaling must raise the threshold on high-density screens";
        System.out.println("PASS browser chrome scroll policy: hysteresis, reversal reset and tap restore");
    }
}
