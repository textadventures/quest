import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { RecentGame, RecentKind } from "./recent-games";
import type { RecentCatalogPlay } from "./catalog-plays-store";

interface FileFilter {
    name: string;
    extensions: string[];
}

// Plain string join, no Node "path" module — sandboxed preload only gets a
// polyfilled subset of Node built-ins, and this doesn't need the real thing.
// Separator style follows dirPath (an OS-native absolute path from the main
// process, e.g. from a dialog result), not process.platform.
function joinPath(...segments: string[]): string {
    const nonEmpty = segments.filter((s) => s.length > 0);
    if (nonEmpty.length === 0) return "";
    const sep = nonEmpty[0].includes("\\") && !nonEmpty[0].includes("/") ? "\\" : "/";
    return nonEmpty
        .map((s, i) => (i === 0 ? s.replace(/[\\/]+$/, "") : s.replace(/^[\\/]+|[\\/]+$/g, "")))
        .filter((s) => s.length > 0)
        .join(sep);
}

// Sent as analytics metadata alongside webhome_games_list/webhome_game_play
// (see ClientInfo on textadventures.co.uk's ApiController, and
// home-catalog.ts's clientInfoParams()). process.platform is only available
// here in the preload context, not the sandboxed renderer.
function hostPlatform(): "Mac" | "Windows" | "Linux" | undefined {
    switch (process.platform) {
        case "darwin": return "Mac";
        case "win32": return "Windows";
        case "linux": return "Linux";
        default: return undefined;
    }
}

// Disambiguates Linux downloads only (ApiController.Catalog's
// GetDownloadUrlAsync) — the Windows/Mac electron-builder targets are each
// single-arch already, so arch is meaningless there. process.arch is one of
// Node's own values ("x64", "arm64", ...); narrowed to what electron-builder
// actually publishes for Linux.
function hostArch(): "x64" | "arm64" | undefined {
    return process.arch === "x64" || process.arch === "arm64" ? process.arch : undefined;
}

// Where the editor's Preview pane loads the player from, which main.ts passes in
// with this switch (its PREVIEW_PLAYER_ARG): the static server's player-only
// port, on another site from the editor. See static-server.ts's startStaticServer.
const PREVIEW_PLAYER_ARG = "--qv-preview-player=";
function previewPlayerUrl(): string | undefined {
    return process.argv.find((arg) => arg.startsWith(PREVIEW_PLAYER_ARG))?.slice(PREVIEW_PLAYER_ARG.length);
}

// Matches the window.electronApp shape sketched in docs/electron-desktop-app.md
// and consumed by src/AppShell/src/lib/filesystem/electron-adapter.ts.
contextBridge.exposeInMainWorld("electronApp", {
    platform: hostPlatform(),
    arch: hostArch(),
    // Set when running from the Microsoft Store package; the sandboxed
    // preload's process object includes it. See electron-types.d.ts.
    windowsStore: process.windowsStore === true,
    previewPlayerUrl: previewPlayerUrl(),
    // Fired when a Preview window the editor opened closes, with the handoff
    // token in its URL (see main.ts), so editor-store.ts closes that window's
    // link.
    onPreviewWindowClosed: (callback: (handoff: string) => void): (() => void) => {
        const listener = (_event: Electron.IpcRendererEvent, handoff: string) => callback(handoff);
        ipcRenderer.on("preview:windowClosed", listener);
        return () => ipcRenderer.removeListener("preview:windowClosed", listener);
    },
    fs: {
        readFile: (path: string): Promise<Uint8Array> => ipcRenderer.invoke("fs:readFile", path),
        writeFile: (path: string, data: Uint8Array | string): Promise<void> => ipcRenderer.invoke("fs:writeFile", path, data),
        readDir: (path: string): Promise<{ name: string; isFile: boolean; size: number | null; modified: number | null }[]> => ipcRenderer.invoke("fs:readDir", path),
        exists: (path: string): Promise<boolean> => ipcRenderer.invoke("fs:exists", path),
        mkdir: (path: string): Promise<void> => ipcRenderer.invoke("fs:mkdir", path),
        unlink: (path: string): Promise<void> => ipcRenderer.invoke("fs:unlink", path),
    },
    dialog: {
        openFile: (options?: { filters?: FileFilter[]; defaultPath?: string }): Promise<string | null> =>
            ipcRenderer.invoke("dialog:openFile", options),
        openDirectory: (options?: { defaultPath?: string; title?: string; message?: string; buttonLabel?: string }): Promise<string | null> =>
            ipcRenderer.invoke("dialog:openDirectory", options),
        saveFile: (options?: { defaultPath?: string; filters?: FileFilter[] }): Promise<string | null> =>
            ipcRenderer.invoke("dialog:saveFile", options),
    },
    shell: {
        openExternal: (url: string): Promise<void> => ipcRenderer.invoke("shell:openExternal", url),
        showItemInFolder: (path: string): Promise<void> => ipcRenderer.invoke("shell:showItemInFolder", path),
    },
    path: {
        join: joinPath,
        // The on-disk path of a File from a drag-and-drop. Electron removed
        // File.path, and webUtils is only reachable from the preload.
        forFile: (file: File): string => webUtils.getPathForFile(file),
    },
    paths: {
        defaultGamesDir: (): Promise<string> => ipcRenderer.invoke("paths:defaultGamesDir"),
    },
    locale: {
        // Persisted to a userData file rather than localStorage — see
        // ElectronApp's locale-store.ts for why (static-server.ts's
        // ephemeral port makes localStorage's origin change every launch).
        get: (): Promise<string | null> => ipcRenderer.invoke("locale:get"),
        set: (locale: string): Promise<void> => ipcRenderer.invoke("locale:set", locale),
    },
    theme: {
        // Same userData-file rationale as locale above — see ElectronApp's
        // theme-store.ts. getSync backs app.html's pre-paint inline script,
        // which needs the stored theme synchronously to avoid a flash of the
        // wrong theme before the Svelte app boots.
        get: (): Promise<string | null> => ipcRenderer.invoke("theme:get"),
        set: (theme: string): Promise<void> => ipcRenderer.invoke("theme:set", theme),
        getSync: (): string | null => ipcRenderer.sendSync("theme:getSync"),
    },
    recent: {
        // kind distinguishes the editor's Recent (backs File > Open Recent
        // and the /open page) from the Play tab's Recently Played — see
        // recent-games.ts's RecentKind. Two separate on-disk lists, so
        // playing a game never pollutes the list File > Open Recent loads
        // into the editor, and vice versa.
        list: (kind: RecentKind): Promise<RecentGame[]> => ipcRenderer.invoke("recent:list", kind),
        add: (kind: RecentKind, dirPath: string, filename: string, coverDataUrl?: string | null): Promise<RecentGame[]> =>
            ipcRenderer.invoke("recent:add", kind, dirPath, filename, coverDataUrl),
        remove: (kind: RecentKind, dirPath: string, filename: string): Promise<RecentGame[]> =>
            ipcRenderer.invoke("recent:remove", kind, dirPath, filename),
        setCover: (kind: RecentKind, dirPath: string, filename: string, coverDataUrl: string | null): Promise<RecentGame[]> =>
            ipcRenderer.invoke("recent:setCover", kind, dirPath, filename, coverDataUrl),
        // Fires whenever a recent list changes from outside the page that's
        // showing it — e.g. the native "Clear Recent" menu item (edit-kind
        // only), which mutates the list entirely in the main process with no
        // renderer round trip otherwise. Callback receives which kind changed
        // so a listener can ignore updates to the other list. Pages that
        // mutate their own list locally (e.g. a Remove button) already update
        // their local state directly and don't need this for that path.
        onChanged: (callback: (kind: RecentKind) => void): (() => void) => {
            const listener = (_event: Electron.IpcRendererEvent, kind: RecentKind) => callback(kind);
            ipcRenderer.on("recent-games-changed", listener);
            return () => ipcRenderer.removeListener("recent-games-changed", listener);
        },
    },
    menu: {
        // Backs the native File menu built in main.ts's buildAppMenu() — action
        // is one of MenuAction there ("new-game" | "open-file" | "save" |
        // "save-as"), kept as a plain string here since preload has no import
        // from main's module graph. Returns an unsubscribe so +layout.svelte's
        // onMount can clean up on HMR/teardown.
        onAction: (callback: (action: string) => void): (() => void) => {
            const listener = (_event: Electron.IpcRendererEvent, action: string) => callback(action);
            ipcRenderer.on("menu-action", listener);
            return () => ipcRenderer.removeListener("menu-action", listener);
        },
        // Fired when the user picks an entry from the native "Open Recent"
        // submenu (main.ts's sendOpenRecentGame) — a separate channel from
        // onAction since it carries a payload rather than a fixed action name.
        onOpenRecent: (callback: (game: { dirPath: string; filename: string }) => void): (() => void) => {
            const listener = (_event: Electron.IpcRendererEvent, game: { dirPath: string; filename: string }) => callback(game);
            ipcRenderer.on("open-recent-game", listener);
            return () => ipcRenderer.removeListener("open-recent-game", listener);
        },
    },
    fileWatch: {
        // filenames are relative to dirPath: the currently-open game file plus
        // any adjacent .aslx included-library files (see electron-adapter.ts's
        // computeWatchList). Each call replaces whatever was previously
        // watched and re-baselines it against the files' current mtimes, so
        // the app's own reads/writes never trigger a false "changed
        // externally" notification.
        watch: (dirPath: string, filenames: string[]): Promise<void> => ipcRenderer.invoke("fileWatch:watch", dirPath, filenames),
        unwatch: (): Promise<void> => ipcRenderer.invoke("fileWatch:unwatch"),
        // filenames is whichever of the watched files changed — usually just
        // the main game file, but could be an included library instead.
        onChanged: (callback: (filenames: string[]) => void): (() => void) => {
            const listener = (_event: Electron.IpcRendererEvent, filenames: string[]) => callback(filenames);
            ipcRenderer.on("file-changed-externally", listener);
            return () => ipcRenderer.removeListener("file-changed-externally", listener);
        },
    },
    catalogPlays: {
        // Backs the Play tab's "Recently Played" catalog-game list — file storage
        // rather than AppShell's own localStorage-based recent-catalog-plays.ts,
        // since static-server.ts's origin isn't guaranteed to stay the same
        // across restarts. See ElectronApp's catalog-plays-store.ts.
        list: (): Promise<RecentCatalogPlay[]> => ipcRenderer.invoke("catalogPlays:list"),
        record: (game: Omit<RecentCatalogPlay, "lastPlayed">): Promise<RecentCatalogPlay[]> =>
            ipcRenderer.invoke("catalogPlays:record", game),
        remove: (id: string): Promise<RecentCatalogPlay[]> => ipcRenderer.invoke("catalogPlays:remove", id),
    },
    updateDismiss: {
        // Which update version UpdateBanner.svelte was last dismissed for — see
        // ElectronApp's update-dismiss-store.ts for why this can't be localStorage.
        get: (): Promise<string | null> => ipcRenderer.invoke("updateDismiss:get"),
        set: (version: string): Promise<void> => ipcRenderer.invoke("updateDismiss:set", version),
    },
    dismissedNotices: {
        // One-off editor notices dismissed for good, by id — see ElectronApp's
        // dismissed-notices-store.ts for why this can't be localStorage.
        get: (): Promise<string[]> => ipcRenderer.invoke("dismissedNotices:get"),
        add: (id: string): Promise<void> => ipcRenderer.invoke("dismissedNotices:add", id),
    },
    defaultCodeView: {
        // Whether ScriptEditor instances default to raw code view — see
        // ElectronApp's default-code-view-store.ts for why this can't be localStorage.
        get: (): Promise<boolean | null> => ipcRenderer.invoke("defaultCodeView:get"),
        set: (enabled: boolean): Promise<void> => ipcRenderer.invoke("defaultCodeView:set", enabled),
    },
    mapDock: {
        // Where the editor's map docks — see ElectronApp's map-dock-store.ts for why this
        // can't be localStorage.
        get: (): Promise<"side" | "top" | null> => ipcRenderer.invoke("mapDock:get"),
        set: (dock: "side" | "top"): Promise<void> => ipcRenderer.invoke("mapDock:set", dock),
    },
    previewTarget: {
        // Whether the editor's Preview button opens the pane or a window — see ElectronApp's
        // preview-target-store.ts for why this can't be localStorage.
        get: (): Promise<"pane" | "tab" | null> => ipcRenderer.invoke("previewTarget:get"),
        set: (target: "pane" | "tab"): Promise<void> => ipcRenderer.invoke("previewTarget:set", target),
    },
    paneSizes: {
        // The map's height above the tabs and the Preview pane's width — see ElectronApp's
        // pane-sizes-store.ts for why this can't be localStorage.
        get: (): Promise<{ mapHeight?: number; previewWidth?: number; debuggerHeight?: number; verbsPanelWidth?: number; attributesPanelWidth?: number }> => ipcRenderer.invoke("paneSizes:get"),
        set: (name: "mapHeight" | "previewWidth" | "debuggerHeight" | "verbsPanelWidth" | "attributesPanelWidth", value: number): Promise<void> => ipcRenderer.invoke("paneSizes:set", name, value),
    },
    startTab: {
        // Which home tab (Play or Create) the app opens on — see ElectronApp's
        // start-tab-store.ts. Desktop-only, so there's no localStorage fallback.
        get: (): Promise<"play" | "create"> => ipcRenderer.invoke("startTab:get"),
        set: (tab: "play" | "create"): Promise<void> => ipcRenderer.invoke("startTab:set", tab),
    },
    hardwareAcceleration: {
        // Whether the app uses the GPU from its next launch — see ElectronApp's
        // hardware-acceleration-store.ts. Desktop-only.
        get: (): Promise<{ enabled: boolean; restartNeeded: boolean }> => ipcRenderer.invoke("hardwareAcceleration:get"),
        set: (enabled: boolean): Promise<{ enabled: boolean; restartNeeded: boolean }> =>
            ipcRenderer.invoke("hardwareAcceleration:set", enabled),
    },
    forceX11: {
        // Whether the app runs under X11 instead of Wayland from its next
        // launch — see ElectronApp's force-x11-store.ts. available is false
        // except in a Linux Wayland session with XWayland.
        get: (): Promise<{ available: boolean; forced: boolean; restartNeeded: boolean }> => ipcRenderer.invoke("forceX11:get"),
        set: (forced: boolean): Promise<{ available: boolean; forced: boolean; restartNeeded: boolean }> =>
            ipcRenderer.invoke("forceX11:set", forced),
    },
    // Quits and starts again, unless the user cancels leaving unsaved changes.
    relaunch: (): Promise<void> => ipcRenderer.invoke("app:relaunch"),
    publishTarget: {
        // Per-game last-used Publish dialog target, keyed by the game's
        // <gameid> — see ElectronApp's publish-target-store.ts for why this
        // can't be localStorage.
        get: (gameId: string): Promise<string | null> => ipcRenderer.invoke("publishTarget:get", gameId),
        set: (gameId: string, target: string): Promise<void> => ipcRenderer.invoke("publishTarget:set", gameId, target),
    },
    uiState: {
        // Per-game editor UI state (currently the tree's expanded-node ids),
        // keyed by the game's <gameid> — see ElectronApp's ui-state-store.ts
        // for why this can't be localStorage.
        get: (): Promise<Record<string, string[]>> => ipcRenderer.invoke("uiState:get"),
        set: (gameId: string, state: string[]): Promise<void> => ipcRenderer.invoke("uiState:set", gameId, state),
    },
    player: {
        // Opens a dedicated player BrowserWindow (see ipc/player.ts) rather
        // than a renderer-driven window.open() — sidesteps the browser's
        // popup-blocker/user-activation rules entirely (main-process window
        // creation isn't subject to them), which is what lets Play launch
        // straight from a single file-picker click instead of needing a
        // second "Start" click to satisfy a fresh gesture.
        openWindow: (request: { id?: string; local?: { dirPath: string; filename: string } }): Promise<boolean> =>
            ipcRenderer.invoke("player:openWindow", request),
        // Fired when the OS launches or relaunches the app via a play-kind
        // file association (.quest/.asl/.cas) while a window already exists
        // — main.ts's routeOpenedFile sends this instead of focusing straight
        // into a player window, since the renderer needs to load the file's
        // bytes first (see AppShell's +layout.svelte onOpenPlayFile listener). Cold-start
        // opens don't use this channel at all — see main.ts's initialUrlPath.
        onOpenPlayFile: (callback: (file: { dirPath: string; filename: string }) => void): (() => void) => {
            const listener = (_event: Electron.IpcRendererEvent, file: { dirPath: string; filename: string }) => callback(file);
            ipcRenderer.on("open-play-file", listener);
            return () => ipcRenderer.removeListener("open-play-file", listener);
        },
    },
});
