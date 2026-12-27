// The splitter between a list and the panel on its right, in the Verbs and Attributes tabs.

import { loadPaneSize, savePaneSize, storedPaneSize, type PaneSizeName } from "./pane-sizes";

const MIN_PANEL_WIDTH = 180;

// What a drag must leave for the list and the splitter. The panels' max-width in the markup
// keeps to it too, for when the tab gets narrower after the drag.
export const MIN_LIST_WIDTH = 184;

// Pointer events, not mouse, so iPad-width touch devices can drag it too. The panel can take
// all the width its container has except MIN_LIST_WIDTH, however wide the screen is.
function dragPanelSplitter(e: PointerEvent, panel: HTMLElement, setWidth: (width: number) => void, onDone: () => void) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    // As drawn, which is less than the width last set if max-width is holding it back
    const startWidth = panel.getBoundingClientRect().width;
    let moved = false;
    const maxWidth = (panel.parentElement?.clientWidth ?? Infinity) - MIN_LIST_WIDTH;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    // A frame under the pointer (the Preview's) would take the pointer events
    document.body.classList.add("dragging-splitter");

    function onMove(moveEvent: PointerEvent) {
        // The button was let go somewhere that didn't say so, such as a context menu
        if (moveEvent.buttons === 0) {
            onEnd();
            return;
        }
        const next = startWidth + (startX - moveEvent.clientX);
        moved = true;
        setWidth(Math.max(MIN_PANEL_WIDTH, Math.min(maxWidth, next)));
    }
    function onEnd() {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onEnd);
        document.removeEventListener("pointercancel", onEnd);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        document.body.classList.remove("dragging-splitter");
        if (moved) onDone();
    }
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onEnd);
    document.addEventListener("pointercancel", onEnd);
}

// A tab's panel width, remembered (pane-sizes.ts). One for the whole page, not one per editor: the
// tab is made afresh each time another element is selected, and mustn't start at its default again.
class PanelWidth {
    readonly #name: PaneSizeName;
    #width = $state(0);
    #dragged = false;

    constructor(name: PaneSizeName, defaultWidth: number) {
        this.#name = name;
        const stored = storedPaneSize(name);
        this.#width = this.#isWidth(stored) ? stored : defaultWidth;
        // In Electron it comes through IPC, a moment later. A width dragged to before then wins.
        void loadPaneSize(name).then(size => {
            if (this.#isWidth(size) && !this.#dragged) this.#width = size;
        });
    }

    // There's no upper limit here: the panel's max-width holds it back in a narrower window.
    #isWidth(size: number | null): size is number {
        return size !== null && size >= MIN_PANEL_WIDTH;
    }

    get current(): number {
        return this.#width;
    }

    drag(e: PointerEvent, panel: HTMLElement) {
        dragPanelSplitter(e, panel, width => {
            this.#dragged = true;
            this.#width = width;
        }, () => savePaneSize(this.#name, this.#width));
    }
}

// Verbs starts wider: its list only needs a couple of narrow columns, so most of the width is
// better spent on the Behaviour panel (script/dictionary editors) than left as blank space.
export const verbsPanelWidth = new PanelWidth("verbsPanelWidth", 480);
export const attributesPanelWidth = new PanelWidth("attributesPanelWidth", 360);
