// What main does when a player window asks for the TranscriptViewer (#3366). The player's own
// "view transcript" link and Transcripts button ask with window.open, but so can a game's script,
// as often as it likes: on a timer, a game used to keep reloading the viewer and bringing it in
// front of the player, who then couldn't type a command.
//
// Main can't tell which of the page's window.open calls a click of the player's caused: it sees
// the window's real input (WebContents' input-event, which a page's script can't fake), but a
// game's timer can fire just after any click or key. So a request without a click of the
// player's never takes focus from the player: a new viewer is shown without being focused, and
// one already open is only reloaded (to list a new transcript), at most every RELOAD_MS. A request
// with one brings the viewer to the front, as the player's "view transcript" click should (#3382),
// unless the click was the one that brought the player window itself forward (see decide). A
// click also decides how often a new viewer may open: a pointer click or tap of the player's lets one
// open whenever it comes, as a browser's popup blocker would; without one (a game's timer, but
// also a controller's button or a link activated from the keyboard, which main can't see), one
// may open every UNASKED_OPEN_MS, so a player who closes it isn't shown it again straight away.
//
// Kept free of any electron import so test/transcript-viewer-requests.test.ts can run it under
// plain node. Times come from a monotonic clock (performance.now()), so a change to the system
// clock can't stretch or shrink them.

// How long after a click a request still counts as the player's.
export const GESTURE_MS = 2000;
// How often a viewer may open with no click behind it.
export const UNASKED_OPEN_MS = 30000;
// How often an open viewer may be reloaded.
export const RELOAD_MS = 2000;

// A pointer click or a tap. Not a key: every key typed in the command box would count, and a
// game's timer could open the viewer again after each one.
const GESTURES = new Set(["mouseDown", "mouseUp", "touchEnd", "gestureTap"]);

export type ViewerAction = "open" | "open-in-front" | "reload" | "reload-in-front" | "ignore";

// How close together a window's focus and a click must be for the click to be the one that
// brought the window to the front (in either order: the OS may report either first).
export const ACTIVATION_MS = 500;
// How soon after the player's click a request must come to bring the viewer forward: the click's
// own handler asks at once, and a game's timer has only this long to use the click.
export const RAISE_MS = 500;

export class TranscriptViewerRequests {
    private gestureAt: number | null = null;
    // Whether that click may bring the viewer forward: not if it was the click that brought the
    // player window itself to the front (see decide).
    private gestureRaises = false;
    private downActivating = false;
    private downAt: number | null = null;
    private focusAt: number | null = null;
    private unaskedOpenAt: number | null = null;
    private reloadAt: number | null = null;

    // A real input event in the player window. button is a mouse event's (left, middle or right):
    // only the main button's click counts. focused: whether the window had focus as it came.
    noteInput(type: string, now: number, button?: string, focused = true): void {
        if (!GESTURES.has(type) || (button !== undefined && button !== "left")) return;
        // A press in a window without focus, or just after it took focus, is the one that brought
        // it forward. Its release belongs to the same click.
        const activating = type === "mouseUp"
            ? this.downActivating
            : !focused || (this.focusAt !== null && now >= this.focusAt && now - this.focusAt <= ACTIVATION_MS);
        if (type === "mouseDown") {
            this.downActivating = activating;
            this.downAt = now;
        }
        this.gestureAt = now;
        this.gestureRaises = !activating;
    }

    // The player window took focus. A click just before it was the one that brought it forward,
    // even if a request has used it up already.
    noteFocus(now: number): void {
        this.focusAt = now;
        if (this.downAt !== null && now >= this.downAt && now - this.downAt <= ACTIVATION_MS) {
            this.gestureRaises = false;
            this.downActivating = true;
        }
    }

    // The window is loading a new page: a click on the old one doesn't count for it.
    reset(): void {
        this.gestureAt = null;
    }

    // What to do for a request, given whether a viewer is open now. A request with the player's
    // click behind it brings the viewer forward too (#3382): a click in "view transcript" would
    // otherwise only reload a viewer behind the player, out of sight. Not a click that brought
    // the player window itself forward: otherwise a game's timer could answer each click back into
    // the game by raising the viewer over it again. So in a player window without focus, the
    // player's click on "view transcript" (which is also the click that activates the window, on
    // Windows and Linux) only reloads the viewer, as before #3382; a second click raises it. A game's
    // timer can still use a click inside the focused game to raise the viewer once, within
    // RAISE_MS of the click: main can't tell that click from the player's on "view transcript".
    decide(viewerOpen: boolean, now: number): ViewerAction {
        const gesture = this.gestureAt !== null && now >= this.gestureAt && now - this.gestureAt <= GESTURE_MS;
        const raise = gesture && this.gestureRaises && now - this.gestureAt! <= RAISE_MS;
        if (gesture) this.gestureAt = null;
        if (viewerOpen) {
            if (raise) {
                this.reloadAt = now;
                return "reload-in-front";
            }
            if (this.reloadAt !== null && now - this.reloadAt < RELOAD_MS) return "ignore";
            this.reloadAt = now;
            return "reload";
        }
        if (raise) return "open-in-front";
        if (gesture) return "open";
        if (this.unaskedOpenAt !== null && now - this.unaskedOpenAt < UNASKED_OPEN_MS) return "ignore";
        this.unaskedOpenAt = now;
        return "open";
    }
}
