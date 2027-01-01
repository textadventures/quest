// Grows a multiline textbox to exactly fit its content (one line when empty/single-line,
// taller as more lines are typed) instead of a fixed row count that leaves blank space.
// It also sets data-multiline while the text needs more than one line beside its name,
// whether from a line break or from wrapping, live as it's typed, so a textbox can sit
// beside its name until then. That's always measured in the place beside the name, even
// if the textbox is below it now: the line below is wider, so measuring there could
// make a textbox flip between the two.
// getItem returns the element that sits in the row, and so gets data-multiline, when that's a
// wrapper around the textbox rather than the textbox itself.
export function autoResizeTextarea(
    getValue: () => string,
    getItem: (node: HTMLTextAreaElement) => HTMLElement = (node) => node,
) {
    return (node: HTMLTextAreaElement) => {
        const item = getItem(node);
        // The width of the row when the textbox was last measured, or 0 if it still needs
        // measuring, as there's nothing to measure while its panel is hidden.
        let measuredWidth = 0;
        function resize() {
            const row = item.parentElement!;
            measuredWidth = row.clientWidth;
            if (measuredWidth === 0) return;
            // Holds the row's height while the textbox is collapsed to measure it. If the
            // content got shorter, even for a moment, the panel's scroll could jump.
            row.style.minHeight = `${row.getBoundingClientRect().height}px`;
            item.dataset.multiline = "false";
            node.style.height = "auto";
            // With rows="1", clientHeight is the height of one line.
            item.dataset.multiline = String(node.scrollHeight > node.clientHeight + 1);
            node.style.height = `${node.scrollHeight}px`;
            row.style.minHeight = "";
        }
        // The textbox moves within its row while it's measured, so the browser mustn't pick
        // it to anchor the panel's scroll to, or the scroll would move with it.
        item.parentElement!.style.setProperty("overflow-anchor", "none");
        node.addEventListener("input", resize);
        // Re-measures after an external change (an undo, say) too. Effects run once the
        // markup is up to date, so the new value is already in the textbox. $derived, as
        // every edit replaces all the script's controls: only a textbox whose text changed
        // should re-measure, since collapsing a tall one can make the panel's scroll jump.
        const value = $derived(getValue());
        $effect(() => {
            void value;
            resize();
        });
        // Wrapping depends on the row's width too, which changes with the window or a pane.
        // The row rather than the textbox, whose own width changes as it moves. In a frame
        // of its own, as resizing the row inside the observer's callback is reported as an
        // error ("ResizeObserver loop completed with undelivered notifications").
        // A hidden row has no width: its textbox keeps the height it had for when it's shown.
        let frame = 0;
        const observer = new ResizeObserver(() => {
            const width = item.parentElement?.clientWidth ?? 0;
            if (width === 0 || width === measuredWidth) return;
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(resize);
        });
        observer.observe(item.parentElement!);
        return () => {
            node.removeEventListener("input", resize);
            observer.disconnect();
            cancelAnimationFrame(frame);
        };
    };
}
