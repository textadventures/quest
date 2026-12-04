// Shared helpers for capturing AppShell editor screenshots for the docs site
// (site/src/content/docs/). Mirrors the DOM patterns already proven out in the
// tests/e2e/appshell/*.spec.mjs specs — see .claude/skills/verify/SKILL.md
// and .claude/skills/docs-screenshots/SKILL.md for context and conventions.
import { chromium } from 'playwright';

export const DEFAULT_BASE_URL = process.argv[2] || 'http://localhost:5174';

// Fixed viewport so every capture is the same size/framing. Kept fairly narrow
// (well above AppShell's mobile breakpoint, but well below 1280) because Starlight
// scales images down to its content column width (~700-800px) — a narrower source
// image means less downscaling, so on-screen text stays legible. Height is a
// generous ceiling; capture() crops down to actual content height per shot, so it
// doesn't matter that most states don't fill it.
const VIEWPORT = { width: 960, height: 800 };

export async function launch(baseUrl = DEFAULT_BASE_URL) {
    const browser = await chromium.launch();
    // Reduced motion turns off the v2 player's map animation (the dot sliding to the new room,
    // then the view recentring), so a map is settled as soon as the turn is.
    const context = await browser.newContext({ viewport: VIEWPORT, reducedMotion: 'reduce' });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const page = await context.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });
    return { browser, page, baseUrl };
}

// Types raw quest-script text directly into a script's "Code view" CodeMirror editor and
// switches back to "Visual editor", letting the visual tree render whatever the script parses
// to — much faster and more reliable than reconstructing a nested script via addScriptCommand
// for every level, and the only way to reach a script command that's been intentionally removed
// from the Add Script Command picker but is "still fully editable if already present" (e.g.
// "get input", superseded in the picker by the GetInput() expression form — see
// CoreEditorScriptsOutput.aslx). `codeViewButtonLocator` must resolve to the specific script's
// own "Code view" button (there can be several on screen — Start script, room-entry script,
// turn scripts, ...). Paste (not keyboard.type) avoids CodeMirror's closeBrackets/indentOnInput
// extensions desyncing from synthetic keystrokes on longer text (confirmed interactively: typed
// content over a few hundred characters can come out corrupted) — see
// tests/e2e/appshell/code-view.spec.mjs's setCmContent for the same pattern.
const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

export async function setScriptCodeView(page, codeViewButtonLocator, scriptText) {
    await codeViewButtonLocator.click();
    const cm = page.locator('.cm-editor .cm-content').first();
    await cm.waitFor({ timeout: 5000 });
    await cm.click();
    await page.keyboard.press(selectAllKey);
    await page.evaluate(t => navigator.clipboard.writeText(t), scriptText);
    await page.keyboard.press(pasteKey);
    await page.waitForTimeout(200);
    await page.click('button:has-text("Visual editor")');
}

// Creates a local (browser-only) draft game with a fixed, human-readable name and
// waits for the editor to load. The AppShell title bar shows this name in captured
// screenshots, so it needs to read cleanly (not e.g. "Tutorial Game 1786726809698"),
// which means reusing the same name across every run — so any existing draft with
// that name is deleted first, keeping repeat runs idempotent.
export async function createLocalDraft(page, baseUrl, name, { gameType } = {}) {
    await page.goto(`${baseUrl}/open`);
    await page.getByTestId('new-game').waitFor({ timeout: 30000 });

    const existingDraft = page.locator(`text=${name}.aslx`);
    if (await existingDraft.count() > 0) {
        await existingDraft.locator('xpath=ancestor::li').locator('button[title="Delete draft"]').click();
        await page.getByRole('button', { name: 'Delete', exact: true }).click();
        await existingDraft.waitFor({ state: 'detached', timeout: 10000 });
    }

    await page.getByTestId('new-game').click();
    await page.fill('input[placeholder="Game name"]', name);
    // Game type defaults to Text Adventure once the templates have loaded — no need
    // to explicitly select it for a text-adventure capture.
    await page.waitForSelector('text=Text Adventure', { timeout: 10000 });
    if (gameType === 'Gamebook') {
        await page.getByText('Gamebook', { exact: true }).click();
        // Keep the editor's one-off "Squiffy can convert this gamebook" note out of the screenshots.
        await page.evaluate(() => localStorage.setItem('questviva-dismissed-notices', JSON.stringify(['gamebook-squiffy'])));
    }
    await page.getByTestId('create-game').click();
    await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
    // A new game opens with the map beside the properties, which most screenshots aren't about.
    // A capture that wants it opens it again.
    const mapButton = page.locator('button.toolbar-map-btn');
    if (await mapButton.isVisible() && await mapButton.getAttribute('aria-pressed') === 'true') {
        await mapButton.click();
        await page.locator('.map-panel').waitFor({ state: 'detached', timeout: 10000 });
    }
}

// Selects a node in the left tree by its element name. A leaf's clickable row is
// [data-part="item"]; once it gains children it becomes a branch whose own
// [role="treeitem"] wrapper carries the same data-value on [data-part="branch-control"]
// instead — match both (see tests/e2e/appshell/exits-editor.spec.mjs).
export async function selectTreeNode(page, name) {
    await page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first().click();
}

// Adds a new element via the toolbar "+ Add" menu. `menuLabel` must match the
// visible menu item text exactly, e.g. "Add Room", `Add Object in "lounge"`,
// `Add Exit from "lounge"`. Uses exact role matching, not has-text substring
// matching — "Add Room" is itself a substring of "Add Room in \"lounge\"", so a
// plain :has-text() click here is ambiguous once a room is selected. The menu's
// items are role="menuitem" (DropdownMenu.svelte), not role="button", despite
// being rendered as <button> elements.
export async function addElement(page, menuLabel, name) {
    await page.click('button[title="Add element"]');
    await page.getByRole('menuitem', { name: menuLabel, exact: true }).click({ timeout: 5000 });
    await page.waitForSelector('#element-name');
    await page.fill('#element-name', name);
    await page.click('[role="dialog"] button:has-text("Add")');
    await page.waitForSelector(`text=${name}`, { timeout: 10000 });
}

// Switches the properties panel to the given tab (Setup/Room/Exits/Object/Verbs/...).
// Exact match matters: an object's tab bar has both "Object" and "Objects" tabs, so
// a has-text("Object") click would be ambiguous between the two.
export async function openTab(page, tabLabel) {
    await page.getByRole('button', { name: tabLabel, exact: true }).click({ timeout: 10000 });
}

// Most single-line property fields render as a `<span>label</span>` immediately
// followed by the input/select, inside a shared flex-row parent — no id/name/
// aria-label to hook into directly. See tests/e2e/appshell/exits-editor.spec.mjs's
// `Name:` lookup for the pattern this generalizes.
export function fieldByLabel(page, labelText) {
    return page.locator(`span:has-text("${labelText}")`).locator('..').locator('input, select, textarea');
}

export async function setLabeledField(page, labelText, value) {
    await fieldByLabel(page, labelText).fill(value);
}

export async function selectLabeledField(page, labelText, optionValue) {
    await fieldByLabel(page, labelText).selectOption(optionValue);
}

// Adds a verb to the currently-selected object/room and selects it in the Verbs table,
// which opens its BEHAVIOUR panel on the right (defaults to "Print a message").
export async function addVerb(page, verbName) {
    const addVerbButton = page.locator('button:has-text("Add Verb")');
    await addVerbButton.locator('..').locator('input').fill(verbName);
    await addVerbButton.click();
    const row = page.locator(`td:has-text("${verbName}")`);
    await row.waitFor({ timeout: 10000 });
    await row.click();
}

// Adds an element that lives under the "Advanced" tree node (Timer, Function, ...) —
// these aren't in the toolbar "+ Add element" menu (see Toolbar.svelte's ADVANCED_ADDERS
// comment), instead the node's own properties panel has one "+ Add <Type>" button per type.
export async function addAdvancedElement(page, elementType, name) {
    await selectTreeNode(page, '_advanced');
    await page.getByRole('button', { name: `+ Add ${elementType}`, exact: true }).click();
    await page.waitForSelector('#element-name');
    await page.fill('#element-name', name);
    await page.click(`[role="dialog"] button:has-text("Add ${elementType}")`);
    await page.waitForSelector(`text=${name}`, { timeout: 10000 });
}

// Opens the "Add Script Command" modal from a given "+ Add script" button (there can be
// several on screen at once — root level plus one per nested then/else block — so pass the
// specific Locator for the one you mean, e.g. `page.locator('button:has-text("+ Add
// script")').first()` for the outermost one). `category` navigates the left sidebar
// (Output/Scripts/Objects/...); `item` picks a specific command by its exact visible label.
// Both are optional — omitting them accepts the dialog's default ("Print a message").
export async function addScriptCommand(page, addButtonLocator, { category, item } = {}) {
    await addButtonLocator.click();
    await page.waitForSelector('text=Add Script Command');
    // Category sidebar and command list are both plain buttons with role="option"
    // (a custom listbox, not a native <select>) — see AddScriptModal.svelte. Command rows
    // (not categories) render with a leading "●" marker baked into the accessible name, and
    // some labels are prefixes of others (e.g. "Move object" / "Move object to the current
    // room") — anchor a regex against the bullet-prefixed full name instead of a plain
    // substring match, which would hit both.
    if (category) {
        await page.getByRole('option', { name: category, exact: true }).click();
    }
    if (item) {
        await page.getByRole('option', { name: new RegExp(`^●\\s*${item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).click();
    }
    await page.getByRole('button', { name: 'OK', exact: true }).click();
}

// Locators for the two dropdowns on an "if" (or "else if") condition row: the expression
// type (e.g. "object is switched on") and, once that's chosen, the object it applies to.
// Found via the literal "if"/"else if" label span rather than a container class, since
// ScriptEditor.svelte nests these blocks recursively with no other stable hook — the
// expression select is the label's first following <select> sibling. Pass `nth` (0-based,
// in document order) when a page has more than one if-block on screen at once.
export function ifExpressionSelect(page, { label = 'if', nth = 0 } = {}) {
    return page.locator(`xpath=(//span[text()="${label}"]/following-sibling::select[1])[${nth + 1}]`);
}
// The object picker on an "if"/"else if" condition row (e.g. "object is switched on" → TV): a
// Combobox (a text input with role="combobox"), found within the condition's own line - the
// parent of the "if" label, which holds only that line, not the then-block under it.
export function ifObjectSelect(page, { label = 'if', nth = 0 } = {}) {
    return page.locator(`xpath=//span[text()="${label}"]/..`).nth(nth).locator('input[role="combobox"]').first();
}

// Picks `objectName` in an if/else-if row's object Combobox (see ifObjectSelect).
export async function pickIfObject(page, objectName, opts) {
    await pickObject(page, ifObjectSelect(page, opts), objectName);
}

// Picks `objectName` in a script editor object Combobox, e.g. the one on a "Set flag" line:
// `page.locator('xpath=//span[text()="Set flag"]/..').locator('input[role="combobox"]').first()`.
export async function pickObject(page, combobox, objectName) {
    await combobox.click();
    await combobox.fill(objectName);
    await page.getByRole('option', { name: objectName, exact: true }).click({ timeout: 5000 });
    // Picking starts an autosave that re-renders the script. Clicking the toolbar's save pill
    // (capture()'s saveIfDirty) in the middle of that puts focus back in this input, which
    // reopens its list with the input cleared, so move focus away, as a click elsewhere would,
    // and let the save finish first.
    await combobox.evaluate(el => el.blur());
    await page.waitForFunction(() => !document.querySelector('.save-chip-unsaved') && !document.querySelector('.save-chip-saving'), null, { timeout: 15000 });
    const picked = await combobox.inputValue();
    if (picked !== objectName) throw new Error(`Picked "${objectName}" but the combobox shows "${picked}"`);
}

// Ticks a Features-tab checkbox by its row's leading label text (e.g. "Container:",
// "Switchable:") to reveal that feature's own properties tab.
export async function toggleFeature(page, labelPrefix) {
    await page.locator(`text=${labelPrefix}`).locator('..').locator('input[type="checkbox"]').check();
}

// The player's command input. A game created in the editor today uses the new (v2) interface,
// whose input is `.qv-command-input`; `#txtCommand` is the classic interface's, for a game that
// sets `classicinterface`.
export const COMMAND_INPUT = '.qv-command-input, #txtCommand';

// Waits for a WasmPlayer tab to boot and be ready to accept a command. The command input is
// "visible" while the start screen (#qv-start, a full-window overlay) still covers it, so wait
// for that to go too: it stays up a little longer when the game's start plays a sound.
export async function waitForPlayer(playerPage) {
    await playerPage.waitForSelector(COMMAND_INPUT, { state: 'visible', timeout: 60000 });
    await playerPage.waitForSelector('#qv-start', { state: 'detached', timeout: 30000 });
    await playerPage.waitForFunction(() => window.canSendCommand === true, null, { timeout: 30000 });
}

// Clicks the toolbar Preview button and returns the WasmPlayer tab it opens, once booted
// and ready to accept a command. Requires `baseUrl` (the page's own origin, i.e. the
// AppShell dev server, not WasmPlayer's own port) to proxy '/player' — see vite.config.ts's
// "Proxy WasmPlayer through the same origin so BroadcastChannel works between editor and
// player tabs" comment; that same-origin requirement is also why this returns a second
// Playwright `page` in the same browser context rather than navigating in place — Preview
// always opens via `window.open`, and the original editor tab has to stay alive throughout
// (it's the BroadcastChannel sender: it answers WasmPlayer's "ready" with the current game
// bytes, and again on every subsequent "ready" if the player reloads) — closing or
// navigating it away mid-capture strands the player on its boot screen.
// Capture gameplay from the returned page with `capturePlayer()`.
export async function openPreview(page) {
    const context = page.context();
    const [playerPage] = await Promise.all([
        context.waitForEvent('page', { timeout: 15000 }),
        page.click('button:has-text("Preview")'),
    ]);
    await waitForPlayer(playerPage);
    return playerPage;
}

// Types a command into a WasmPlayer tab (as returned by openPreview) and submits it,
// waiting for the previous command's turn to fully finish first — the player silently
// drops a command while canSendCommand is still false from the last one's round-trip,
// so a fixed sleep between commands would be flaky.
export async function sendCommand(playerPage, command) {
    await playerPage.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
    await playerPage.fill(COMMAND_INPUT, command);
    await playerPage.press(COMMAND_INPUT, 'Enter');
    await playerPage.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
}

// Captures a WasmPlayer tab with the viewport sized to fit what's on screen. The new interface
// pins its command bar to the bottom of the window and fills the window's height, so cropping
// (capture()'s `untilLocator`) would leave a tall empty gap above the command bar. Instead,
// shrink the window, measure how tall the page and the panes column want to be, and resize to
// that, so the command bar sits just below the last line of text.
export async function capturePlayer(playerPage, outputPath, { minHeight = 360 } = {}) {
    // Some parts size themselves from the window's height (the picture frame takes up to half of
    // it), so measuring once at a small height comes out short: grow until the measurement stops
    // changing.
    const measure = () => playerPage.evaluate(async (min) => {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const panes = document.querySelector('.qv-panes');
        return Math.ceil(Math.max(min, document.documentElement.scrollHeight, panes ? panes.scrollHeight : 0));
    }, minHeight);
    await playerPage.setViewportSize({ width: VIEWPORT.width, height: 200 });
    let height = await measure();
    for (let i = 0; i < 5; i++) {
        await playerPage.setViewportSize({ width: VIEWPORT.width, height });
        const next = await measure();
        if (next <= height) break;
        height = next;
    }
    await playerPage.screenshot({ path: outputPath });
    await playerPage.setViewportSize(VIEWPORT);
    console.log(`SAVED: ${outputPath}`);
}

const CURSOR_ELEMENT_ID = '__docs-capture-cursor';

// Classic arrow-cursor glyph, hotspot (the point it's "pointing at") at the path's own
// (0,0) — so positioning the wrapper's top-left corner at a target coordinate puts the
// tip exactly there, the same convention as a real OS cursor image. White fill with a
// black outline keeps it legible over both light and dark editor chrome.
const CURSOR_SVG = `<svg width="26" height="26" viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 1px 2px rgba(0,0,0,0.5))">
  <path d="M 0 0 L 0 18 L 5 14 L 8 20.5 L 11 19 L 8 12.5 L 13.5 12.5 Z" fill="white" stroke="black" stroke-width="1.3" stroke-linejoin="round"/>
</svg>`;

// Injects a synthetic cursor image into the page at a target locator's position — real
// page.screenshot() never captures the actual OS mouse cursor, so this fakes one in for
// screenshots that need to show the reader where to click. `at` picks the point within
// the target's box the cursor tip lands on: 'center' (default), or a corner/edge name
// ('left' = vertical-center of the left edge, etc.) matching typical "pointing at a
// dropdown/button" framing. Returns a cleanup function — call it after the screenshot is
// taken so the fake cursor never leaks into later captures or lingers in the live DOM.
async function injectCursor(page, targetLocator, at = 'center') {
    const box = await targetLocator.boundingBox();
    if (!box) return async () => {};
    const points = {
        center: { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        left: { x: box.x + 6, y: box.y + box.height / 2 },
        right: { x: box.x + box.width - 6, y: box.y + box.height / 2 },
        top: { x: box.x + box.width / 2, y: box.y + 6 },
        bottom: { x: box.x + box.width / 2, y: box.y + box.height - 6 },
    };
    const { x, y } = points[at] ?? points.center;
    await page.evaluate(({ id, left, top, svg }) => {
        const el = document.createElement('div');
        el.id = id;
        el.style.cssText = `position:fixed; left:${left}px; top:${top}px; z-index:2147483647; pointer-events:none; margin:0; padding:0; line-height:0;`;
        el.innerHTML = svg;
        document.body.appendChild(el);
    }, { id: CURSOR_ELEMENT_ID, left: x, top: y, svg: CURSOR_SVG });
    return () => page.evaluate((id) => document.getElementById(id)?.remove(), CURSOR_ELEMENT_ID);
}

// Captures a screenshot at the current state and reports the save path. Most editor
// states only use the top portion of the fixed VIEWPORT height, leaving a lot of
// blank space below (e.g. a short "rename this room" form) — pass `untilLocator` for
// the last element relevant to what this particular screenshot is illustrating (the
// field just filled in, the button about to be clicked, ...) and the capture crops to
// that element's bottom edge + padding instead of the full viewport height. Omit it
// for states where the full viewport genuinely is the content (rare).
//
// Pass `cursorAt` to draw a synthetic cursor pointing at a specific control — a locator
// on its own (tip lands centered on it), or `{ locator, at }` for one of the named
// points `injectCursor` supports (e.g. `{ locator: dropdown, at: 'left' }` to point at a
// dropdown about to be opened, without the cursor covering its label text). Useful for
// "click here" framing where the surrounding prose alone doesn't make the target obvious
// (e.g. a screenshot showing a still-closed native `<select>`, which can't be captured
// mid-open — see docs-screenshots/README or ask the docs-screenshots skill for why).
// Clicks the toolbar's "Unsaved" pill (save-chip-unsaved) if present and visible, so
// captures never show it — it's the real isDirty/isEditingField indicator (see
// Toolbar.svelte), not a capture artifact, but every doc screenshot is meant to show a
// clean "just did this one thing" state, not mid-edit save-pending chrome. The pill is
// itself the save button (onclick={handleSaveNow}), so no extra selector is needed
// beyond it. Only present on editor pages — WasmPlayer preview tabs have no toolbar, so
// this is a harmless no-op there (count() is 0).
async function saveIfDirty(page) {
    // Some captures intentionally show an open modal (e.g. the Add Script Command dialog) -
    // its full-viewport backdrop intercepts clicks on the toolbar behind it, and forcing a
    // save isn't the point of those screenshots anyway. Leave the pill as-is when a dialog
    // is up rather than hanging on a blocked click.
    if (await page.locator('[role="dialog"]').count() > 0) return;
    const unsavedChip = page.locator('.save-chip-unsaved');
    if (await unsavedChip.count() === 0) return;
    if (!(await unsavedChip.isVisible())) return;
    await unsavedChip.click();
    // Wait past the transient "Saving..." chip too (editor-store.ts's MIN_SAVING_VISIBLE_MS
    // holds it for a minimum stretch even for an instant save) - waiting only for the unsaved
    // chip to detach would resolve mid-save, capturing "Saving..." instead of the settled state.
    await page.waitForFunction(() => {
        return !document.querySelector('.save-chip-unsaved') && !document.querySelector('.save-chip-saving');
    }, null, { timeout: 15000 }).catch(() => {});
}

// Hides the backup reminder card (BackupReminderCard.svelte) at the foot of the tree if it's
// showing. It only appears once a draft has been edited on two different days, so a fresh
// draft made by these scripts won't normally have it, but a run that crosses midnight would.
// Checked after saveIfDirty(), as editor-store.ts's doPersist() re-checks
// shouldShowBackupReminder() on every save. Remind me later goes through the adapter's own
// markBackupReminderResolved(), not the save/dirty path, so no follow-up save is needed here.
async function hideBackupReminderIfShown(page) {
    if (await page.locator('[role="dialog"]').count() > 0) return;
    const card = page.getByTestId('backup-reminder');
    if (await card.count() === 0) return;
    await card.getByRole('button', { name: 'Remind me later', exact: true }).click();
    await card.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
}

export async function capture(page, outputPath, { untilLocator, padding = 24, cursorAt } = {}) {
    await saveIfDirty(page);
    await hideBackupReminderIfShown(page);
    let removeCursor;
    if (cursorAt) {
        const { locator, at } = typeof cursorAt.boundingBox === 'function' ? { locator: cursorAt, at: 'center' } : cursorAt;
        removeCursor = await injectCursor(page, locator, at);
    }
    let clip;
    let resized = false;
    if (untilLocator) {
        const box = await untilLocator.boundingBox();
        if (box) {
            const neededHeight = Math.ceil(box.y + box.height + padding);
            // Deeply nested scripts (e.g. a get-input/show-menu/show-menu/wait chain) can be
            // taller than the fixed VIEWPORT — grow the viewport to fit rather than silently
            // truncating (the old min() against VIEWPORT.height did the latter). Widening only
            // the height leaves layout/wrapping (driven by width) unaffected, so box.x/box.y
            // stay valid after the resize.
            if (neededHeight > VIEWPORT.height) {
                await page.setViewportSize({ width: VIEWPORT.width, height: neededHeight });
                resized = true;
            }
            clip = { x: 0, y: 0, width: VIEWPORT.width, height: neededHeight };
        }
    }
    await page.screenshot({ path: outputPath, ...(clip ? { clip } : {}) });
    if (removeCursor) await removeCursor();
    if (resized) await page.setViewportSize(VIEWPORT);
    console.log(`SAVED: ${outputPath}`);
}

// Standard try/run/finally wrapper, as the e2e scripts used before they became specs:
// screenshot to /tmp on failure, always close the browser, non-zero exit on error.
export async function runCapture(fn) {
    const { browser, page, baseUrl } = await launch();
    try {
        await fn({ page, baseUrl });
        console.log('PASS: all captures saved');
    } catch (err) {
        console.error('FAIL:', err.message);
        await page.screenshot({ path: '/tmp/docs-screenshot-failure.png' });
        process.exitCode = 1;
    } finally {
        await browser.close();
    }
}
