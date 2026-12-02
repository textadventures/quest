// Playing with a game controller (issue #3044), through the browser's Gamepad API. It belongs to
// the host, not to either player UI, so it works the same on legacy and v2, and in games that
// don't know about it. The controller mostly acts as a keyboard would: it moves focus between the
// choices on screen and uses the focused one, which screen readers already announce, and it sends
// commands through the UI's own sendCommand, which already ignores them while a turn is running.
//
// The standard layout (https://w3c.github.io/gamepad/#remapping):
//
//   D-pad or left stick   north / south / west / east, in the game's own words; two arrows
//                         together on the d-pad, or the stick pushed to a corner, the diagonals
//   LT or RT held + d-pad up / down / out / in
//   LB / RB               previous / next choice (links, buttons, menu items)
//   A                     use the focused choice, as Enter does
//   B                     close a menu or popup, or cancel a menu that can be cancelled
//   X / Y                 look / inventory
//   LT or RT held + X     wait
//   LT or RT held + Y     read the last output again (as does Back)
//   Start                 open the controller menu: saved games, and a guide to the buttons
//
// While a menu, dialog or popup is open the d-pad moves between its choices instead, and while
// the game waits for a key press, any button continues. The guide names the buttons as the
// connected controller does (✕ and Options on a PlayStation controller, A and Menu on an Xbox one).
//
// wasm-player.js tells it what the game is doing (QuestGamepad.beginWait and so on) and gives it
// the host calls it needs (attach). A controller only reaches the page once a button has been
// pressed while the page has focus, which is when gamepadconnected fires.

(function () {
    'use strict';

    const BUTTONS = {
        a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7,
        back: 8, start: 9,
    };
    const DPAD = { up: 12, down: 13, left: 14, right: 15 };
    // The stick counts as pushed past STICK_THRESHOLD, and as let go below STICK_RELEASE, so it
    // doesn't flicker on and off at the edge.
    const STICK_THRESHOLD = 0.6;
    const STICK_RELEASE = 0.4;
    // The stick has to stay in one of its eight directions this long before it moves, so pushing
    // it to a corner doesn't go north on the way to northeast.
    const STICK_SETTLE = 60;
    // A thumb rolling onto a d-pad corner lands on one arrow a moment before the other. Where a
    // diagonal exit could be what's meant, the first arrow waits this long for the second.
    const DIAGONAL_WAIT = 80;
    const TRIGGER_THRESHOLD = 0.5;
    // LB and RB repeat while held, after a pause, so a long list can be walked through.
    const REPEAT_DELAY = 450;
    const REPEAT_INTERVAL = 180;
    const REPEATING = new Set(['lb', 'rb']);

    // Core's default compass words, in its order; the game replaces them with its own
    // (setCompassDirections) when it starts.
    const DEFAULT_DIRECTIONS = ['northwest', 'north', 'northeast', 'west', 'east', 'southwest', 'south',
        'southeast', 'up', 'down', 'in', 'out'];
    const DIRECTION_INDEX = {
        northwest: 0, north: 1, northeast: 2, west: 3, east: 4, southwest: 5, south: 6, southeast: 7,
        up: 8, down: 9, in: 10, out: 11,
    };
    // The stick's eight directions, anticlockwise from east, as Math.atan2 measures.
    const STICK_POINTS = ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast'];
    const DIAGONALS_BESIDE = {
        north: ['northeast', 'northwest'], east: ['northeast', 'southeast'],
        south: ['southeast', 'southwest'], west: ['northwest', 'southwest'],
    };
    // With a trigger held, the d-pad's arrows go up, down, out and in.
    const WITH_TRIGGER = { north: 'up', south: 'down', west: 'out', east: 'in' };
    const DEFAULT_COMMANDS = { look: 'look', inventory: 'inventory', wait: 'wait' };

    let host = null;
    let directions = DEFAULT_DIRECTIONS;
    // The directions the player can go in now, from updateCompass; null until the game says, and
    // then nothing is held back.
    let availableDirections = null;
    let waiting = false;
    let turnStart = null;
    const pads = new Map();
    let polling = false;
    let announcer = null;
    // The kind of controller last used, for naming its buttons.
    let kind = 'xbox';
    let toastTimer;

    // ── What the host tells it ──────────────────────────────────────────────────────────────────

    const QuestGamepad = {
        /**
         * host: {
         *   sendCommand(text)       sends a command as if the player had typed it
         *   commandWord(name)       the game's word for "look", "inventory" or "wait", or ""
         *   outputElement()         the element holding the game's output, or null
         *   savedGames()            'off' where there's no saving, 'busy' mid-turn, else 'ready'
         *   openSavedGames()        opens the saved games dialog
         *   chromeString(key, text) a player string in the game's language
         * }
         */
        attach(newHost) {
            host = newHost;
            window.addEventListener('gamepadconnected', onConnected);
            window.addEventListener('gamepaddisconnected', onDisconnected);
            // One that was connected before this page loaded, and has been used on it already.
            for (const pad of getPads()) addPad(pad, false);
            startPolling();
        },
        reset() {
            directions = DEFAULT_DIRECTIONS;
            availableDirections = null;
            waiting = false;
            turnStart = null;
        },
        setCompassDirections(dirs) {
            if (Array.isArray(dirs) && dirs.length >= DEFAULT_DIRECTIONS.length) directions = dirs;
        },
        updateCompass(data) {
            availableDirections = typeof data === 'string' ? data.split('/').filter(Boolean) : null;
        },
        beginWait() {
            waiting = true;
        },
        endWait() {
            waiting = false;
        },
        /** The player has started a turn: what the game shows from now on is that turn's output. */
        markTurnStart() {
            const output = host?.outputElement();
            turnStart = output ? { output, length: output.textContent.length } : null;
        },
        /** The text of the last turn's output, for "read it again". */
        lastOutputText,
    };
    window.QuestGamepad = QuestGamepad;

    // ── Controllers coming and going ────────────────────────────────────────────────────────────

    function getPads() {
        try {
            return [...(navigator.getGamepads?.() ?? [])].filter(Boolean);
        } catch {
            // Blocked by the page's permissions policy (an iframe without allow="gamepad").
            return [];
        }
    }

    function addPad(pad, announceIt) {
        if (pads.has(pad.index)) return;
        // What's already held down when it connects doesn't count as a press.
        const stickPoint = readStick(pad, null);
        pads.set(pad.index, {
            pressed: readInputs(pad),
            heldSince: new Map(),
            dpad: { pending: null, done: !!readDpad(pad) },
            stick: { point: stickPoint, since: 0, done: !!stickPoint },
        });
        if (pad.mapping === 'standard') kind = controllerKind(pad);
        if (announceIt) {
            const text = pad.mapping === 'standard'
                ? string('ControllerConnected', 'Controller connected. Press [button] for the controller menu.')
                    .replace('[button]', buttonName('start'))
                : string('ControllerNotRecognised', "Controller connected, but its buttons aren't recognised.");
            announce(text);
            showToast(text);
        }
    }

    function onConnected(e) {
        const pad = e.gamepad ?? getPads().find(p => !pads.has(p.index));
        if (pad) addPad(pad, true);
        startPolling();
    }

    function onDisconnected(e) {
        const index = e.gamepad?.index;
        if (index === undefined || !pads.delete(index)) return;
        announce(string('ControllerDisconnected', 'Controller disconnected.'));
    }

    function startPolling() {
        if (polling || pads.size === 0) return;
        polling = true;
        requestAnimationFrame(poll);
    }

    // Each frame, while a controller is connected. requestAnimationFrame stops in a background
    // tab, which is right: a controller shouldn't play a game the player isn't looking at.
    function poll(now) {
        if (pads.size === 0) {
            polling = false;
            return;
        }
        const current = new Map(getPads().map(p => [p.index, p]));
        for (const [index, padState] of pads) {
            const pad = current.get(index);
            if (pad && pad.mapping === 'standard') update(pad, padState, now);
        }
        requestAnimationFrame(poll);
    }

    // ── Reading buttons ─────────────────────────────────────────────────────────────────────────

    function readInputs(pad) {
        const held = new Set();
        const button = (i, threshold = 0.5) => {
            const b = pad.buttons[i];
            return !!b && (b.pressed || b.value > threshold);
        };
        for (const [name, i] of Object.entries(BUTTONS)) {
            if (button(i, name === 'lt' || name === 'rt' ? TRIGGER_THRESHOLD : 0.5)) held.add(name);
        }
        return held;
    }

    const isHeld = (pad, i) => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);

    // The compass point the d-pad's arrows make together, or null. Opposite arrows cancel out.
    function readDpad(pad) {
        const dx = isHeld(pad, DPAD.right) - isHeld(pad, DPAD.left);
        const dy = isHeld(pad, DPAD.up) - isHeld(pad, DPAD.down);
        if (!dx && !dy) return null;
        return STICK_POINTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    }

    // The compass point the left stick is pushed towards, or null; `previous` is the one it was
    // pushed towards last time, which it keeps until it's let go further.
    function readStick(pad, previous) {
        const [x = 0, y = 0] = pad.axes;
        if (Math.hypot(x, y) < (previous ? STICK_RELEASE : STICK_THRESHOLD)) return null;
        // The stick's y is positive downwards.
        return STICK_POINTS[(Math.round(Math.atan2(-y, x) / (Math.PI / 4)) + 8) % 8];
    }

    // Whether the arrow just pressed could be the first half of a diagonal the player can take,
    // so is worth waiting for the second. Not in a menu, while waiting for a key, or with a
    // trigger held, where diagonals mean nothing.
    function mightBeDiagonal(point, modifier) {
        if (modifier || waiting || openScope() || !DIAGONALS_BESIDE[point]) return false;
        if (!availableDirections) return true;
        return DIAGONALS_BESIDE[point].some(p => availableDirections.includes(directions[DIRECTION_INDEX[p]]));
    }

    function updateDirections(pad, padState, now, modifier) {
        // The d-pad: one move per press, waiting briefly for a second arrow where that matters.
        const dpad = padState.dpad;
        const point = readDpad(pad);
        if (!point) {
            // Let go before the wait was up: a quick tap of one arrow.
            if (dpad.pending) direction(dpad.pending.point, dpad.pending.modifier);
            dpad.pending = null;
            dpad.done = false;
        } else if (!dpad.done) {
            if (dpad.pending) {
                if (!DIAGONALS_BESIDE[point] || now >= dpad.pending.deadline) {
                    direction(DIAGONALS_BESIDE[point] ? dpad.pending.point : point, dpad.pending.modifier);
                    dpad.pending = null;
                    dpad.done = true;
                }
            } else if (mightBeDiagonal(point, modifier)) {
                dpad.pending = { point, modifier, deadline: now + DIAGONAL_WAIT };
            } else {
                direction(point, modifier);
                dpad.done = true;
            }
        }

        // The left stick: one move per push, once it has settled on a direction.
        const stick = padState.stick;
        const stickPoint = readStick(pad, stick.point);
        if (stickPoint !== stick.point) {
            stick.point = stickPoint;
            stick.since = now;
            if (!stickPoint) stick.done = false;
        } else if (stickPoint && !stick.done && now - stick.since >= STICK_SETTLE) {
            direction(stickPoint, modifier);
            stick.done = true;
        }
    }

    function update(pad, padState, now) {
        const held = readInputs(pad);
        if (held.size > 0 && !padState.pressed.size) kind = controllerKind(pad);
        const modifier = held.has('lt') || held.has('rt');
        for (const name of held) {
            if (name === 'lt' || name === 'rt') continue;
            if (!padState.pressed.has(name)) {
                padState.heldSince.set(name, now);
                press(name, modifier);
            } else if (REPEATING.has(name)) {
                const since = padState.heldSince.get(name) ?? now;
                if (now - since >= REPEAT_DELAY) {
                    padState.heldSince.set(name, now - REPEAT_DELAY + REPEAT_INTERVAL);
                    press(name, modifier);
                }
            }
        }
        for (const name of padState.pressed) {
            if (!held.has(name)) padState.heldSince.delete(name);
        }
        padState.pressed = held;
        updateDirections(pad, padState, now, modifier);
    }

    // ── What each button does ───────────────────────────────────────────────────────────────────

    function press(name, modifier) {
        // Start opens and closes the controller menu, whatever else is going on.
        if (name === 'start') {
            toggleMenu();
            return;
        }
        const scope = openScope();
        if (waiting && !scope) {
            continueWait();
            return;
        }
        // In a menu, dialog or popup, the buttons that send commands do nothing: the game isn't
        // what the player is looking at.
        if (scope && (name === 'x' || name === 'y')) return;
        switch (name) {
            case 'lb': return moveFocus(-1);
            case 'rb': return moveFocus(1);
            case 'a': return activate();
            case 'b': return cancel();
            case 'x': return command(modifier ? 'wait' : 'look');
            case 'y': return modifier ? readAgain() : command('inventory');
            case 'back': return readAgain();
        }
    }

    // A compass point from the d-pad or the stick.
    function direction(point, modifier) {
        const scope = openScope();
        if (waiting && !scope) {
            continueWait();
            return;
        }
        // In a menu, dialog or popup, up and left go to the previous choice, down and right the next.
        if (scope) {
            if (point === 'north' || point === 'west') moveFocus(-1);
            else if (point === 'south' || point === 'east') moveFocus(1);
            return;
        }
        if (modifier) {
            if (WITH_TRIGGER[point]) go(WITH_TRIGGER[point]);
            return;
        }
        go(point);
    }

    function go(point) {
        const word = directions[DIRECTION_INDEX[point]];
        if (!word) return;
        // Where the compass button would be disabled, say so rather than taking a turn over it.
        // Not in the transcript: it's said, and shown for a moment.
        if (availableDirections && !availableDirections.includes(word)) {
            const text = string('ControllerNoExit', "You can't go [direction].").replace('[direction]', word);
            announce(text);
            showToast(text, 2500);
            return;
        }
        host?.sendCommand(word);
    }

    function command(name) {
        host?.sendCommand(host.commandWord(name) || DEFAULT_COMMANDS[name]);
    }

    // As any key does: both UIs listen for a key press on the page to end a wait.
    function continueWait() {
        document.body.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', code: 'Enter', bubbles: true, cancelable: true,
        }));
    }

    function readAgain() {
        const text = lastOutputText();
        if (text) announce(text);
    }

    function lastOutputText() {
        const output = host?.outputElement();
        if (!output) return '';
        const text = output.textContent ?? '';
        // A cleared screen, or a different game since: all of what's there now is the last output.
        const sameOutput = turnStart && turnStart.output === output && turnStart.length <= text.length;
        return (sameOutput ? text.slice(turnStart.length) : text).replace(/\s+/g, ' ').trim();
    }

    // ── Choices and focus ───────────────────────────────────────────────────────────────────────

    const CHOICE_SELECTOR = 'a[href], a.cmdlink, button, select, summary, [tabindex], [role="menuitem"], '
        + '[role="option"], input[type="checkbox"], input[type="radio"], input[type="button"], '
        + 'input[type="submit"]';

    function isVisible(el) {
        return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    }

    function isChoice(el) {
        if (el.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), '
            + 'textarea, [contenteditable=""], [contenteditable="true"]')) {
            return false;
        }
        if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('disabled')) return false;
        // A roving item (a menu item or list option) is reachable even with tabindex -1, as the
        // arrow keys reach it; anything else with tabindex -1 has been taken out of Tab's order.
        if (el.tabIndex < 0 && el.hasAttribute('tabindex') && !el.matches('[role="menuitem"], [role="option"]')) {
            return false;
        }
        if (el.closest('[inert], [aria-hidden="true"]')) return false;
        return isVisible(el);
    }

    function lastOf(selector, test = isVisible) {
        let nodes;
        try {
            nodes = [...document.querySelectorAll(selector)];
        } catch {
            return null; // :popover-open in a browser without popovers
        }
        return nodes.reverse().find(test) ?? null;
    }

    // What's open on top of the game, whose choices the controller moves between: a menu or
    // popup first, then a modal dialog (v2's menus, the host's own), then legacy's jQuery UI
    // dialog. Null when nothing is.
    function openScope() {
        return lastOf('div[id^="jjmenu"]')
            ?? lastOf(':popover-open')
            ?? lastOf('dialog[open]', (d) => d.matches(':modal'))
            ?? lastOf('.ui-dialog');
    }

    function moveFocus(delta) {
        const scope = openScope() ?? document.body;
        const active = document.activeElement;

        // Legacy's menu dialog is a list box: move through its options first.
        if (active instanceof HTMLSelectElement && scope.contains(active)) {
            const next = active.selectedIndex + delta;
            if (next >= 0 && next < active.options.length) {
                active.selectedIndex = next;
                active.dispatchEvent(new Event('change', { bubbles: true }));
                return;
            }
        }

        const choices = [...scope.querySelectorAll(CHOICE_SELECTOR)].filter(isChoice);
        if (choices.length === 0) return;
        let target;
        const index = choices.indexOf(active);
        if (index >= 0) {
            target = choices[index + delta];
        } else if (active && active !== document.body && scope.contains(active)) {
            // From the command box (or anything else that isn't a choice), the nearest choice
            // that way, as Tab and Shift+Tab would: back from the command box is the newest output.
            target = delta > 0
                ? choices.find(el => active.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
                : choices.findLast(el => active.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
        } else {
            target = delta > 0 ? choices[0] : choices[choices.length - 1];
        }
        if (!target) return;
        target.focus();
        // An old game's link that was never made focusable.
        if (document.activeElement !== target) {
            target.setAttribute('tabindex', '0');
            target.focus();
        }
    }

    function activate() {
        const el = document.activeElement;
        if (!el || el === document.body || !isChoice(el)) return;
        if (el instanceof HTMLSelectElement) {
            // Legacy's menu dialog: its first button chooses the selected option.
            el.closest('.ui-dialog')?.querySelector('.ui-dialog-buttonpane button')?.click();
            return;
        }
        if (el.matches('[role="option"]')) {
            // A list option's Enter does more than a click (legacy's lists move on to the verbs).
            el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
            return;
        }
        el.click();
    }

    function cancel() {
        const active = document.activeElement;
        const escape = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
        (active && active !== document.body ? active : document.body).dispatchEvent(escape);
        // A menu that handles Escape itself (legacy's verb menus, v2's).
        if (escape.defaultPrevented) return;

        const popover = lastOf(':popover-open');
        if (popover) {
            popover.hidePopover();
            return;
        }
        // What Escape does to a modal dialog, which a made-up key press doesn't: a cancel event,
        // which a dialog that can't be cancelled refuses.
        const dialog = lastOf('dialog[open]', (d) => d.matches(':modal'));
        if (dialog) {
            const cancelEvent = new Event('cancel', { cancelable: true });
            dialog.dispatchEvent(cancelEvent);
            if (!cancelEvent.defaultPrevented) dialog.close();
            return;
        }
        // Legacy's jQuery UI dialogs: only one that can be cancelled shows its close button.
        const close = lastOf('.ui-dialog')?.querySelector('.ui-dialog-titlebar-close');
        if (close && isVisible(close)) close.click();
    }

    // ── The controller menu and its guide ──────────────────────────────────────────────────────

    function controllerKind(pad) {
        const id = pad.id ?? '';
        if (/054c|playstation|dualshock|dualsense|wireless controller/i.test(id)) {
            return /0ce6|0df2|dualsense/i.test(id) ? 'ps5' : 'ps4';
        }
        if (/057e|nintendo|pro controller|joy-con/i.test(id)) return 'nintendo';
        return 'xbox';
    }

    // Each kind's names for the buttons of the standard layout, which is by position: the bottom
    // face button is A on an Xbox controller, ✕ on a PlayStation one and B on a Nintendo one. A
    // shape is [symbol, string key, English name]: the symbol is shown, its name read out.
    const SHAPES = {
        a: ['✕', 'ControllerButtonCross', 'Cross'],
        b: ['○', 'ControllerButtonCircle', 'Circle'],
        x: ['□', 'ControllerButtonSquare', 'Square'],
        y: ['△', 'ControllerButtonTriangle', 'Triangle'],
    };
    const BUTTON_NAMES = {
        xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', triggers: 'LT/RT', back: 'View', start: 'Menu' },
        ps4: { ...SHAPES, lb: 'L1', rb: 'R1', triggers: 'L2/R2', back: 'Share', start: 'Options' },
        ps5: { ...SHAPES, lb: 'L1', rb: 'R1', triggers: 'L2/R2', back: 'Create', start: 'Options' },
        nintendo: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', triggers: 'ZL/ZR', back: '−', start: '+' },
    };

    function buttonName(button) {
        const name = BUTTON_NAMES[kind][button];
        return Array.isArray(name) ? `${name[0]} ${string(name[1], name[2])}` : name;
    }

    function buttonElement(button) {
        if (button === 'dpad') return document.createTextNode(string('ControllerDpad', 'D-pad'));
        if (button === 'dpadcorner') return document.createTextNode(string('ControllerDpadCorner', 'Two d-pad arrows'));
        const name = BUTTON_NAMES[kind][button];
        if (!Array.isArray(name)) return document.createTextNode(name);
        const span = document.createElement('span');
        const symbol = document.createElement('span');
        symbol.setAttribute('aria-hidden', 'true');
        symbol.textContent = name[0] + ' ';
        span.append(symbol, string(name[1], name[2]));
        return span;
    }

    // The guide's rows: the buttons (joined by + when held together, / for either), and what they do.
    const HELP_ROWS = [
        [['dpad'], 'ControllerHelpMove', 'Go north, south, west or east'],
        [['dpadcorner'], 'ControllerHelpMoveDiagonal', 'Go northeast, northwest, southeast or southwest'],
        [['triggers', '+', 'dpad'], 'ControllerHelpMoveVertical', 'Go up, down, out or in'],
        [['lb', '/', 'rb'], 'ControllerHelpChoices', 'Previous or next link or button'],
        [['a'], 'ControllerHelpUse', "Use the link or button you're on"],
        [['b'], 'ControllerHelpCancel', 'Close a menu, or cancel'],
        [['x'], 'ControllerHelpLook', 'Look'],
        [['y'], 'ControllerHelpInventory', 'Inventory'],
        [['triggers', '+', 'x'], 'ControllerHelpWait', 'Wait'],
        [['back'], 'ControllerHelpReadAgain', 'Read the last text again'],
        [['start'], 'ControllerHelpMenu', 'Open the controller menu'],
    ];

    function renderHelp() {
        const list = document.getElementById('qv-controller-help-list');
        if (!list) return;
        list.replaceChildren(...HELP_ROWS.map(([buttons, key, fallback]) => {
            const row = document.createElement('li');
            row.tabIndex = 0;
            const names = document.createElement('span');
            names.className = 'qv-controller-button';
            for (const part of buttons) {
                names.append(part === '+' || part === '/' ? ` ${part} ` : buttonElement(part));
            }
            const action = document.createElement('span');
            action.textContent = string(key, fallback);
            row.append(names, action);
            return row;
        }));
    }

    let dialogsWired = false;

    function wireDialogs() {
        if (dialogsWired) return;
        dialogsWired = true;
        for (const close of document.querySelectorAll('.qv-controller-close')) {
            close.addEventListener('click', () => close.closest('dialog')?.close());
        }
        document.getElementById('qv-controller-menu-saves')?.addEventListener('click', () => {
            document.getElementById('qv-controller-menu')?.close();
            if (host?.savedGames() === 'ready') host.openSavedGames();
        });
        document.getElementById('qv-controller-menu-help')?.addEventListener('click', openHelp);
    }

    function openHelp() {
        const help = document.getElementById('qv-controller-help');
        if (!help) return;
        wireDialogs();
        renderHelp();
        if (!help.open) help.showModal();
        help.querySelector('#qv-controller-help-list li')?.focus();
    }

    function toggleMenu() {
        const menu = document.getElementById('qv-controller-menu');
        const help = document.getElementById('qv-controller-help');
        if (!menu) return;
        if (menu.open || help?.open) {
            help?.close();
            menu.close();
            return;
        }
        // Not over another dialog or menu, such as the saved games dialog: B closes that first.
        if (openScope()) return;
        wireDialogs();
        const saves = document.getElementById('qv-controller-menu-saves');
        if (saves) {
            const state = host?.savedGames() ?? 'off';
            saves.hidden = state === 'off';
            saves.disabled = state !== 'ready';
        }
        menu.showModal();
        menu.querySelector('.space-y-2 button:not(:disabled)')?.focus();
    }

    function showToast(text, duration = 6000) {
        const toast = document.getElementById('qv-controller-toast');
        const card = toast?.firstElementChild;
        if (!toast || !card) return;
        card.textContent = text;
        toast.classList.remove('hidden');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.add('hidden'), duration);
    }

    // ── Saying things ───────────────────────────────────────────────────────────────────────────

    function string(key, fallback) {
        return host?.chromeString(key, fallback) ?? fallback;
    }

    function announce(text) {
        if (!announcer) {
            announcer = document.createElement('div');
            announcer.id = 'qv-gamepad-announce';
            announcer.setAttribute('role', 'status');
            announcer.setAttribute('aria-live', 'polite');
            Object.assign(announcer.style, {
                position: 'absolute', width: '1px', height: '1px', overflow: 'hidden',
                clip: 'rect(0 0 0 0)', clipPath: 'inset(50%)', whiteSpace: 'nowrap', margin: '-1px',
            });
            document.body.append(announcer);
        }
        // Emptied first, so the same text said twice is still read the second time.
        announcer.textContent = '';
        setTimeout(() => { announcer.textContent = text; }, 50);
    }
})();
