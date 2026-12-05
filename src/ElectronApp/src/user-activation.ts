// Whether a player window's page has a real user gesture behind it, as a browser's popup blocker
// asks (#3366). A game's script can window.open the TranscriptViewer as the player's own link
// does, and main opens the viewer, or brings it forward, for it; without a gesture to go on, a
// game on a timer could do that over and over, and the player couldn't type a command.
//
// Main sees the window's real input (WebContents' input-event, from the browser process: a
// page's own script can't make one), and counts a click, a key or a tap as a gesture for a short
// while after it. Each gesture allows one open, as a browser's transient activation does.
//
// Kept free of any electron import so test/user-activation.test.ts can run it under plain node.

// How long after a gesture an open still counts: long enough for the page to handle the click
// and ask, short enough that a game can't save one up.
export const ACTIVATION_MS = 2000;

// The input that counts, as in Chromium: a mouse button or touch, or a key.
const ACTIVATING = new Set(["mouseDown", "mouseUp", "rawKeyDown", "keyDown", "touchEnd", "gestureTap"]);

export class UserActivation {
    private at: number | null = null;

    // A real input event in the window.
    note(type: string, now: number): void {
        if (ACTIVATING.has(type)) this.at = now;
    }

    // Whether there was a gesture just now, and uses it up if so.
    take(now: number): boolean {
        if (this.at === null || now - this.at > ACTIVATION_MS) return false;
        this.at = null;
        return true;
    }
}
