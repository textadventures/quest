// <qv-command-bar>: the prompt and the command input, with history on the up and down keys. While
// the game waits, a Continue button takes the input's place, even if the game has hidden the bar.

import { canSendCommand, sendCommand } from './engine';
import { endWait } from './prompts';
import { state } from './state';

/** input: the command input; continue: the Continue button (a wait); none: neither, briefly. */
export type CommandBarMode = 'input' | 'continue' | 'none';

// Focusing a text input opens a phone's on-screen keyboard, which covers half the screen. So while
// the player is using touch, the input is only refocused (at the end of a turn, say) if the last
// tap was on it: someone typing commands keeps their keyboard, but someone tapping links or just
// reading has to tap the input to bring it up (#2674). A touch-first device starts that way; a
// mouse click switches back to always refocusing, for touchscreen laptops.
let touchedElsewhere = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
document.addEventListener('pointerdown', (e) => {
    touchedElsewhere = e.pointerType !== 'mouse'
        && !(e.target instanceof Element && e.target.closest('.qv-command-input'));
}, true);

export class QvCommandBar extends HTMLElement {
    #form!: HTMLFormElement;
    #input!: HTMLInputElement;
    #prompt!: HTMLElement;
    #continue!: HTMLButtonElement;
    #mode: CommandBarMode = 'input';
    // The game's setVisible("command-bar", …), which doesn't apply during a wait: see #updateHidden.
    #hiddenByGame = false;
    // From when a wait starts until the input is back, so a chained wait doesn't hide the bar and
    // show it again.
    #inWait = false;
    // What had keyboard focus when a wait showed a bar the game has hidden, to give it back after.
    #focusBeforeWait: HTMLElement | null = null;
    #history: string[] = [];
    // Where up/down has got to in #history; #history.length means the line being typed.
    #historyIndex = 0;
    // What was being typed before stepping back through the history, restored on the way down.
    #draft = '';

    connectedCallback(): void {
        if (this.#input) return;
        const form = this.#form = document.createElement('form');
        form.className = 'qv-command-form';
        this.#prompt = document.createElement('span');
        this.#prompt.className = 'qv-command-prompt';
        this.#prompt.setAttribute('aria-hidden', 'true');
        this.#input = document.createElement('input');
        this.#input.type = 'text';
        this.#input.className = 'qv-command-input';
        this.#input.autocomplete = 'off';
        this.#input.spellcheck = false;
        this.#input.setAttribute('autocapitalize', 'off');
        this.#input.setAttribute('enterkeyhint', 'send');
        // The host translates it (applyChromeStrings).
        this.#input.dataset.chromeKeyAriaLabel = 'CommandInputLabel';
        this.#input.setAttribute('aria-label', 'Type your command');
        form.append(this.#prompt, this.#input);
        this.#continue = document.createElement('button');
        this.#continue.type = 'button';
        this.#continue.className = 'qv-continue';
        this.#continue.hidden = true;
        this.#continue.addEventListener('click', endWait);
        this.append(form, this.#continue);

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.#submit();
        });
        this.#input.addEventListener('keydown', (e) => this.#onKeyDown(e));
        this.updatePlaceholder();
        this.updateContinueLabel();
    }

    setMode(mode: CommandBarMode): void {
        this.#mode = mode;
        if (mode === 'continue' && !this.#inWait) this.#rememberFocus();
        if (mode !== 'none') this.#inWait = mode === 'continue';
        this.#updateHidden();
        this.#form.hidden = mode !== 'input';
        this.#continue.hidden = mode !== 'continue';
        if (mode === 'continue') this.#continue.focus({ preventScroll: true });
        if (mode === 'input') this.#restoreFocus();
    }

    #rememberFocus(): void {
        const active = document.activeElement;
        this.#focusBeforeWait = this.#hiddenByGame && active instanceof HTMLElement
            && active !== document.body && !this.contains(active) ? active : null;
    }

    // The Continue button took focus and has gone, along with the bar, so focus would be lost and
    // Tab would carry on from here, past the output's links. Focus that has moved on (to a gamebook
    // page's first choice) is left alone.
    #restoreFocus(): void {
        const before = this.#focusBeforeWait;
        this.#focusBeforeWait = null;
        const active = document.activeElement;
        if (!before || !this.hidden || (active && active !== document.body && !this.contains(active))) return;
        if (before.isConnected && !before.classList.contains('disabled') && !before.closest('.qv-hiding')) {
            before.focus({ preventScroll: true });
        }
    }

    /** The game's setVisible("command-bar", …). */
    setShown(shown: boolean): void {
        this.#hiddenByGame = !shown;
        this.#updateHidden();
    }

    // A bar the game has hidden (as every gamebook does) still shows for a wait, with only the
    // Continue button in it. Otherwise nothing on screen says the game is waiting, and there's
    // nothing to tap on a phone. On legacy the Continue link is outside the command bar.
    #updateHidden(): void {
        this.hidden = this.#hiddenByGame && !this.#inWait;
    }

    get input(): HTMLInputElement {
        return this.#input;
    }

    /** Focuses whichever control the bar is showing. */
    focusInput(): void {
        if (this.hidden) return;
        const control = this.#mode === 'input' ? this.#input : this.#mode === 'continue' ? this.#continue : null;
        if (control === this.#input && touchedElsewhere) return;
        if (control && document.activeElement !== control) control.focus({ preventScroll: true });
    }

    setPrompt(html: string): void {
        this.#prompt.innerHTML = html;
    }

    setStyle(css: string): void {
        this.#input.style.cssText = css;
    }

    /** setCommandBarPreset: borderless or shadow. Any other name is ignored. */
    setPreset(name: string): void {
        if (name === 'borderless' || name === 'shadow') this.dataset.qvPreset = name;
    }

    updateContinueLabel(): void {
        this.#continue.textContent = textOf(state.interfaceStrings.get('ContinueLabel') ?? '') || 'Continue';
    }

    /** setCommandPlaceholder wins over the game's TypeHereLabel. */
    updatePlaceholder(): void {
        this.#input.placeholder = state.commandPlaceholder
            ?? textOf(state.interfaceStrings.get('TypeHereLabel') ?? '');
    }

    #submit(): void {
        const command = this.#input.value;
        // While a turn is in progress, keep what was typed so it can be sent once it's over.
        if (command.length === 0 || !canSendCommand()) return;
        if (!sendCommand(command)) return;
        if (this.#history.at(-1) !== command) this.#history.push(command);
        this.#historyIndex = this.#history.length;
        this.#draft = '';
        this.#input.value = '';
    }

    #onKeyDown(e: KeyboardEvent): void {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const index = this.#historyIndex + (e.key === 'ArrowUp' ? -1 : 1);
        if (index < 0 || index > this.#history.length) return;
        e.preventDefault();
        if (this.#historyIndex === this.#history.length) this.#draft = this.#input.value;
        this.#historyIndex = index;
        this.#input.value = index === this.#history.length ? this.#draft : this.#history[index];
        const end = this.#input.value.length;
        this.#input.setSelectionRange(end, end);
    }
}

// Interface strings may hold markup (legacy sets them with .html()), but a placeholder is text.
function textOf(html: string): string {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content.textContent ?? '';
}
