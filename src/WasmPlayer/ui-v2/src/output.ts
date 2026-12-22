// <qv-output>: the transcript, a live region the game's text is appended to.
//
// Text goes into blocks: a block is a <div> with one alignment, opened by setAlignment
// (createNewDiv) and by output sections. Each block records the sections that were open when it
// was created, so hideSection and disableSection can find them. Output HTML is inserted as
// markup, without running any <script> in it: a 610 game runs its JavaScript through JS.eval
// or its own script files.

import { decorateLinks, deactivate, resetRestoredLinks, setLinkEnabled } from './links';
import { stopRestoredVideos } from './media';
import { finishRestoredEffects } from './text-effects';
import { moreBelow, TOLERANCE } from './more';
import { pictureFramePending } from './picture-frame';
import { player } from './player';
import { emit, state } from './state';

const knownImageSizes = new Map<string, { width: number; height: number }>();

export function rememberImageSize(url: string, width: number, height: number): void {
    knownImageSizes.set(url, { width, height });
}

// The gap left above the start of a turn's output when it's scrolled into view.
const TURN_START_GAP = 8;

/**
 * A <script> in output doesn't run on v2, though legacy runs it, so an author copying an old
 * snippet would see nothing happen. Say so in the console, once per game (#2608).
 */
function warnIfScript(html: string): void {
    if (state.warnedAboutScript || !/<script[\s>\/]/i.test(html)) return;
    state.warnedAboutScript = true;
    console.warn('[Quest] This game printed a <script> element, which doesn\'t run in the new player interface. '
        + 'Call your own JavaScript with JS.yourFunction () or JS.eval instead, or tick "Use the classic interface" '
        + 'on the game\'s Interface tab.');
}

export class QvOutput extends HTMLElement {
    #current: HTMLDivElement | null = null;
    #sections: string[] = [];
    // Where the current turn's output starts, measured from the top of the output, so it stays
    // right when the picture frame above changes size.
    #turnStart = 0;
    // The turn start the last scroll was for, to scroll again once an image settles: by then
    // markScrollPosition may already have moved #turnStart on to the next turn.
    #lastTurnStart = 0;
    // What scrollToEnd last scrolled for, so it can leave the page alone when nothing has been
    // added since: an event an author's script sends in the background, say, which shouldn't pull
    // a player who has scrolled up to read back down to the end. The height catches output an
    // author's script adds to the page itself; the flag, output added through addText after
    // something was taken away (a cleared screen, or a ShowMenu's options).
    #addedSinceScroll = true;
    #bottomAtLastScroll = 0;
    // While a timer is firing: whether its output is to be scrolled to, and where it starts.
    #tick: { follows: boolean; start: number } | null = null;
    // Where a smooth scroll this output started is going, until it gets there (or is stopped).
    #scrollingTo: number | null = null;
    // Whether that's the end of the transcript, rather than the start of a turn longer than the
    // window.
    #scrollingToEnd = false;
    #scrollingTimer = 0;

    connectedCallback(): void {
        this.setAttribute('role', 'log');
        this.setAttribute('aria-live', 'polite');
        // An image that's still downloading renders at no size, so the scroll position worked
        // out when it was added falls short once it arrives. load doesn't bubble, hence capture.
        this.addEventListener('load', this.#onImageSettled, true);
        this.addEventListener('error', this.#onImageSettled, true);
        window.addEventListener('scrollend', this.#onScrollEnd);
    }

    disconnectedCallback(): void {
        this.removeEventListener('load', this.#onImageSettled, true);
        this.removeEventListener('error', this.#onImageSettled, true);
        window.removeEventListener('scrollend', this.#onScrollEnd);
        this.#onScrollEnd();
    }

    #onScrollEnd = (): void => {
        this.#scrollingTo = null;
        clearTimeout(this.#scrollingTimer);
        this.#scrollingTimer = 0;
    };

    #onImageSettled = (e: Event): void => {
        if (e.target instanceof HTMLImageElement) this.rescroll();
    };

    addText(html: string): void {
        warnIfScript(html);
        const block = this.#current ?? this.setAlignment('left');
        block.insertAdjacentHTML('beforeend', html);
        markUndescribedImages(block);
        applyKnownImageSizes(block);
        decorateLinks(block);
        this.#addedSinceScroll = true;
        WebPlayer.transcript?.write(html);
        emit('outputAdded', { html });
    }

    /**
     * Adds elements v2 has built itself (a text effect), as addText adds markup. `html` is what
     * they stand for, for the transcript and outputAdded listeners.
     */
    addNodes(nodes: Node[], html: string): void {
        const block = this.#current ?? this.setAlignment('left');
        block.append(...nodes);
        this.#addedSinceScroll = true;
        WebPlayer.transcript?.write(html);
        emit('outputAdded', { html });
    }

    /** Starts a new block with this alignment (left, center, right or justify). */
    setAlignment(alignment: string): HTMLDivElement {
        // Sections open and close a block each time, often with nothing written in between.
        if (this.#current && !this.#current.hasChildNodes()) this.#current.remove();
        const block = document.createElement('div');
        block.className = 'qv-block';
        block.style.textAlign = alignment;
        if (this.#sections.length) block.dataset.qvSections = this.#sections.join(' ');
        this.append(block);
        this.#current = block;
        return block;
    }

    clearScreen(): void {
        this.replaceChildren();
        this.#current = null;
        this.setAlignment('left');
        this.#turnStart = 0;
        this.#addedSinceScroll = true;
        const top = this.#top();
        if (window.scrollY > top) window.scrollTo({ top, behavior: 'instant' });
    }

    /** Restores a saved transcript (getHtml's output). */
    loadHtml(html: string): void {
        // Parsed inert in a template first, so restored videos lose their autoplay before they load.
        const template = document.createElement('template');
        template.innerHTML = html;
        // A save made before 6.2 could keep a section that was fading out (#3248): it would come
        // back as an invisible gap.
        for (const block of template.content.querySelectorAll('.qv-hiding')) block.remove();
        stopRestoredVideos(template.content);
        finishRestoredEffects(template.content);
        this.replaceChildren(template.content);
        this.#addedSinceScroll = true;
        decorateLinks(this);
        resetRestoredLinks(this);
        // Show where the restored game left off, once it's laid out.
        requestAnimationFrame(() => {
            const root = document.scrollingElement ?? document.documentElement;
            window.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
        });
        // Carry on in a new block: the restored ones may be inside sections long since closed.
        this.#current = null;
        this.#sections = [];
    }

    getHtml(): string {
        // A section hideSection is still fading out is already gone as far as the game knows, so a
        // save taken in those 250ms mustn't keep it: restored, it would be an invisible gap (#3248).
        if (!this.querySelector('.qv-hiding')) return this.innerHTML;
        const template = document.createElement('template');
        template.innerHTML = this.innerHTML;
        for (const block of template.content.querySelectorAll('.qv-hiding')) block.remove();
        return template.innerHTML;
    }

    reset(): void {
        this.replaceChildren();
        this.#current = null;
        this.#sections = [];
        this.#turnStart = 0;
        this.#lastTurnStart = 0;
        this.#addedSinceScroll = true;
        this.#bottomAtLastScroll = 0;
        this.#tick = null;
    }

    // ── Output sections ─────────────────────────────────────────────────────

    startSection(name: string): void {
        if (this.#sections.includes(name)) return;
        this.#sections.push(name);
        this.setAlignment('left');
    }

    endSection(name: string): void {
        const index = this.#sections.indexOf(name);
        if (index === -1) return;
        this.#sections.splice(index, 1);
        this.setAlignment('left');
    }

    hideSection(name: string): void {
        this.endSection(name);
        const top = this.getBoundingClientRect().top;
        for (const block of this.#sectionBlocks(name)) {
            // A section above where the coming turn's output starts (a ShowMenu's options, hidden
            // once it's answered) is gone by the time that turn has scrolled, so the start moves
            // up by its height: otherwise the scroll overshoots the response by as much.
            const rect = block.getBoundingClientRect();
            if (rect.bottom - top <= this.#turnStart + 1) this.#turnStart = Math.max(0, this.#turnStart - rect.height);
            block.classList.add('qv-hiding');
            disableLinks(block);
            // Long enough for the fade in v2.css, which reduced motion turns off.
            setTimeout(() => block.remove(), 250);
        }
    }

    disableSection(name: string): void {
        for (const block of this.#sectionBlocks(name)) disableLinks(block);
    }

    disableCommandLinks(): void {
        for (const link of this.querySelectorAll('a.commandlink')) deactivate(link);
        player()?.verbMenu?.closeIfStale();
    }

    #sectionBlocks(name: string): HTMLElement[] {
        return [...this.querySelectorAll<HTMLElement>('[data-qv-sections]')]
            .filter((block) => block.dataset.qvSections!.split(' ').includes(name));
    }

    // ── Turns and scrolling ─────────────────────────────────────────────────

    /** Fades what's already there, when the game asked for that (fadePreviousOutput). */
    beginTurn(): void {
        if (!state.fadePreviousOutput) return;
        for (const child of this.children) child.classList.add('qv-previous-output');
    }

    clearPreviousOutputFade(): void {
        for (const child of this.querySelectorAll('.qv-previous-output')) child.classList.remove('qv-previous-output');
    }

    /** Records where the coming turn's output will start, for scrollToEnd. */
    markScrollPosition(): void {
        this.#turnStart = this.#contentBottom();
    }

    /**
     * A timer is about to fire. Nobody asked for its output, so it only scrolls into view if the
     * player has already read to the end: then the view follows it, starting from where it
     * starts. A player still reading something longer (with "More below" showing) is left where
     * they are, and the button says there's more. A command's output always scrolls, from the
     * start of its turn.
     */
    beginTick(): void {
        // A smooth scroll to the last tick's output can still be on its way: the player is
        // following, not reading back, even if the end isn't in view yet. A scroll to the start of
        // a long turn isn't following, since it stops short of the end for the player to read.
        const following = this.#scrollingToEnd && this.#scrollingTo !== null && this.#scrollingTo > window.scrollY;
        this.#tick = { follows: following || !moreBelow(), start: this.#contentBottom() };
    }

    /**
     * The timer has fired. The engine scrolls at the end of a command's turn, but not after a
     * tick (unless the tick's script resumed a prompt), so this does it. Only if the tick printed
     * something: one that the host dropped (during a walkthrough, or before the game has begun)
     * doesn't scroll. The current turn's own start (markScrollPosition) is left alone, since a
     * command or a prompt's answer may have come in while the tick ran.
     */
    endTick(): void {
        const tick = this.#tick;
        this.#tick = null;
        if (!tick?.follows) return;
        const bottom = this.#contentBottom();
        if (bottom <= tick.start + 1) return;
        this.#addedSinceScroll = false;
        this.#bottomAtLastScroll = bottom;
        this.#scrollToTurn(tick.start);
    }

    // Not offsetHeight: the output stretches to fill the column, so on a short page it ends well
    // below its text.
    #contentBottom(): number {
        const last = this.lastElementChild;
        return last ? last.getBoundingClientRect().bottom - this.getBoundingClientRect().top : 0;
    }

    /**
     * Brings the current turn's output into view: as much of it as fits, starting from the top
     * of the turn, so a long turn is read from its beginning. Only ever scrolls forwards, and
     * only when something has been added since it last did.
     */
    scrollToEnd(): void {
        const bottom = this.#contentBottom();
        if (!this.#addedSinceScroll && bottom <= this.#bottomAtLastScroll + 1) return;
        this.#addedSinceScroll = false;
        this.#bottomAtLastScroll = bottom;
        this.#scrollToTurn(this.#turnStart);
    }

    /**
     * Scrolls again for the last turn scrolled to, once something above or in it has resized. A
     * header that has grown can cover the start of that turn, so revealStart moves back for that.
     */
    rescroll(revealStart = false): void {
        this.#scrollToTurn(this.#lastTurnStart, revealStart);
    }

    #scrollToTurn(turnStart: number, revealStart = false): void {
        if (!state.autoScroll) return;
        this.#lastTurnStart = turnStart;
        // Until the frame's picture has a height, any position worked out would be short of it.
        if (pictureFramePending()) return;
        const root = document.scrollingElement ?? document.documentElement;
        const bottom = root.scrollHeight - window.innerHeight;
        const top = state.animateScroll
            ? Math.min(this.#top() + turnStart - stickyHeaderHeight() - TURN_START_GAP, bottom)
            : bottom;
        const startInViewport = this.#top() + turnStart - window.scrollY;
        const covered = revealStart && startInViewport >= 0 && startInViewport < stickyHeaderHeight();
        if (top <= window.scrollY && !covered) return;
        const smooth = state.animateScroll && !matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
        if (smooth) {
            this.#scrollingTo = top;
            // As near as moreBelow counts as the end, so a tick during the scroll is treated as one
            // just after it would be.
            this.#scrollingToEnd = bottom - top <= TOLERANCE;
            // In case scrollend never comes (a browser without it).
            clearTimeout(this.#scrollingTimer);
            this.#scrollingTimer = window.setTimeout(this.#onScrollEnd, 1500);
        }
    }

    #top(): number {
        return this.getBoundingClientRect().top + window.scrollY;
    }
}

// The header (the top bar and the picture frame) stays at the top of the viewport, covering
// whatever is under it.
function stickyHeaderHeight(): number {
    return document.querySelector<HTMLElement>('qv-player .qv-header')?.offsetHeight ?? 0;
}

// For good: a command link is deactivated, as disableCommandLinks does, or the next turn's
// updateLinks would turn it back on. The options of a ShowMenu() or Ask() that a game keeps in the
// text are {command:} links naming no command, which updateLinks always enables.
function disableLinks(scope: Element): void {
    for (const link of scope.querySelectorAll('a.cmdlink, a[data-qv-event]')) {
        if (link.classList.contains('commandlink')) deactivate(link);
        else setLinkEnabled(link, false);
    }
    player()?.verbMenu?.closeIfStale();
}

// Core's picture command (and a gamebook page's picture) writes an <img> with no alt text, which a
// screen reader would read out as its file name. Like the picture frame's, it illustrates what
// the text already says, so it's marked decorative. An author's own alt text is kept.
function markUndescribedImages(scope: Element): void {
    for (const img of scope.querySelectorAll('img:not([alt])')) img.setAttribute('alt', '');
}

// Gives an image the size wasm-player.js found when it preloaded it, so it takes up its real
// space straight away instead of pushing the text below it down when it arrives. Only images with
// no sizing of their own: an author's width, height or style keeps meaning what it did.
function applyKnownImageSizes(scope: Element): void {
    for (const img of scope.querySelectorAll('img:not([width]):not([height]):not([style])')) {
        const size = knownImageSizes.get(img.getAttribute('src') ?? '');
        if (!size) continue;
        img.setAttribute('width', String(size.width));
        img.setAttribute('height', String(size.height));
        img.classList.add('qv-sized');
    }
}
