package com.abrar.daymark;

/**
 * Pure gesture policy for the embedded browser's auto-hiding top chrome.
 *
 * <p>Android System WebView does not report page scroll through {@code View} scroll
 * callbacks: {@code getScrollY()} stays at zero while the document scrolls inside the
 * compositor, so a {@code setOnScrollChangeListener} never fires and the toolbar could
 * not follow the page. The gesture itself is a reliable signal on every WebView build, so
 * the top bar is driven from touch movement instead:
 *
 * <ul>
 *   <li>a sustained upward drag (reading forward) hides the bar;</li>
 *   <li>a sustained downward drag brings it back;</li>
 *   <li>a tap (no meaningful drag) always brings it back, so the bar can never be left
 *       stranded off-screen with no way to reach the address field.</li>
 * </ul>
 *
 * <p>Small finger jitter is accumulated rather than acted on per event, which is what
 * removes the flicker between hidden and shown chrome. Direction changes reset the
 * opposite accumulator so a reversal never inherits distance from the previous direction.
 */
final class BrowserChromeScrollPolicy {

    enum Action { NONE, HIDE, SHOW }

    static final int HIDE_AFTER_DP = 18;
    static final int SHOW_AFTER_DP = 12;
    static final int TAP_SLOP_DP = 6;

    private final int hideAfterPx;
    private final int showAfterPx;
    private final int tapSlopPx;

    private int forwardPx;
    private int backwardPx;
    private int travelPx;

    BrowserChromeScrollPolicy(float density) {
        this(Math.round(HIDE_AFTER_DP * density),
                Math.round(SHOW_AFTER_DP * density),
                Math.round(TAP_SLOP_DP * density));
    }

    BrowserChromeScrollPolicy(int hideAfterPx, int showAfterPx, int tapSlopPx) {
        this.hideAfterPx = Math.max(1, hideAfterPx);
        this.showAfterPx = Math.max(1, showAfterPx);
        this.tapSlopPx = Math.max(0, tapSlopPx);
    }

    void beginGesture() {
        forwardPx = 0;
        backwardPx = 0;
        travelPx = 0;
    }

    /**
     * @param dyPx vertical finger movement since the previous move, in screen pixels
     *             (negative while the finger moves up, i.e. the page scrolls forward)
     * @param chromeHidden whether the top bar is currently hidden
     */
    Action onMove(int dyPx, boolean chromeHidden) {
        if (dyPx == 0) return Action.NONE;
        travelPx += Math.abs(dyPx);
        if (dyPx < 0) {
            forwardPx += -dyPx;
            backwardPx = 0;
        } else {
            backwardPx += dyPx;
            forwardPx = 0;
        }
        if (!chromeHidden && forwardPx >= hideAfterPx) {
            forwardPx = 0;
            return Action.HIDE;
        }
        if (chromeHidden && backwardPx >= showAfterPx) {
            backwardPx = 0;
            return Action.SHOW;
        }
        return Action.NONE;
    }

    /** Called on finger up/cancel: a tap restores the bar whenever it is hidden. */
    Action onRelease(boolean chromeHidden) {
        boolean tap = travelPx <= tapSlopPx;
        beginGesture();
        return tap && chromeHidden ? Action.SHOW : Action.NONE;
    }
}
