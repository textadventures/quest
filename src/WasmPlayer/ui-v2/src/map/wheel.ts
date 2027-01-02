// What a wheel event over the map means. Browsers send a mouse wheel, a touchpad's two-finger
// scroll and a touchpad pinch all as wheel events, and only the pinch is marked (ctrlKey). A
// mouse wheel zooms the map, as it always has, and a two-finger scroll pans it, so the rest has
// to be told apart from what the events look like.

export type WheelAction = 'pinch' | 'pan' | 'zoom';

/**
 * The parts of a WheelEvent this looks at; wheelDeltaY is the old, non-standard field. Copy them
 * out of the event reading deltaMode first: Firefox reports a mouse wheel in pixels unless it is.
 */
export interface WheelLike {
    ctrlKey: boolean;
    deltaMode: number;
    deltaX: number;
    deltaY: number;
    wheelDeltaY?: number;
    timeStamp: number;
}

// Events closer together than this are one gesture, decided by its first event, so a scroll
// never turns into a zoom halfway through (a touchpad's later and momentum events can be as big
// as a wheel's).
const GESTURE_GAP_MS = 300;

// A touchpad scroll's first event is smaller than this; a mouse wheel's first notch is bigger.
const TOUCHPAD_START_PX = 10;

/**
 * Whether the first event of a gesture looks like a touchpad's scroll rather than a mouse wheel.
 * On macOS both come in pixels with the same old units (3 per pixel), so what tells them apart is
 * that a touchpad scroll starts gently, a pixel or two, and seldom dead straight, while a mouse
 * wheel's first notch is 12 pixels or more and never sideways.
 */
export function looksLikeTouchpad(e: WheelLike): boolean {
    if (e.deltaMode !== 0) return false; // Lines or pages: a mouse wheel (Firefox).
    if (e.deltaX !== 0) return true; // Mouse wheels only scroll sideways with shift held.
    const legacy = e.wheelDeltaY;
    // A notch of 120 in the old units is a mouse wheel (Chrome and Edge on Windows).
    if (legacy != null && legacy !== 0 && legacy % 120 === 0) return false;
    return Math.abs(e.deltaY) < TOUCHPAD_START_PX;
}

/** Sorts wheel events into gestures and says what each one does. */
export class WheelGestures {
    #action: WheelAction | null = null;
    #last = -Infinity;

    action(e: WheelLike): WheelAction {
        const fresh = e.timeStamp - this.#last > GESTURE_GAP_MS;
        this.#last = e.timeStamp;
        if (e.ctrlKey) return (this.#action = 'pinch');
        if (fresh || this.#action === 'pinch' || this.#action == null) {
            this.#action = looksLikeTouchpad(e) ? 'pan' : 'zoom';
        } else if (this.#action === 'zoom' && e.deltaX !== 0) {
            // A touchpad scroll that started too briskly to tell, now showing itself.
            this.#action = 'pan';
        }
        return this.#action;
    }
}
