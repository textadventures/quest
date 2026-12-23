// The splitter between a list and the panel on its right, in the Verbs and Attributes tabs.

export const MIN_PANEL_WIDTH = 180;

// What a drag must leave for the list and the splitter. The panels' max-width in the markup
// keeps to it too, for when the tab gets narrower after the drag.
export const MIN_LIST_WIDTH = 184;

// Pointer events, not mouse, so iPad-width touch devices can drag it too. The panel can take
// all the width its container has except MIN_LIST_WIDTH, however wide the screen is.
export function dragPanelSplitter(e: PointerEvent, panel: HTMLElement, setWidth: (width: number) => void) {
    e.preventDefault();
    const startX = e.clientX;
    // As drawn, which is less than the width last set if max-width is holding it back
    const startWidth = panel.getBoundingClientRect().width;
    const maxWidth = (panel.parentElement?.clientWidth ?? Infinity) - MIN_LIST_WIDTH;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    function onMove(moveEvent: PointerEvent) {
        const next = startWidth + (startX - moveEvent.clientX);
        setWidth(Math.max(MIN_PANEL_WIDTH, Math.min(maxWidth, next)));
    }
    function onUp() {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
    }
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
}
