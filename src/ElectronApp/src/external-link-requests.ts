// Whether a game's link may go to the OS browser now (#3379). A player window's game can
// window.open a web or mail link, or send its window to one, and main hands it to the OS
// (external-url.ts), whose browser comes to the front. On a timer, a game could do that over and
// over, and the player couldn't get back to the game.
//
// As for the TranscriptViewer (transcript-viewer-requests.ts), main sees the window's real input
// (WebContents' input-event, which a page's script can't fake): a pointer click or tap of the
// player's lets one link through whenever it comes. Without one (a game's timer, but also a link
// a controller's button or the keyboard activated, which main can't see, or one clicked in a
// frame of another site inside the page, such as an embedded video, whose clicks aren't the
// window's input), one link may go every UNASKED_MS.
//
// A link the page sends its window to, after a turn, first has the page ask "Leave without
// saving?" (ipc/player.ts). That prompt follows the same rule (mayPrompt), so a game's timer can't
// keep bringing it back either; and choosing Leave counts as the player asking for the link
// (noteGesture), however long they took to choose.
//
// Kept free of any electron import so test/external-link-requests.test.ts can run it under plain
// node. Times come from a monotonic clock (performance.now()).

// How long after a click a link still counts as the player's.
export const GESTURE_MS = 2000;
// How often a link may go with no click behind it.
export const UNASKED_MS = 15000;

// A pointer click with the main button, or a tap, not a key: see transcript-viewer-requests.ts.
// Not a right or middle click, which the page shows no link for.
const GESTURES = new Set(["mouseDown", "mouseUp", "touchEnd", "gestureTap"]);

export class ExternalLinkRequests {
    private gestureAt: number | null = null;
    private unaskedAt: number | null = null;
    private unaskedPromptAt: number | null = null;

    // A real input event in the window. button is a mouse event's (left, middle or right).
    noteInput(type: string, now: number, button?: string): void {
        if (GESTURES.has(type) && (button === undefined || button === "left")) this.gestureAt = now;
    }

    // The player chose to go ahead (Leave, in the "Leave without saving?" prompt).
    noteGesture(now: number): void {
        this.gestureAt = now;
    }

    private gestureFresh(now: number): boolean {
        return this.gestureAt !== null && now >= this.gestureAt && now - this.gestureAt <= GESTURE_MS;
    }

    // Whether the page may ask "Leave without saving?" now, for a navigation away from it: after
    // a click of the player's, or otherwise every UNASKED_MS. Doesn't use up the click, which the
    // link itself needs.
    mayPrompt(now: number): boolean {
        if (this.gestureFresh(now)) return true;
        if (this.unaskedPromptAt !== null && now - this.unaskedPromptAt < UNASKED_MS) return false;
        this.unaskedPromptAt = now;
        return true;
    }

    // The window is loading a new page: a click on the old one doesn't count for it.
    reset(): void {
        this.gestureAt = null;
    }

    // Whether a link may go to the OS now. A click is used up by the link it lets through.
    allow(now: number): boolean {
        if (this.gestureFresh(now)) {
            this.gestureAt = null;
            return true;
        }
        if (this.unaskedAt !== null && now - this.unaskedAt < UNASKED_MS) return false;
        this.unaskedAt = now;
        return true;
    }
}
