import { ipcMain, BrowserWindow, dialog, shell, type WebContents } from "electron";
import path from "node:path";
import { trackWindowState, windowBoundsFor } from "../window-state-store";
import { isSafeExternalUrl } from "../external-url";
import { isPlayerNavigationAllowed } from "../player-navigation";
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
        if (isSafeExternalUrl(event.url) && new URL(event.url).origin !== origin) void shell.openExternal(event.url);
    });
    contents.on("will-redirect", (event) => {
        if (event.isMainFrame && !isPlayerNavigationAllowed(event.url, origin)) event.preventDefault();
    });
}

export interface PlayerWindowRequest {
    // Catalog game (textadventures.co.uk id) vs. a locally-picked file whose
    // bytes/resource-request handling PlayCatalog.svelte hands over the
    // BroadcastChannel once this window signals 'ready' — see wasm-player.js's
    // `source=local` boot branch.
    id?: string;
    // A local game's handoff token: the BroadcastChannel the opener hands the
    // game over is named after it, and only the new window learns it, from
    // its URL (#3352). See wasm-player.js's `source=local` boot branch.
    handoff?: string;
}

// A random token (local-play.ts uses crypto.randomUUID()), so it can go in
// the URL as it is and no other window can guess it.
const HANDOFF_TOKEN = /^[A-Za-z0-9-]{16,64}$/;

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
// always show "no transcripts".
//
// Shared by every surface that can host a player window — ipc/player.ts's
// own "Play" flow below, and main.ts's editor Preview popup — so both give
// the TranscriptViewer child window the same transcript-viewer-preload.ts
// bridge. A window that gets this call but never has it applied to the
// window a game's transcript link actually opens in (e.g. a popup created
// through some other path with its own setWindowOpenHandler) will still show
// the TranscriptViewer page, just with window.electronTranscripts left
// undefined — it loads over plain HTTP same as any other static asset.
//
// Also guards the navigation of the window and of the TranscriptViewer
// windows it opens (see guardPlayerNavigation), so every player window gets
// that from this one call.
export function attachTranscriptWindowHandling(win: BrowserWindow, origin: string): void {
    guardPlayerNavigation(win.webContents, origin);
    win.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
        if (targetUrl.startsWith(`${origin}/player/TranscriptViewer/`)) {
            return {
                action: "allow",
                overrideBrowserWindowOptions: {
                    width: 640,
                    height: 480,
                    webPreferences: {
                        contextIsolation: true,
                        nodeIntegration: false,
                        // First-party content (not game-supplied) — gets the
                        // fuller list/read/delete transcript bridge, not the
                        // player window's append-only one. See
                        // transcript-viewer-preload.ts.
                        preload: path.join(__dirname, "..", "transcript-viewer-preload.js"),
                    },
                },
            };
        }
        // Game script can window.open anything; only web and mail links go
        // to the OS (see external-url.ts).
        if (isSafeExternalUrl(targetUrl)) void shell.openExternal(targetUrl);
        return { action: "deny" };
    });
    // TranscriptViewer/index.html's own OPEN button does
    // window.open("about:blank", ...) + document.write(...) to display a
    // transcript's contents — that's a *second* window.open, from the
    // TranscriptViewer window's webContents rather than this one, so it
    // needs its own handler. Trusted first-party content (shipped by us, not
    // game- or web-supplied), so allow it unconditionally rather than
    // pattern-matching about:blank.
    win.webContents.on("did-create-window", (childWindow, details) => {
        if (details.url.startsWith(`${origin}/player/TranscriptViewer/`)) {
            guardPlayerNavigation(childWindow.webContents, origin);
            childWindow.webContents.setWindowOpenHandler(() => ({ action: "allow" }));
            // That about:blank window shows the transcript's HTML, which the
            // game wrote, so a window.open from it is the game's: treat it
            // like one from the player window (see external-url.ts).
            childWindow.webContents.on("did-create-window", transcriptWindow => {
                guardPlayerNavigation(transcriptWindow.webContents, origin);
                transcriptWindow.webContents.setWindowOpenHandler(({ url }) => {
                    if (isSafeExternalUrl(url)) void shell.openExternal(url);
                    return { action: "deny" };
                });
            });
        }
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
// A locally-picked game's sibling resources are instead resolved by
// local-play.ts (which *does* have fs access) answering 'resource-request'
// messages over the same BroadcastChannel used to hand over the initial game
// bytes, named after the window's handoff token.
export function registerPlayerHandlers(getOrigin: () => string | null): void {
    ipcMain.handle("player:openWindow", (_event, request?: PlayerWindowRequest) => {
        const origin = getOrigin();
        if (!origin) return false;

        let url: string;
        if (request?.id) {
            url = `${origin}/player/?id=${encodeURIComponent(request.id)}`;
        } else if (typeof request?.handoff === "string" && HANDOFF_TOKEN.test(request.handoff)) {
            url = `${origin}/player/?source=local&handoff=${request.handoff}`;
        } else {
            // A local game with no token would wait on a channel any window
            // can answer.
            return false;
        }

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
        win.webContents.on("will-prevent-unload", (event) => {
            const choice = dialog.showMessageBoxSync(win, {
                type: "question",
                buttons: ["Cancel", "Leave"],
                defaultId: 0,
                cancelId: 0,
                message: "Leave without saving?",
                detail: "You've made progress in this game that hasn't been saved. If you leave now, it'll be lost.",
            });
            if (choice === 1) event.preventDefault();
        });
        // Only this first page may use saves (see save-scope.ts).
        trackSaveScope(win.webContents, url);
        void win.loadURL(url);
        return true;
    });
}
