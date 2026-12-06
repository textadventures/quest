// What main does when a player window asks for the TranscriptViewer (#3366). The player's own
// "view transcript" link and Transcripts button ask with window.open, but so can a game's script,
// as often as it likes: on a timer, a game used to keep reloading the viewer and bringing it in
// front of the player, who then couldn't type a command.
//
// Main can't tell which of the page's window.open calls a click of the player's caused: it sees
// the window's real input (WebContents' input-event, which a page's script can't fake), but a
// game's timer can fire just after any click or key. So no request ever takes focus from the
// player: a new viewer is shown without being focused, and one already open is never raised or
// focused, only reloaded (to list a new transcript), at most every RELOAD_MS. What a click does
// decide is how often a new viewer may open: a pointer click or tap of the player's lets one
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

export type ViewerAction = "open" | "reload" | "ignore";

export class TranscriptViewerRequests {
    private gestureAt: number | null = null;
    private unaskedOpenAt: number | null = null;
    private reloadAt: number | null = null;

    // A real input event in the player window. button is a mouse event's (left, middle or right):
    // only the main button's click counts.
    noteInput(type: string, now: number, button?: string): void {
        if (GESTURES.has(type) && (button === undefined || button === "left")) this.gestureAt = now;
    }

    // The window is loading a new page: a click on the old one doesn't count for it.
    reset(): void {
        this.gestureAt = null;
    }

    // What to do for a request, given whether a viewer is open now.
    decide(viewerOpen: boolean, now: number): ViewerAction {
        const gesture = this.gestureAt !== null && now >= this.gestureAt && now - this.gestureAt <= GESTURE_MS;
        if (gesture) this.gestureAt = null;
        if (viewerOpen) {
            if (this.reloadAt !== null && now - this.reloadAt < RELOAD_MS) return "ignore";
            this.reloadAt = now;
            return "reload";
        }
        if (gesture) return "open";
        if (this.unaskedOpenAt !== null && now - this.unaskedOpenAt < UNASKED_OPEN_MS) return "ignore";
        this.unaskedOpenAt = now;
        return "open";
    }
}
