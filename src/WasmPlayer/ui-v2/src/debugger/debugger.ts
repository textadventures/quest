// The Debugger: an element browser, a per-object attribute inspector with a "hack your own game"
// override, a walkthrough runner, the script errors so far, and (in the player) the page's layout
// numbers. Shared by the player's floating dialog (#questVivaDebugger, wasm-player.js) and the
// editor's Debugger panel (AppShell's DebuggerPanel.svelte), so both behave the same
// (docs/debugger-in-editor.md). Plain DOM, no framework.
//
// It reads the game only through a DebugSource, which is async: the editor's asks the player in
// its Preview pane over a MessagePort. Everything the game says (object and attribute names,
// values, walkthrough steps, error messages) is the game's text, so it's always escaped (esc) or
// set as textContent, never put into the page as markup: in the desktop app the editor's window
// holds window.electronApp, which the game mustn't reach.
//
// There's one Debugger per page: its elements keep their ids (#qv-debugger-list and so on), which
// debugger.css and the tests use.

import type { DebugDataItem, DebugError, DebugErrorFrame, DebuggerHandle, DebuggerOptions, DebugSource, DebugView, LayoutRow } from './types';

export const WALKTHROUGH_TAB = 'Walkthrough';
// The Errors tab lists the script errors printed this session (#2335). It has no object list, so
// it takes the whole width.
export const ERRORS_TAB = 'Errors';
// The Layout tab shows the numbers the page's layout is worked out from: the window and viewport
// sizes, how far the page scrolls, where the command bar and the end of the transcript are, and
// whether "More below" (v2's more.ts) is showing. They differ between browsers and devices in
// ways a desktop browser can't reproduce (a mobile browser's toolbar sliding in and out), so this
// lets a player on that device send them. Like Errors, it has no object list. It keeps up with
// the page while it's showing, and Copy puts the same text on the clipboard.
export const LAYOUT_TAB = 'Layout';

// DebugDataItem.Value is a human-readable *display* string (Fields.cs's DefaultFormatter just
// calls ToString() — a string has no quotes, a bool reads "True"/"False", an object reference
// reads as "Object: kitchen"). EditValue is the same underlying value pre-formatted as valid
// script syntax instead — quoted string, lowercase true/false, bare object name — ready to feed
// straight into Apply. Only shown at all when item.CanOverride is true (see Fields.cs's
// CanOverrideValue) — lists/dicts/scripts have no simple literal syntax to write back, so those
// get a short note instead of a dead-end textbox (see renderOverridePanel).
const OVERRIDE_HINT = 'Edit and Apply to change this value for the rest of the session';

const MIN_LIST_WIDTH = 100;
const MIN_DETAIL_WIDTH = 200;
const MIN_COLUMN_WIDTH = 60;
// Source (the unsized, "whatever's left" column — see renderAttributesDetail) has no floor of its
// own otherwise: table-layout:fixed hands it literally whatever pixels remain after
// Attribute/Value, which on a narrow dialog can be smaller than common Source values like
// "defaultobject" need to render on one line. overflow-wrap:break-word then wraps that single
// word character-by-character, inflating the *whole row* (row height tracks its tallest cell).
// Below, this becomes a min-width on the table itself so the table can never be squeezed
// narrower than Attribute+Value+this — .qv-debugger-scroll's overflow-x:auto (debugger.css) then
// takes over with a horizontal scrollbar instead, which is a far smaller UX cost than every row
// ballooning.
const MIN_SOURCE_WIDTH = 100;

const ATTR_COLUMNS = [
    { key: 'attribute', label: 'Attribute' },
    { key: 'value', label: 'Value' },
    { key: 'source', label: 'Source' },
] as const;
type AttrColumn = typeof ATTR_COLUMNS[number]['key'];

// A script's text keeps the indentation it has in the game file: take off what every line has
export function dedent(text: string): string {
    const lines = text.replace(/^\s*\n|\s+$/g, '').split('\n');
    const indents = lines.filter(line => line.trim()).map(line => line.match(/^[ \t]*/)![0].length);
    const common = indents.length ? Math.min(...indents) : 0;
    return lines.map(line => line.slice(common)).join('\n');
}

export function esc(text: unknown): string {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const ROOT_HTML = '<div id="qv-debugger-tabbar" class="flex items-center gap-2 mb-4">'
    + '<div id="qv-debugger-tabs" class="flex flex-1 flex-wrap gap-2"></div>'
    + '</div>'
    + '<div class="flex flex-1" id="qv-debugger-panes" style="min-height:0">'
    + '<div id="qv-debugger-list" class="shrink-0">'
    + '<button type="button" id="qv-debugger-list-sort"><span class="qv-debugger-sort-label">Name</span></button>'
    + '<ul id="qv-debugger-list-items" class="space-y-1"></ul>'
    + '</div>'
    + '<div id="qv-debugger-splitter" role="separator" aria-orientation="vertical" aria-label="Resize object list"></div>'
    + '<div id="qv-debugger-detail" class="flex-1 overflow-y-auto text-sm">'
    + '<p class="text-surface-700-300">Select an item to view details.</p>'
    + '</div>'
    + '</div>';

// Renders the Debugger into root, which it fills. Nothing is read until open() is called.
export function create(root: HTMLElement, source: DebugSource, options: DebuggerOptions): DebuggerHandle {
    root.classList.add('qv-debugger-root');
    root.innerHTML = ROOT_HTML;
    const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`);
    const tabsEl = el('qv-debugger-tabs')!;
    // What the page around it puts on the same row as the tabs (the editor's panel: its title and
    // close button), so it needs no row of its own
    if (options.tabsStart) tabsEl.before(options.tabsStart);
    if (options.tabsEnd) tabsEl.after(options.tabsEnd);
    const panesEl = el('qv-debugger-panes')!;
    const listEl = el('qv-debugger-list')!;
    const listItemsEl = el('qv-debugger-list-items')!;
    const splitterEl = el('qv-debugger-splitter')!;
    const detailEl = el('qv-debugger-detail')!;

    let activeTab = WALKTHROUGH_TAB;
    let selectedItem: string | null = null;
    // Sort direction for the list's single "Name" column. Deliberately not reset when switching
    // tabs/objects (unlike attrSort below): it's a display preference for the list itself, not
    // per-object state.
    let listSortAscending = true;
    // The walkthrough that's running, or null. The source says so in every view (it may have
    // started before this Debugger was made); runWalkthrough sets it meanwhile. Every render of
    // the Walkthrough detail checks this, so Run/Cancel come back right however many times the
    // panel is rebuilt while a walkthrough runs.
    let running: string | null = null;
    // Which attribute row (if any) has its override panel open — a single fixed panel below the
    // table, not one input per row.
    let selectedAttr: string | null = null;
    // Sort/filter state for the attribute table — reset whenever a different object/tab is
    // selected, but kept across same-object re-renders (Apply, row selection, a refresh).
    let attrSort: { column: AttrColumn; direction: 'asc' | 'desc' } = { column: 'attribute', direction: 'asc' };
    let attrSearch = '';
    // The current object's attributes, kept so re-sorting/re-filtering (every keystroke in the
    // search box, every header click) doesn't ask the source again.
    let attrData: Record<string, DebugDataItem> = {};
    let types: string[] = [];
    let errorCount = 0;
    // Each read is numbered, and only the latest one's answer is shown: an answer that comes back
    // after a newer read started (the editor's, over the port) would show a stale selection.
    let querySeq = 0;
    let destroyed = false;

    let listWidth = 192;
    // Narrower starting point on a phone-width viewport (debugger.css stacks the list above the
    // table there) — still just a default the user can widen with the column-resize handles.
    let colWidths = options.narrow ? { attribute: 100, value: 140 } : { attribute: 160, value: 260 };
    listEl.style.width = `${listWidth}px`;

    const hasLayout = !!source.layoutRows;

    // ── Reading and drawing ───────────────────────────────────────────────────

    async function read(): Promise<DebugView | null> {
        const seq = ++querySeq;
        let view: DebugView;
        try {
            view = await source.query({ tab: activeTab, item: selectedItem });
        } catch {
            // The game has gone (the editor's Preview pane closed): keep what's showing
            return null;
        }
        if (seq !== querySeq || destroyed) return null;
        types = view.types;
        errorCount = view.errorCount;
        running = view.running;
        // The very thing being inspected can itself be the casualty of a turn (the object got
        // destroyed, a timer fired and removed itself): fall back to the placeholder.
        if (selectedItem !== null && view.item === null) selectedItem = null;
        return view;
    }

    // Reads and draws everything: the tabs, the list and the detail. keepScroll keeps the detail's
    // scroll position, for a re-render of the same object.
    async function update({ keepScroll = false } = {}): Promise<void> {
        const scrollTop = keepScroll ? detailEl.querySelector('.qv-debugger-scroll')?.scrollTop ?? 0 : 0;
        const view = await read();
        if (!view) return;
        renderTabs();
        renderList(view.items);
        renderDetail(view);
        if (keepScroll) {
            const after = detailEl.querySelector('.qv-debugger-scroll');
            if (after) after.scrollTop = scrollTop;
        }
    }

    function allTabs(): string[] {
        // Layout last: it's for diagnosing the player itself, not the game.
        return [WALKTHROUGH_TAB, ERRORS_TAB, ...types, ...(hasLayout ? [LAYOUT_TAB] : [])];
    }

    function renderTabs(): void {
        tabsEl.innerHTML = allTabs().map(tab => {
            const label = tab === ERRORS_TAB && errorCount ? `${tab} (${errorCount})` : tab;
            const selected = tab === activeTab;
            const classes = options.tabClass?.(selected) ?? `btn btn-sm ${selected ? 'preset-filled-primary-700-300' : 'preset-tonal-surface'}`;
            return `<button type="button" class="${esc(classes)}" data-tab="${esc(tab)}" aria-pressed="${selected}">${esc(label)}</button>`;
        }).join('');
    }

    let lastItems: string[] = [];
    function renderList(items: string[]): void {
        lastItems = items;
        const sortLabel = listEl.querySelector('.qv-debugger-sort-label');
        if (sortLabel) sortLabel.textContent = 'Name' + (listSortAscending ? ' ▲' : ' ▼');

        const noList = activeTab === ERRORS_TAB || activeTab === LAYOUT_TAB;
        panesEl.classList.toggle('qv-debugger-errors-view', noList);
        if (noList) {
            listItemsEl.innerHTML = '';
            return;
        }

        const sorted = items.slice().sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
        if (!listSortAscending) sorted.reverse();

        if (!sorted.length) {
            listItemsEl.innerHTML = '<li class="text-sm text-surface-700-300 px-2 py-1">Nothing here.</li>';
            return;
        }

        // A plain selectable list, not hyperlinks — .qv-debugger-list-item is a block row with its
        // own hover/selected background (shares .qv-debugger-row-selected with the attribute table).
        listItemsEl.innerHTML = sorted.map(item => {
            const selected = item === selectedItem;
            return `<li><button type="button" class="qv-debugger-list-item${selected ? ' qv-debugger-row-selected' : ''}" data-item="${esc(item)}" aria-selected="${selected}">${esc(item)}</button></li>`;
        }).join('');
    }

    function renderDetail(view: DebugView): void {
        if (activeTab !== LAYOUT_TAB) stopLayoutTimer();
        if (activeTab === ERRORS_TAB) {
            renderErrorsDetail(view.errors ?? { total: 0, errors: [] });
            return;
        }
        if (activeTab === LAYOUT_TAB) {
            renderLayoutDetail();
            return;
        }
        if (!selectedItem) {
            detailEl.innerHTML = '<p class="text-surface-700-300">Select an item to view details.</p>';
            return;
        }
        if (activeTab === WALKTHROUGH_TAB) {
            renderWalkthroughDetail(selectedItem, view.steps ?? []);
        } else {
            renderAttributesDetail(view.data ?? {});
        }
    }

    // Newest first. Where the source offers it (the editor's Preview), each error with a known
    // element gets a "Show in editor" link, as the play-test prints after the error itself.
    function renderErrorsDetail({ total, errors }: { total: number; errors: DebugError[] }): void {
        if (!errors.length) {
            detailEl.innerHTML = '<p class="text-surface-700-300">No script errors so far.</p>';
            return;
        }
        const links = source.showInEditorLinks();
        // "<lead> X › attr (for obj) in file", with a Show in editor link where the source has them
        const location = (lead: string, at: DebugErrorFrame): string => {
            let html = `${lead} <b>${esc(at.Attribute ? `${at.Element} › ${at.Attribute}` : at.Element)}</b>`;
            if (at.Object) html += ` (for ${esc(at.Object)})`;
            if (at.Filename) html += ` in ${esc(at.Filename)}`;
            if (links) {
                html += ` · <a href="#" class="qv-show-in-editor" data-element="${esc(at.Element)}"`
                    + (at.Attribute ? ` data-attribute="${esc(at.Attribute)}"` : '')
                    + '>Show in editor</a>';
            }
            return html;
        };
        const rows = errors.slice().reverse().map(error => {
            const where = error.Element ? location('In', { ...error, Element: error.Element }) : '';
            // What called the script that failed, nearest first, each at the statement that called
            const callers = (error.CalledFrom ?? []).map(frame => '<div class="qv-debugger-error-caller">'
                + location('called from', frame)
                + (frame.Statement ? `, at: <code>${esc(frame.Statement)}</code>` : '')
                + '</div>').join('');
            return '<li class="qv-debugger-error">'
                + `<div class="qv-debugger-error-message">${esc(error.Message)}</div>`
                + (where ? `<div class="qv-debugger-error-where">${where}</div>` : '')
                + (error.Statement ? `<div class="qv-debugger-error-statement">at: <code>${esc(error.Statement)}</code></div>` : '')
                + callers
                + '</li>';
        }).join('');
        const note = total > errors.length
            ? `<p class="text-xs text-surface-700-300 mb-2">Showing the last ${errors.length} of ${total} errors.</p>`
            : '';
        detailEl.innerHTML = `<div class="qv-debugger-scroll">${note}<ol class="qv-debugger-errors">${rows}</ol></div>`;
    }

    function renderWalkthroughDetail(name: string, steps: string[]): void {
        const isRunning = name === running;
        detailEl.innerHTML = '<div class="qv-debugger-scroll">'
            + '<ol class="list-decimal list-inside space-y-1">'
            + steps.map(step => `<li>${esc(step)}</li>`).join('')
            + '</ol>'
            + '</div>'
            + '<div class="qv-debugger-footer flex gap-2 items-center">'
            + `<button type="button" class="btn preset-filled-primary-700-300" data-run-walkthrough="${esc(name)}"${isRunning ? ' disabled' : ''}>Run</button>`
            + `<button type="button" class="btn preset-tonal-surface${isRunning ? '' : ' hidden'}" data-cancel-walkthrough>Cancel</button>`
            + `<span class="text-sm flex-1" data-walkthrough-status>${isRunning ? 'Running…' : esc(lastRun?.name === name ? lastRun.status : '')}</span>`
            + showItemButton()
            + '</div>';
    }

    // Where the source can show an element in the editor (the editor's panel), the selected object
    // or walkthrough gets a button that does.
    function showItemButton(): string {
        return source.showInEditor ? '<button type="button" class="btn btn-sm preset-tonal-surface shrink-0" data-show-item>Show in editor</button>' : '';
    }

    // Looks the elements up each time rather than keeping them: the detail can be rebuilt one or
    // more times while a walkthrough runs. [data-walkthrough-status]/[data-cancel-walkthrough]
    // aren't name-scoped, so they're only touched while the detail still shows this walkthrough.
    function updateWalkthroughRunUi(name: string, { isRunning, status }: { isRunning: boolean; status: string }): void {
        const runBtn = detailEl.querySelector<HTMLButtonElement>(`[data-run-walkthrough="${CSS.escape(name)}"]`);
        if (runBtn) runBtn.disabled = isRunning;
        if (activeTab !== WALKTHROUGH_TAB || selectedItem !== name) return;
        detailEl.querySelector('[data-cancel-walkthrough]')?.classList.toggle('hidden', !isRunning);
        const statusEl = detailEl.querySelector('[data-walkthrough-status]');
        if (statusEl) statusEl.textContent = status;
    }

    // How the last walkthrough run ended ("Done", or its error), kept so the Walkthrough detail
    // shows it again when it's redrawn: a refresh after the run's last turn redraws it straight away.
    let lastRun: { name: string; status: string } | null = null;

    async function runWalkthrough(name: string): Promise<void> {
        running = name;
        lastRun = null;
        updateWalkthroughRunUi(name, { isRunning: true, status: 'Running…' });
        let error: string | null;
        try {
            error = await source.runWalkthrough(name);
        } catch (e) {
            error = e instanceof Error ? e.message : String(e);
        } finally {
            running = null;
        }
        lastRun = { name, status: error ? `Error: ${error}` : 'Done' };
        updateWalkthroughRunUi(name, { isRunning: false, status: lastRun.status });
    }

    function attrSortIndicator(column: AttrColumn): string {
        if (attrSort.column !== column) return '';
        return attrSort.direction === 'asc' ? ' ▲' : ' ▼';
    }

    // Applies attrSearch (matches against the attribute name or its display value) and attrSort.
    function sortedFilteredAttrs(): string[] {
        const query = attrSearch.trim().toLowerCase();
        let attrs = Object.keys(attrData);
        if (query) {
            attrs = attrs.filter(attr => attr.toLowerCase().includes(query) || attrData[attr].Value.toLowerCase().includes(query));
        }
        const { column, direction } = attrSort;
        const sortKey = (attr: string) => column === 'attribute' ? attr
            : column === 'value' ? attrData[attr].Value
                : (attrData[attr].Source ?? '');
        attrs.sort((a, b) => sortKey(a).localeCompare(sortKey(b), undefined, { sensitivity: 'base' }));
        if (direction === 'desc') attrs.reverse();
        return attrs;
    }

    // Rebuilds just the <tbody> (and the header sort indicators) — deliberately not the whole
    // panel, so re-sorting/typing in the search box doesn't reset .qv-debugger-scroll's scroll
    // position or drop the search box's focus mid-keystroke.
    function renderAttrRows(): void {
        const tbody = el('qv-debugger-attr-tbody');
        if (!tbody) return;

        // Only the label <span> gets its text replaced — a resize handle is a sibling inside the
        // same <th>.
        detailEl.querySelectorAll<HTMLElement>('[data-sort-col]').forEach(th => {
            const col = th.dataset.sortCol as AttrColumn;
            const label = th.querySelector('.qv-debugger-sort-label');
            if (label) label.textContent = ATTR_COLUMNS.find(c => c.key === col)!.label + attrSortIndicator(col);
        });

        const attrs = sortedFilteredAttrs();
        if (!attrs.length) {
            tbody.innerHTML = '<tr><td colspan="3" class="text-surface-700-300">No matching attributes.</td></tr>';
            return;
        }

        tbody.innerHTML = attrs.map(attr => {
            const item = attrData[attr];
            const classes = [item.IsInherited ? 'qv-debugger-row-inherited' : '', attr === selectedAttr ? 'qv-debugger-row-selected' : ''];
            // The titles show the whole of a value that's cut short (the editor's panel keeps each
            // row to one line)
            return `<tr class="${classes.join(' ')}" data-attr-row="${esc(attr)}">`
                + `<td title="${esc(attr)}">${esc(attr)}</td>`
                + `<td title="${esc(item.Value)}">${esc(item.Value)}</td>`
                + `<td title="${esc(item.Source ?? '')}">${esc(item.Source ?? '')}</td>`
                + '</tr>';
        }).join('');
    }

    // The table scrolls in its own region (.qv-debugger-scroll); the override panel is a separate,
    // non-scrolling footer, so selecting a row near the top of a long table doesn't require
    // scrolling past everything else to reach Apply. Only Attribute/Value get a <col> width and a
    // resize handle: Source takes whatever is left.
    function renderAttributesDetail(data: Record<string, DebugDataItem>): void {
        attrData = data;
        const attrs = Object.keys(attrData);
        if (!attrs.length) {
            detailEl.innerHTML = '<p class="text-surface-700-300">No attributes.</p>';
            return;
        }
        if (selectedAttr !== null && !attrs.includes(selectedAttr)) selectedAttr = null;

        detailEl.innerHTML = '<div class="flex gap-2 items-center mb-2">'
            + `<input type="text" class="qv-debugger-input flex-1 min-w-0" id="qv-debugger-attr-search" placeholder="Search attributes…" autocomplete="off" value="${esc(attrSearch)}">`
            + showItemButton()
            + '</div>'
            + '<div class="qv-debugger-scroll">'
            + `<table class="table qv-debugger-table" style="min-width:${colWidths.attribute + colWidths.value + MIN_SOURCE_WIDTH}px">`
            + `<colgroup><col data-col="attribute" style="width:${colWidths.attribute}px">`
            + `<col data-col="value" style="width:${colWidths.value}px"><col data-col="source"></colgroup>`
            + '<thead><tr>'
            + ATTR_COLUMNS.map(c => `<th data-sort-col="${c.key}">`
                + `<span class="qv-debugger-sort-label">${esc(c.label)}${attrSortIndicator(c.key)}</span>`
                + (c.key === 'source' ? '' : `<span class="qv-debugger-col-resize" data-resize-col="${c.key}"></span>`)
                + '</th>').join('')
            + '</tr></thead><tbody id="qv-debugger-attr-tbody"></tbody></table>'
            + '</div>'
            + '<div id="qv-debugger-override" class="qv-debugger-footer"></div>';

        renderAttrRows();
        el<HTMLInputElement>('qv-debugger-attr-search')!.addEventListener('input', (e) => {
            attrSearch = (e.target as HTMLInputElement).value;
            renderAttrRows();
        });
        if (selectedAttr !== null) renderOverridePanel(selectedAttr, attrData[selectedAttr]);
    }

    // The single "click a row above to edit it" panel, for the selected attribute.
    function renderOverridePanel(attr: string, item: DebugDataItem): void {
        const panel = el('qv-debugger-override');
        if (!panel) return;
        if (!item.CanOverride) {
            // The whole value, which the table may have cut short, then why it can't be changed
            panel.innerHTML = `<div class="text-sm font-semibold mb-1">${esc(attr)}</div>`
                + `<div class="qv-debugger-value text-xs mb-1">${esc(dedent(item.Value))}</div>`
                + '<div class="text-xs text-surface-700-300">This value isn\'t a simple type the debugger can override directly.</div>';
            return;
        }
        panel.innerHTML = `<div class="text-sm font-semibold mb-2">Override <code>${esc(attr)}</code></div>`
            + '<div class="flex gap-2 items-center">'
            + `<input class="qv-debugger-input flex-1" type="text" value="${esc(item.EditValue ?? item.Value)}" id="qv-debugger-override-input">`
            + '<button type="button" class="btn preset-tonal-primary" id="qv-debugger-override-apply">Apply</button>'
            + '</div>'
            + `<div class="text-xs text-surface-700-300 mt-1">${esc(OVERRIDE_HINT)}</div>`
            + '<div class="text-xs preset-tonal-error hidden mt-1" id="qv-debugger-override-error"></div>';
    }

    async function applyOverride(attr: string, value: string): Promise<void> {
        const item = selectedItem;
        if (item === null) return;
        const error = await source.setAttribute(item, attr, value);
        if (destroyed) return;
        if (error) {
            // Only under the attribute it's about: the author may have selected another meanwhile
            if (selectedItem !== item || selectedAttr !== attr) return;
            const errorEl = el('qv-debugger-override-error');
            if (errorEl) {
                errorEl.textContent = error;
                errorEl.classList.remove('hidden');
            }
            return;
        }
        // Re-render so Value/Source reflect the change (and any knock-on effects on other
        // attributes) — the override panel stays open on the same attribute, so applying again is
        // a tight loop.
        await update({ keepScroll: true });
    }

    // ── Layout tab ────────────────────────────────────────────────────────────

    function layoutRowsText(rows: LayoutRow[]): string {
        return rows.map(([label, value]) => `${label}: ${value}`).join('\n');
    }

    // Builds the Layout tab once, when it's selected; after that only the values change
    // (updateLayoutValues), so the Copy button, its status and the copy-by-hand box stay put, along
    // with focus, a selection or a tap in progress.
    function renderLayoutDetail(): void {
        if (!detailEl.querySelector('.qv-debugger-layout')) {
            detailEl.innerHTML = '<div class="qv-debugger-scroll">'
                + '<p class="text-xs text-surface-700-300 mb-2">Sizes and positions in CSS pixels, from the top of the window. They update as the page scrolls.</p>'
                + '<table class="qv-debugger-layout"><tbody></tbody></table>'
                + '</div>'
                + '<div class="qv-debugger-footer flex gap-2 items-center">'
                + '<button type="button" class="btn preset-filled-primary-700-300" data-copy-layout>Copy</button>'
                + '<span class="text-xs text-surface-700-300" id="qv-debugger-layout-status" role="status"></span>'
                + '</div>'
                + '<textarea id="qv-debugger-layout-text" class="hidden w-full text-xs mt-2" rows="6" readonly></textarea>';
            layoutShown = '';
        }
        updateLayoutValues();
        startLayoutTimer();
    }

    // What the table last showed, so an unchanged refresh touches nothing.
    let layoutShown = '';
    function updateLayoutValues(): void {
        const body = detailEl.querySelector<HTMLTableSectionElement>('.qv-debugger-layout tbody');
        if (!body || !source.layoutRows) return;
        const rows = source.layoutRows();
        const text = layoutRowsText(rows);
        if (text === layoutShown) return;
        layoutShown = text;
        if (body.rows.length !== rows.length) {
            body.innerHTML = rows
                .map(([label, value]) => `<tr><th scope="row">${esc(label)}</th><td>${esc(String(value))}</td></tr>`)
                .join('');
            return;
        }
        rows.forEach(([, value], i) => {
            const cell = body.rows[i].cells[1];
            const shown = String(value);
            if (cell.textContent !== shown) cell.textContent = shown;
        });
    }

    function layoutShowing(): boolean {
        return !destroyed && options.isShowing() && activeTab === LAYOUT_TAB;
    }

    // Refreshes the Layout tab at most once a frame while it's showing.
    let layoutFrame = 0;
    function scheduleLayoutRefresh(): void {
        if (layoutFrame || activeTab !== LAYOUT_TAB) return;
        layoutFrame = requestAnimationFrame(() => {
            layoutFrame = 0;
            if (layoutShowing()) updateLayoutValues();
            else stopLayoutTimer();
        });
    }

    // Twice a second while the tab is showing, for what changes without a scroll or resize ("More
    // below" shows a moment after scrolling stops). It stops itself once the tab or the dialog
    // closes.
    let layoutTimer = 0;
    function startLayoutTimer(): void {
        if (layoutTimer) return;
        layoutTimer = window.setInterval(() => {
            if (layoutShowing()) scheduleLayoutRefresh();
            else stopLayoutTimer();
        }, 500);
    }

    function stopLayoutTimer(): void {
        clearInterval(layoutTimer);
        layoutTimer = 0;
    }

    async function copyLayout(): Promise<void> {
        if (!source.layoutRows) return;
        const text = ['Quest Viva layout', layoutRowsText(source.layoutRows())].join('\n');
        let copied = false;
        try {
            await navigator.clipboard.writeText(text);
            copied = true;
        } catch {
            // No clipboard access: show the text to copy by hand.
        }
        // Looked up after the await: the tab may have been rebuilt (another tab and back) meanwhile.
        const status = el('qv-debugger-layout-status');
        const textarea = el<HTMLTextAreaElement>('qv-debugger-layout-text');
        if (status) status.textContent = copied ? 'Copied.' : 'Copy this by hand:';
        if (textarea) {
            textarea.value = text;
            textarea.classList.toggle('hidden', copied);
            if (!copied) textarea.select();
        }
    }

    // ── Dragging ──────────────────────────────────────────────────────────────

    function clamp(value: number, min: number, max: number): number {
        return Math.min(Math.max(value, min), Math.max(min, max));
    }

    // Generic pointer-drag helper for the splitter and the column-resize handles. The
    // user-select:none class goes on the root, so dragging over table text doesn't select it. A
    // drag ends on pointerup, or on pointercancel, which a touch that turns into a scroll sends.
    function startDrag(startEvent: PointerEvent, cursor: string, onMove: (e: PointerEvent) => void, onEnd?: () => void): void {
        startEvent.preventDefault();
        root.classList.add('qv-debugger-drag-active');
        document.body.style.cursor = cursor;
        const move = (e: PointerEvent) => onMove(e);
        const end = () => {
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', end);
            document.removeEventListener('pointercancel', end);
            root.classList.remove('qv-debugger-drag-active');
            document.body.style.cursor = '';
            onEnd?.();
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', end);
        document.addEventListener('pointercancel', end);
    }

    // Drags start only for the main button, or a touch or pen. Not a right-click, which on macOS
    // would leave the drag following the pointer after its menu closes.
    const isDragButton = (e: PointerEvent) => e.button === 0;

    splitterEl.addEventListener('pointerdown', (e) => {
        if (!isDragButton(e)) return;
        const startX = e.clientX;
        const startWidth = listEl.getBoundingClientRect().width;
        splitterEl.classList.add('qv-debugger-dragging');
        startDrag(e, 'col-resize', (moveEvent) => {
            const containerWidth = panesEl.getBoundingClientRect().width;
            const maxWidth = containerWidth - MIN_DETAIL_WIDTH - splitterEl.getBoundingClientRect().width;
            listWidth = clamp(startWidth + (moveEvent.clientX - startX), MIN_LIST_WIDTH, maxWidth);
            listEl.style.width = `${listWidth}px`;
        }, () => splitterEl.classList.remove('qv-debugger-dragging'));
    });

    // Attribute-table column resizing — only Attribute and Value get a handle; Source absorbs
    // whatever width is left over. Delegated, since the handles are rebuilt with the table.
    detailEl.addEventListener('pointerdown', (startEvent) => {
        const handle = (startEvent.target as Element).closest<HTMLElement>('[data-resize-col]');
        if (!handle || !isDragButton(startEvent)) return;
        const key = handle.dataset.resizeCol as 'attribute' | 'value';
        const table = handle.closest('table')!;
        const col = table.querySelector<HTMLElement>(`col[data-col="${key}"]`);
        if (!col) return;
        const startX = startEvent.clientX;
        const startWidth = colWidths[key];
        handle.classList.add('qv-debugger-dragging');
        startDrag(startEvent, 'col-resize', (moveEvent) => {
            const width = Math.max(MIN_COLUMN_WIDTH, startWidth + (moveEvent.clientX - startX));
            colWidths = { ...colWidths, [key]: width };
            col.style.width = `${width}px`;
            // Keep the table's own min-width in sync — otherwise widening Attribute/Value just
            // shrinks Source's share instead of growing the table (see MIN_SOURCE_WIDTH).
            table.style.minWidth = `${colWidths.attribute + colWidths.value + MIN_SOURCE_WIDTH}px`;
        }, () => handle.classList.remove('qv-debugger-dragging'));
    });

    // ── Clicks ────────────────────────────────────────────────────────────────

    function selectTab(tab: string): Promise<void> {
        activeTab = tab;
        // Switching back to the Walkthrough tab while one is running lands on it.
        selectedItem = tab === WALKTHROUGH_TAB ? running : null;
        selectedAttr = null;
        attrSort = { column: 'attribute', direction: 'asc' };
        attrSearch = '';
        return update();
    }

    tabsEl.addEventListener('click', (e) => {
        const btn = (e.target as Element).closest<HTMLElement>('[data-tab]');
        if (btn) void selectTab(btn.dataset.tab!);
    });

    listEl.addEventListener('click', (e) => {
        const target = e.target as Element;
        if (target.closest('#qv-debugger-list-sort')) {
            listSortAscending = !listSortAscending;
            renderList(lastItems);
            return;
        }
        const btn = target.closest<HTMLElement>('[data-item]');
        if (!btn) return;
        selectedItem = btn.dataset.item!;
        selectedAttr = null;
        // Fresh sort/search for the object just selected: a leftover filter could hide attributes
        // the author expects to see.
        attrSort = { column: 'attribute', direction: 'asc' };
        attrSearch = '';
        void update();
    });

    detailEl.addEventListener('click', async (e) => {
        const target = e.target as Element;
        // A finished column-resize drag still fires a click on what's underneath: swallow it, so
        // it doesn't also toggle that column's sort.
        if (target.closest('[data-resize-col]')) return;

        const sortCol = target.closest<HTMLElement>('[data-sort-col]');
        if (sortCol) {
            const col = sortCol.dataset.sortCol as AttrColumn;
            attrSort = attrSort.column === col
                ? { column: col, direction: attrSort.direction === 'asc' ? 'desc' : 'asc' }
                : { column: col, direction: 'asc' };
            renderAttrRows();
            return;
        }

        const attrRow = target.closest<HTMLElement>('[data-attr-row]');
        if (attrRow) {
            selectedAttr = attrRow.dataset.attrRow!;
            renderAttrRows();
            renderOverridePanel(selectedAttr, attrData[selectedAttr]);
            return;
        }

        if (target.closest('#qv-debugger-override-apply') && selectedAttr !== null) {
            const input = el<HTMLInputElement>('qv-debugger-override-input');
            await applyOverride(selectedAttr, input ? input.value : '');
            return;
        }

        const runBtn = target.closest<HTMLElement>('[data-run-walkthrough]');
        if (runBtn) {
            await runWalkthrough(runBtn.dataset.runWalkthrough!);
            return;
        }

        if (target.closest('[data-cancel-walkthrough]')) {
            source.cancelWalkthrough();
            return;
        }

        if (target.closest('[data-copy-layout]')) {
            await copyLayout();
            return;
        }

        if (target.closest('[data-show-item]') && selectedItem !== null) {
            source.showInEditor?.(selectedItem, null);
            return;
        }

        const link = target.closest<HTMLElement>('a.qv-show-in-editor');
        if (link && source.showInEditor) {
            e.preventDefault();
            source.showInEditor(link.dataset.element!, link.dataset.attribute ?? null);
        }
    });

    // The Layout tab follows the page as it scrolls or resizes (and on a timer). Each is a no-op
    // unless the tab is showing.
    const onLayoutChange = () => scheduleLayoutRefresh();
    if (hasLayout) {
        window.addEventListener('scroll', onLayoutChange, { passive: true });
        window.addEventListener('resize', onLayoutChange, { passive: true });
        window.visualViewport?.addEventListener('resize', onLayoutChange, { passive: true });
        window.visualViewport?.addEventListener('scroll', onLayoutChange, { passive: true });
    }

    return {
        async open() {
            activeTab = WALKTHROUGH_TAB;
            selectedAttr = null;
            // If a walkthrough is running (started on a previous open), land on it so its
            // Running…/Cancel state shows again. The source knows; this Debugger may not yet.
            selectedItem = running;
            await update();
            if (running !== null && selectedItem === null && activeTab === WALKTHROUGH_TAB) {
                selectedItem = running;
                await update();
            }
        },
        refresh() {
            return update({ keepScroll: true });
        },
        destroy() {
            destroyed = true;
            stopLayoutTimer();
            if (layoutFrame) cancelAnimationFrame(layoutFrame);
            if (hasLayout) {
                window.removeEventListener('scroll', onLayoutChange);
                window.removeEventListener('resize', onLayoutChange);
                window.visualViewport?.removeEventListener('resize', onLayoutChange);
                window.visualViewport?.removeEventListener('scroll', onLayoutChange);
            }
            root.innerHTML = '';
            root.classList.remove('qv-debugger-root');
        },
    };
}
