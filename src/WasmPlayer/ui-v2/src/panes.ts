// The panes beside the transcript: <qv-pane> elements in the "panes" region (an <aside>). The
// layout puts the region in a column beside the game, a drawer opened from the top bar's panes
// button, a sheet opened from the bottom bar's, or nowhere (player.ts, v2.css).
//
// Built-in panes are in player.htm; authors add their own with QuestUI.addPane. Each carries
// data-qv-part="pane" and data-qv-pane (the contract's part names), and is a <details>, so it
// can be collapsed.
//
// A list pane's items (inventory, places and objects) are buttons that expand in place to show the
// object's verbs as a row of buttons. Unlike the verb menu that an object link in the transcript
// opens, an expanded item stays open after a verb is chosen, and across turns while the object is
// still listed, so a player can use several of its verbs in a row, one click each, as legacy's
// verb buttons allowed. Each pane has at most one item open.

import { updateExitStrip } from './compass';
import { sendCommand } from './engine';
import { decorateLinks } from './links';
import { type EngineListItem, listItem, setList } from './lists';
import { player } from './player';
import { state } from './state';

/** The panes named in the contract, plus any an author adds. */
export const builtInPanes = ['inventory', 'objects', 'status', 'compass', 'commands', 'customstatus'];

// Interface strings that label each pane (setInterfaceString).
const paneLabels: Record<string, string> = {
    InventoryLabel: 'inventory',
    PlacesObjectsLabel: 'objects',
    StatusLabel: 'status',
    CompassLabel: 'compass',
};

export class QvPane extends HTMLElement {
    #details!: HTMLDetailsElement;
    #summary!: HTMLElement;
    #body!: HTMLElement;

    connectedCallback(): void {
        if (this.#details) return;
        this.dataset.qvPart = 'pane';
        this.#details = document.createElement('details');
        this.#details.open = true;
        this.#summary = document.createElement('summary');
        this.#summary.className = 'qv-pane-heading';
        this.#summary.textContent = this.getAttribute('label') ?? '';
        this.#body = document.createElement('div');
        this.#body.className = 'qv-pane-body';
        // Anything already inside (an author's pane, built with its content) goes in the body.
        this.#body.append(...this.childNodes);
        this.#details.append(this.#summary, this.#body);
        this.append(this.#details);
    }

    get name(): string {
        return this.dataset.qvPane ?? '';
    }

    get body(): HTMLElement {
        return this.#body;
    }

    setLabel(html: string): void {
        this.#summary.innerHTML = html;
    }

    setContent(html: string): void {
        this.#body.innerHTML = html;
        decorateLinks(this.#body);
    }
}

/** The pane with this name, built-in or an author's. */
export function pane(name: string): QvPane | null {
    return player()?.querySelector<QvPane>(`qv-pane[data-qv-pane="${CSS.escape(name)}"]`) ?? null;
}

// ── Lists: inventory and places/objects ─────────────────────────────────────

// The engine's list names (ListHandler) for each pane.
const listPanes: Record<string, 'inventory' | 'objects'> = { inventory: 'inventory', placesobjects: 'objects' };

/** The adapter's updateList: the whole list, in order, each item as JSON. */
export function updateList(listName: string, items: Record<string, string>): void {
    const name = listPanes[listName];
    if (!name) return;
    const directions = new Set(state.compassDirections);
    // Exits are listed among places and objects, but the compass already has them.
    const kept = Object.values(items).map((json) => JSON.parse(json) as EngineListItem)
        .filter((item) => listName !== 'placesobjects' || !directions.has(item.Text));
    setList(name, kept.map(listItem));
    drawList(name, kept, state.interfaceStrings.get(name === 'inventory' ? 'InventoryEmptyLabel' : 'PlacesObjectsEmptyLabel'));
}

// The last objects sent for each of the game's own object panes, to draw one made after them.
const paneLists = new Map<string, EngineListItem[]>();

// A number for each object pane, for its element IDs: an author's pane ID can have characters an
// element ID can't, and two IDs mustn't come out the same.
const objectPaneNumbers = new Map<string, number>();
function objectPaneNumber(name: string): number {
    let n = objectPaneNumbers.get(name);
    if (n === undefined) objectPaneNumbers.set(name, (n = objectPaneNumbers.size));
    return n;
}

/**
 * The adapter's updatePaneList: the objects in one of the game's own object panes (AddObjectPane),
 * drawn as the Inventory pane's are.
 */
export function updatePaneList(paneId: string, items: Record<string, string>): void {
    if (!paneId || builtInPanes.includes(paneId) || paneId === 'map') return;
    const kept = Object.values(items).map((json) => JSON.parse(json) as EngineListItem);
    paneLists.set(paneId, kept);
    drawList(paneId, kept);
}

/** Fills a list pane with its items, each expanding to its verbs, or the empty-list label. */
function drawList(name: string, kept: EngineListItem[], emptyLabel?: string): void {
    const target = pane(name);
    if (!target) return;
    // The open item is forgotten once its object has left the list.
    const open = openItems.get(name);
    if (open !== undefined && !kept.some((item) => itemKey(item) === open)) openItems.delete(name);
    const list = document.createElement('ul');
    list.className = 'qv-pane-list';
    const idPart = paneLists.has(name) ? `objectpane-${objectPaneNumber(name)}` : name;
    kept.forEach((item, index) => list.append(listEntry(name, item, `qv-${idPart}-verbs-${index}`)));
    if (!list.childElementCount) {
        const empty = document.createElement('p');
        empty.className = 'qv-pane-empty';
        empty.innerHTML = emptyLabel ?? state.interfaceStrings.get('EmptyListLabel') ?? '';
        target.body.replaceChildren(empty);
    } else {
        target.body.replaceChildren(list);
    }
    player()?.verbMenu?.closeIfStale();
}

// The open item in each list pane, by its element ID (or name, for a game too old to send IDs).
const openItems = new Map<string, string>();

const itemKey = (item: EngineListItem): string => item.ElementId || item.ElementName;

export function resetPaneItems(): void {
    openItems.clear();
    paneLists.clear();
    objectPaneNumbers.clear();
    paneOrder = [];
}

function listEntry(paneName: string, item: EngineListItem, verbsId: string): HTMLLIElement {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'qv-pane-item';
    button.innerHTML = item.Text;
    button.dataset.qvKey = itemKey(item);
    li.append(button);
    const verbs = (item.Verbs ?? []).map(String).map((v) => v.trim()).filter(Boolean);
    // No verbs yet: the engine hasn't said what the object can do, so there's nothing to expand.
    if (!verbs.length) return li;

    const row = document.createElement('div');
    row.id = verbsId;
    row.className = 'qv-pane-verbs';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', button.textContent?.trim() ?? '');
    for (const verb of verbs) {
        const verbButton = document.createElement('button');
        verbButton.type = 'button';
        verbButton.className = 'qv-pane-verb';
        verbButton.textContent = verb;
        // "<verb> <name>", with the name mapped to the element in metadata, as legacy's verb
        // buttons send it. The display text can differ from the name.
        verbButton.dataset.command = `${verb.toLowerCase()} ${item.ElementName}`;
        verbButton.dataset.qvName = item.ElementName;
        if (item.ElementId) verbButton.dataset.elementid = item.ElementId;
        row.append(verbButton);
    }
    const isOpen = openItems.get(paneName) === itemKey(item);
    row.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
    button.setAttribute('aria-controls', verbsId);
    li.append(row);
    return li;
}

/** A click on a pane item: expands it to show its verbs, or collapses it if it's open. */
export function togglePaneItem(button: HTMLElement): void {
    const target = button.closest<QvPane>('qv-pane');
    const row = button.nextElementSibling as HTMLElement | null;
    if (!target || !row?.classList.contains('qv-pane-verbs')) return;
    const opening = row.hidden;
    for (const other of target.body.querySelectorAll<HTMLElement>('.qv-pane-item[aria-expanded="true"]')) {
        other.setAttribute('aria-expanded', 'false');
        (other.nextElementSibling as HTMLElement).hidden = true;
    }
    if (opening) {
        row.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        openItems.set(target.name, button.dataset.qvKey ?? '');
        // A long list in a scrolling pane shouldn't leave the verbs out of sight.
        row.scrollIntoView({ block: 'nearest' });
    } else {
        openItems.delete(target.name);
    }
}

/** A click on one of an expanded pane item's verbs. */
export function choosePaneVerb(verb: HTMLElement): void {
    const name = verb.dataset.qvName ?? '';
    const metadata: Record<string, string> = {};
    if (verb.dataset.elementid) metadata[name] = verb.dataset.elementid;
    sendCommand(verb.dataset.command ?? '', metadata);
}

// ── Commands and custom status ──────────────────────────────────────────────

/**
 * QuestUI.setCommands: the command pane's links. Each entry is "Label" or "Label:command", as
 * legacy's setCommands took them (as one ";"-separated string, which still works).
 */
export function setCommands(list: string[] | string): void {
    const entries = (Array.isArray(list) ? list.map(String) : String(list ?? '').split(';')).filter((e) => e.trim());
    state.commands = entries.map((entry) => {
        const [label, command] = entry.split(':');
        return { label: label.trim(), command: (command ?? label).trim().toLowerCase() };
    });
    const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    pane('commands')?.setContent(state.commands
        .map(({ label, command }) => `<a class="cmdlink commandlink" data-elementid="" data-command="${escaped(command)}">${escaped(label)}</a>`)
        .join(' '));
    updateExitStrip();
}

/** QuestUI.setPaneContent: an author pane's HTML, or the custom status pane's. */
export function setPaneContent(id: string, html: string): void {
    // An object pane (AddObjectPane) keeps its list
    if (id === 'map' || paneLists.has(id) || (id !== 'customstatus' && builtInPanes.includes(id))) return;
    pane(id)?.setContent(html);
}

/**
 * QuestUI.addPane: an author's pane, after the built-in ones. An existing name is ignored, as is
 * "map", the name of the map's own pane (setMapPosition).
 */
export function addPane(id: string, title?: string, html?: string): void {
    const region = player()?.panes;
    if (!id || id === 'map' || !region || pane(id)) return;
    const element = document.createElement('qv-pane') as QvPane;
    element.dataset.qvPane = id;
    element.setAttribute('label', title ?? id);
    region.append(element);
    element.setContent(html ?? '');
    const objects = paneLists.get(id);
    if (objects) drawList(id, objects);
}

// The last order setPaneOrder was given, for a pane made after it: the map's, which only exists once
// the layout has panes to put it in (setMapPosition), and that can be after the game sets its order
let paneOrder: string[] = [];

/** QuestUI.setPaneOrder: these panes first, in this order; the rest keep their places after. */
export function setPaneOrder(parts: string[] | string): void {
    paneOrder = Array.isArray(parts) ? parts.map(String) : String(parts ?? '').split(';');
    applyPaneOrder();
}

/** Puts the panes back in setPaneOrder's order, after one has been added. */
export function applyPaneOrder(): void {
    const region = player()?.panes;
    if (!region) return;
    for (const name of [...paneOrder].reverse()) {
        const element = pane(name);
        if (element) region.prepend(element);
    }
}

export function setPaneLabel(interfaceString: string, html: string): boolean {
    const name = paneLabels[interfaceString];
    if (!name) return false;
    pane(name)?.setLabel(html);
    return true;
}

// ── The drawer or sheet ─────────────────────────────────────────────────────

export function isDrawerOpen(): boolean {
    return !!player()?.panes?.classList.contains('qv-drawer-open');
}

export function setDrawerOpen(open: boolean, { restoreFocus = true } = {}): void {
    const root = player();
    const region = root?.panes;
    const button = root?.panesButton;
    if (!region || !button || open === isDrawerOpen()) return;
    region.classList.toggle('qv-drawer-open', open);
    button.setAttribute('aria-expanded', String(open));
    if (open) {
        document.addEventListener('pointerdown', closeOnOutsidePress, true);
        region.querySelector<HTMLElement>('summary, button, a[href], [tabindex="0"]')?.focus();
    } else {
        document.removeEventListener('pointerdown', closeOnOutsidePress, true);
        if (restoreFocus && region.contains(document.activeElement)) button.focus();
    }
}

function closeOnOutsidePress(e: PointerEvent): void {
    const root = player();
    const target = e.target instanceof Node ? e.target : null;
    if (!target || root?.panes?.contains(target) || root?.panesButton?.contains(target)) return;
    // The verb menu belongs to a pane item when it's open from the drawer.
    if (root?.verbMenu?.contains(target)) return;
    setDrawerOpen(false, { restoreFocus: false });
}
