import { ipcMain, BrowserWindow, dialog, shell, type WebContents } from "electron";
import path from "node:path";
import { trackWindowState, windowBoundsFor } from "../window-state-store";
import { isSafeExternalUrl } from "../external-url";
import { isPlayerNavigationAllowed } from "../player-navigation";
import { playerWindowUrl } from "../player-window-url";
import { TranscriptViewerRequests } from "../transcript-viewer-requests";
import { openGameLink, trackExternalLinks, mayPromptToLeave, noteLeaveChosen } from "./external-links";
import { parseLocalGame } from "../player-window-url";
import { setLocalGame } from "./local-game";
import { trackSaveScope } from "./gamesave";

// Keeps a player window on the player's own pages (see player-navigation.ts):
// a game can't take the window, and player-preload.ts's bridges, to another
// site. A web link the game navigates to opens in the OS browser instead,
// like one it window.open()s; anything else is dropped, including the static
// server's own non-player pages (the editor), which mean nothing in a browser.
// Redirects are checked too, so an allowed URL can't redirect elsewhere.
// Only the window's own page matters: the preload doesn't run in frames, and
// will-redirect also fires for them, so a game's embedded video (or the
// transcript viewer's frame) may still redirect wherever it likes.
//
// A game that has taken a turn shows "Leave without saving?" (see
// will-prevent-unload below) before a link elsewhere gets here: the page's
// beforeunload runs first. Leave then opens the link in the browser and the
// game stays; Cancel opens nothing.
export function guardPlayerNavigation(contents: WebContents, origin: string): void {
    contents.on("will-navigate", (event) => {
        if (isPlayerNavigationAllowed(event.url, origin)) return;
        event.preventDefault();
        // As for window.open below, only for a click of the player's, or now and then (#3379).
        if (isSafeExternalUrl(event.url) && new URL(event.url).origin !== origin) openGameLink(contents, event.url);
    });
    contents.on("will-redirect", (event) => {
        if (event.isMainFrame && !isPlayerNavigationAllowed(event.url, origin)) event.preventDefault();
    });
}

// Games can't open further windows of their own — same-origin player
// navigation isn't a thing a game needs, and anything else (a game script's
// window.open to some external URL) goes to the OS browser instead of
// spawning another in-app window. The one exception is the "view transcript"
// link JS.showTranscript() prints (playercore.js's transcriptUrl, a
// same-origin relative link to TranscriptViewer/index.html): that page reads
// the transcript data straight out of this session's localStorage, so it has
// to open as an in-app window on this same origin — sending it to the OS
// browser would land on a *different* browser's storage jar (or, if that
// browser happens to be Chromium-based and somehow shared, still the wrong
// origin, since static-server.ts binds a fresh random port every launch) and
// always show "no transcripts". Main opens it as a window of its own, not as
// the player window's popup: see openTranscriptViewer.
//
// Shared by every surface that can host a player window — ipc/player.ts's
// own "Play" flow below, and main.ts's editor Preview popup — so both open
// the same TranscriptViewer, with transcript-viewer-preload.ts's bridge.
//
// Also guards the navigation of the window (see guardPlayerNavigation), so
// every player window gets that from this one call.
export function attachTranscriptWindowHandling(win: BrowserWindow, origin: string): void {
    trackExternalLinks(win.webContents);
    guardPlayerNavigation(win.webContents, origin);
    // What a request for the TranscriptViewer does depends on the window's real clicks
    // (transcript-viewer-requests.ts, #3366).
    const viewerRequests = new TranscriptViewerRequests();
    win.webContents.on("input-event", (_event, input) =>
        viewerRequests.noteInput(input.type, performance.now(), (input as { button?: string }).button, win.isFocused()));
    // A click that brings the player window forward doesn't bring the viewer forward too.
    win.on("focus", () => viewerRequests.noteFocus(performance.now()));
    // Once a new page has loaded: a navigation main refuses (a link to another site) doesn't
    // take the player's click away (see external-links.ts).
    win.webContents.on("did-navigate", () => viewerRequests.reset());
    win.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
        if (targetUrl.startsWith(`${origin}/player/TranscriptViewer/`)) {
            requestTranscriptViewer(origin, viewerRequests);
            // Denied, so window.open returns null: see openTranscriptViewer.
            return { action: "deny" };
        }
        // Game script can window.open anything; only web and mail links go
        // to the OS (see external-url.ts), and only for a click of the
        // player's, or now and then, so a game's timer can't keep bringing
        // the browser in front of it (external-link-requests.ts, #3379).
        openGameLink(win.webContents, targetUrl);
        return { action: "deny" };
    });
}

// Opens the TranscriptViewer in a window of main's own, not as the player
// window's popup (#3351). The viewer gets transcript-viewer-preload.ts, which
// lists, reads and deletes every game's transcripts. A popup of the player
// window is same-origin with it and keeps it as its opener, so the game's own
// script, which can window.open the viewer as well as the player can, would
// get the popup back from window.open and could call its bridge. A window
// main opens isn't in the player's browsing context group: window.open gets
// null, and the game has no other way to reach it (the viewer listens on no
// channel and reads no storage the game writes). Nor can a game frame the
// viewer: the static server sends frame-ancestors 'none', and a preload never
// runs in a frame anyway.
//
// One viewer per origin: asking for it again reloads its list, so a game
// can't pile up windows it has no way to close. It takes focus from the player
// only for the player's click in the game (see transcript-viewer-requests.ts).
const transcriptViewers = new Map<string, BrowserWindow>();

function requestTranscriptViewer(origin: string, requests: TranscriptViewerRequests): void {
    const existing = transcriptViewers.get(origin);
    const open = !!existing && !existing.isDestroyed();
    const action = requests.decide(open, performance.now());
    if (action === "reload" || action === "reload-in-front") existing!.webContents.reload();
    if (action === "reload-in-front") {
        // The player asked for it with a click: bring it out from behind the player (#3382).
        if (existing!.isMinimized()) existing!.restore();
        existing!.show();
        existing!.focus();
    }
    if (action === "open" || action === "open-in-front") openTranscriptViewer(origin, action === "open-in-front");
}

// inFront: the player's click asked for it, so it opens focused, as a window
// the player opened would; otherwise it's shown without taking focus.
function openTranscriptViewer(origin: string, inFront: boolean): void {
    const viewerUrl = `${origin}/player/TranscriptViewer/index.html`;
    const viewer = new BrowserWindow({
        width: 640,
        height: 480,
        // Shown once it has loaded: without focus unless the player's click
        // asked for it, so the player keeps typing in the game. acceptFirstMouse
        // lets its buttons work on the first click.
        show: false,
        acceptFirstMouse: true,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            // First-party content (not game-supplied) — gets the fuller
            // list/read/delete transcript bridge, not the player window's
            // append-only one. See transcript-viewer-preload.ts.
            preload: path.join(__dirname, "..", "transcript-viewer-preload.js"),
        },
    });
    transcriptViewers.set(origin, viewer);
    viewer.on("closed", () => {
        if (transcriptViewers.get(origin) === viewer) transcriptViewers.delete(origin);
    });
    // Always index.html, whatever path or query the link had, and it never
    // leaves it: on any other page, even a player page, the bridge would go
    // to whatever that page runs.
    keepOnPage(viewer.webContents, viewerUrl);
    // TranscriptViewer/index.html's own OPEN button does
    // window.open("about:blank", ...) and writes the transcript into it,
    // which needs its own handler. Trusted first-party content (shipped by
    // us, not game- or web-supplied), so allow it.
    viewer.webContents.setWindowOpenHandler(() => ({ action: "allow" }));
    // That about:blank window shows the transcript's HTML, which the game
    // wrote, so a window.open from it is the game's: treat it like one from
    // the player window (see external-url.ts). It gets the viewer's preload
    // too (a popup inherits its opener's), so it stays on about:blank.
    viewer.webContents.on("did-create-window", (transcriptWindow) => {
        keepOnPage(transcriptWindow.webContents, "about:blank");
        transcriptWindow.webContents.setWindowOpenHandler(({ url }) => {
            if (isSafeExternalUrl(url)) void shell.openExternal(url);
            return { action: "deny" };
        });
    });
    // Even if the page fails to load, so the window isn't left hidden.
    const showOnce = () => {
        if (viewer.isDestroyed() || viewer.isVisible()) return;
        if (inFront) viewer.show();
        else viewer.showInactive();
    };
    viewer.once("ready-to-show", showOnce);
    viewer.webContents.once("did-fail-load", showOnce);
    void viewer.loadURL(viewerUrl);
}

// Keeps a window on the one page it was opened for. A web or mail link goes
// to the OS browser instead (see external-url.ts); anything else is dropped.
function keepOnPage(contents: WebContents, pageUrl: string): void {
    contents.on("will-navigate", (event) => {
        if (event.url === pageUrl) return;
        event.preventDefault();
        if (isSafeExternalUrl(event.url)) void shell.openExternal(event.url);
    });
    contents.on("will-redirect", (event) => {
        if (event.isMainFrame && event.url !== pageUrl) event.preventDefault();
    });
}

// Backs window.electronApp.player in preload.ts. Takes a request *shape*, not
// a URL — the renderer never gets to hand main.ts an arbitrary string to
// navigate a new window to, only the two known player boot modes.
//
// Deliberately no preload here (unlike editorWindow): the player window runs
// arbitrary game content, including game-supplied <javascript> resources
// executed via eval (see wasm-player.js's WebPlayer.runJs) — an untrusted
// trust boundary that must never get window.electronApp's fs/dialog bridge.
// A locally opened game, and the files beside it, come from main through the
// player preload's narrow electronLocalGame bridge (ipc/local-game.ts),
// which reads only that game's folder.
export function registerPlayerHandlers(getOrigin: () => string | null): void {
    ipcMain.handle("player:openWindow", (_event, request: unknown) => {
        const origin = getOrigin();
        if (!origin) return false;

        // Null for a request that names no game, or a bad local one: see playerWindowUrl.
        const url = playerWindowUrl(origin, request);
        if (!url) return false;

        const win = new BrowserWindow({
            ...windowBoundsFor("player", { width: 1000, height: 800 }),
            webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                // Electron's own default is already no-user-gesture-required
                // (unlike stock Chrome) — set explicitly so this doesn't
                // silently change if that default ever does. Paired with
                // wasm-player.js's Electron-UA check, which skips its
                // "click to begin" sound-activation gate entirely here.
                autoplayPolicy: "no-user-gesture-required",
                // The one narrow exception to "player windows get no
                // preload" — see player-preload.ts's comment for why
                // writeToTranscript()/GameSaver (running inside this
                // untrusted window) need this and why it's scoped so tightly.
                preload: path.join(__dirname, "..", "player-preload.js"),
            },
        });
        trackWindowState(win, "player");
        attachTranscriptWindowHandling(win, origin);
        // playercore.js's beforeunload handler calls e.preventDefault() once
        // hasUnsavedProgress is set (i.e. after a turn) — a real browser
        // would show its native "Leave site?" dialog for that, but Electron
        // gives no UI of its own; will-prevent-unload is the hook it exposes
        // for main to provide one. Without this, the window silently refuses
        // to close (same gap as createEditorWindow's handler in main.ts).
        //
        // Closing the window always asks. A navigation away from the page (a
        // link elsewhere, which main sends to the OS) asks only for a click of
        // the player's, or now and then, as the link itself would go (#3379):
        // a game's timer can't keep bringing the prompt back. Otherwise the
        // page just stays. Choosing Leave counts as the player's click for the
        // link that follows.
        let closing = false;
        win.on("close", () => { closing = true; });
        win.webContents.on("will-prevent-unload", (event) => {
            const askedToClose = closing;
            closing = false;
            if (!askedToClose && !mayPromptToLeave(win.webContents)) return;
            const choice = dialog.showMessageBoxSync(win, {
                type: "question",
                buttons: ["Cancel", "Leave"],
                defaultId: 0,
                cancelId: 0,
                message: "Leave without saving?",
                detail: "You've made progress in this game that hasn't been saved. If you leave now, it'll be lost.",
            });
            if (choice === 1) {
                event.preventDefault();
                if (!askedToClose) noteLeaveChosen(win.webContents);
            }
        });
        // Only this first page may use saves (see save-scope.ts).
        trackSaveScope(win.webContents, url);
        // A local game: main hands the window its game and files itself
        // (ipc/local-game.ts), only on this first page.
        // Decided by the URL playerWindowUrl chose, so the two never disagree.
        const localGame = new URL(url).searchParams.get("source") === "local"
            ? parseLocalGame((request as { local?: unknown } | null)?.local)
            : null;
        if (localGame) setLocalGame(win.webContents, localGame, url);
        void win.loadURL(url);
        return true;
    });
}
