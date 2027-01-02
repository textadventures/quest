// <qv-more>: the "More below" button, shown just above the command bar while the transcript carries
// on below what's in view.
//
// At the end of a turn, the output scrolls to where the turn started (output.ts), so a long turn
// is read from its beginning, which leaves its end below the fold with nothing to say so. This
// button says so. Clicking it pages down by a screenful, less a couple of lines, rather than
// jumping to the end: the player is reading from the top, and a jump would skip whatever was
// between. It hides once the end of the output (and the command bar) is in view, and never shows
// when everything fits. Once the end has been in view it stays hidden until more output arrives:
// a player scrolling back up to reread has already seen what's below.
//
// It isn't a live region and nothing announces it: it's an ordinary button in the tab order,
// between the transcript and the command bar.

import { player } from './player';

// How far the end can be past the edge and still count as in view, for rounding.
export const TOLERANCE = 4;
// Showing waits for the page to settle, so a smooth scroll to the start of a turn that ends in
// view doesn't flash the button on the way. Hiding doesn't wait.
const SHOW_DELAY = 150;
// The gap between the button and the command bar (or the bottom of the window).
const GAP = 8;

export class QvMore extends HTMLElement {
    #button: HTMLButtonElement | null = null;
    #frame = 0;
    #showTimer = 0;
    #clickTimer = 0;
    // Bumped whenever something is added to the output, so a check started before then can tell.
    #added = 0;
    #resizeObserver: ResizeObserver | null = null;
    #mutationObserver: MutationObserver | null = null;
    // Whether the end of the output has been in view since anything was last added to it.
    #seenEnd = false;

    connectedCallback(): void {
        this.#button = this.querySelector('button');
        this.#button?.addEventListener('click', this.#onClick);
        window.addEventListener('scroll', this.#schedule, { passive: true });
        window.addEventListener('resize', this.#schedule, { passive: true });
        // The output growing (a turn's text, an image arriving) or the bars around it changing
        // size; scrolling covers the rest.
        this.#resizeObserver = new ResizeObserver(this.#schedule);
        const p = player();
        for (const part of [p?.output, p?.commandBar, p?.querySelector('.qv-footer'), p?.querySelector('.qv-header')]) {
            if (part) this.#resizeObserver.observe(part);
        }
        // Anything added to the output is something not yet read. Removals (a cleared screen, a
        // menu's options hidden once answered) aren't.
        this.#mutationObserver = new MutationObserver((records) => {
            if (records.some((r) => r.type === 'characterData' || r.addedNodes.length > 0)) {
                this.#seenEnd = false;
                this.#added++;
                this.#schedule();
            }
        });
        if (p?.output) this.#mutationObserver.observe(p.output, { childList: true, characterData: true, subtree: true });
        this.#schedule();
    }

    disconnectedCallback(): void {
        this.#button?.removeEventListener('click', this.#onClick);
        window.removeEventListener('scroll', this.#schedule);
        window.removeEventListener('resize', this.#schedule);
        this.#resizeObserver?.disconnect();
        this.#resizeObserver = null;
        this.#mutationObserver?.disconnect();
        this.#mutationObserver = null;
        cancelAnimationFrame(this.#frame);
        clearTimeout(this.#showTimer);
        clearTimeout(this.#clickTimer);
        this.#frame = this.#showTimer = this.#clickTimer = 0;
    }

    // Measured in an animation frame, once layout has caught up, and at most once a frame.
    #schedule = (): void => {
        if (this.#frame) return;
        this.#frame = requestAnimationFrame(() => {
            this.#frame = 0;
            this.#update();
        });
    };

    #update(): void {
        const button = this.#button;
        if (!button) return;
        const below = measure();
        if (!below || this.#seenEnd) {
            // Fitting counts as seeing the end too, so nothing that was in view shows it later.
            if (!below) this.#seenEnd = true;
            clearTimeout(this.#showTimer);
            this.#showTimer = 0;
            this.#hide();
            return;
        }
        this.style.setProperty('--qv-more-bottom', `${window.innerHeight - below.limit + GAP}px`);
        this.style.setProperty('--qv-more-x', `${below.centre}px`);
        if (!button.hidden) return;
        clearTimeout(this.#showTimer);
        this.#showTimer = window.setTimeout(() => {
            this.#showTimer = 0;
            // Still true once things have settled?
            if (!this.#seenEnd && measure()) button.hidden = false;
        }, SHOW_DELAY);
    }

    #hide(): void {
        const button = this.#button;
        if (!button || button.hidden) return;
        const hadFocus = button.contains(document.activeElement);
        button.hidden = true;
        // Focus on the button would be lost with it: the command bar is where the player goes next.
        if (hadFocus) {
            player()?.commandBar?.focusInput();
            if (document.activeElement === button) button.blur();
        }
    }

    #onClick = (): void => {
        const below = measure();
        if (!below) return;
        const header = document.querySelector<HTMLElement>('qv-player .qv-header');
        const top = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
        // A screenful of the transcript, keeping its last couple of lines in view for context.
        const output = player()?.output;
        const lineHeight = output ? parseFloat(getComputedStyle(output).lineHeight) || 24 : 24;
        const page = Math.max(lineHeight, below.limit - top - 2 * lineHeight);
        const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        const before = window.scrollY;
        const added = this.#added;
        window.scrollBy({ top: page, behavior: smooth ? 'smooth' : 'instant' });
        // If the page didn't move, there was nowhere further to go, whatever measure() made of the
        // bars' positions: hide rather than leave a button that does nothing. Not if more output
        // has arrived since, which hasn't been seen.
        clearTimeout(this.#clickTimer);
        this.#clickTimer = window.setTimeout(() => {
            this.#clickTimer = 0;
            if (window.scrollY !== before || this.#added !== added || !this.#button || this.#button.hidden) return;
            this.#seenEnd = true;
            this.#schedule();
        }, SHOW_DELAY);
    };
}

/** Whether there's more of the transcript below what's in view, as for the button. */
export function moreBelow(): boolean {
    return measure() !== null;
}

/**
 * Whether there's more of the transcript below what's in view: its end below the top of the
 * command bar (or the bottom bar, or the window), or the command bar itself below the window.
 * Returns where the button goes if so, or null if not.
 */
function measure(): { limit: number; centre: number } | null {
    const p = player();
    const output = p?.output;
    if (!p || !output || output.hidden || !output.isConnected) return null;
    const viewport = window.innerHeight;
    // Scrolled as far as the page goes, nothing more can come into view. The checks below compare
    // positions against innerHeight, which can disagree with where a sticky bar is drawn while a
    // mobile browser's toolbar slides in or out (Firefox on Android), leaving the bar a few pixels
    // "below" the window at the very end of the page. Firefox says how far the page scrolls
    // (scrollTopMax), which is the one to trust; elsewhere, work it out without innerHeight.
    const root = document.scrollingElement ?? document.documentElement;
    const maxScroll = (root as Element & { scrollTopMax?: number }).scrollTopMax ?? root.scrollHeight - root.clientHeight;
    if (maxScroll - window.scrollY <= TOLERANCE) return null;
    // What stays at the bottom of the window: the bottom bar in the drawer and sheet layouts, the
    // command bar elsewhere (unless the game has hidden it).
    const footer = p.querySelector<HTMLElement>('.qv-footer');
    const bar = footer && getComputedStyle(footer).display !== 'contents' ? footer : p.commandBar;
    const barRect = bar && !bar.hidden && bar.offsetHeight > 0 ? bar.getBoundingClientRect() : null;
    const limit = barRect ? Math.min(viewport, barRect.top) : viewport;
    const last = output.lastElementChild;
    const end = last ? last.getBoundingClientRect().bottom : output.getBoundingClientRect().top;
    const more = end > limit + TOLERANCE || (barRect != null && barRect.bottom > viewport + TOLERANCE);
    if (!more) return null;
    const rect = output.getBoundingClientRect();
    return { limit, centre: rect.left + rect.width / 2 };
}
