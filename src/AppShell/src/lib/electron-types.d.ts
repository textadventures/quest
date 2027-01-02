// Ambient typing for window.electronApp, exposed via contextBridge by
// src/ElectronApp/src/preload.ts. Present only when running inside the
// Electron desktop app (see runtime.ts's isElectron()).

export {};

interface ElectronFileFilter {
    name: string;
    extensions: string[];
}

interface ElectronFsApi {
    readFile(path: string): Promise<Uint8Array>;
    writeFile(path: string, data: Uint8Array | string): Promise<void>;
    readDir(path: string): Promise<{ name: string; isFile: boolean; size: number | null; modified: number | null }[]>;
    exists(path: string): Promise<boolean>;
    mkdir(path: string): Promise<void>;
    unlink(path: string): Promise<void>;
}

interface ElectronDialogApi {
    openFile(options?: { filters?: ElectronFileFilter[]; defaultPath?: string }): Promise<string | null>;
    openDirectory(options?: { defaultPath?: string; title?: string; message?: string; buttonLabel?: string }): Promise<string | null>;
    saveFile(options?: { defaultPath?: string; filters?: ElectronFileFilter[] }): Promise<string | null>;
}

interface ElectronShellApi {
    openExternal(url: string): Promise<void>;
    showItemInFolder(path: string): Promise<void>;
}

interface ElectronFileWatchApi {
    watch(dirPath: string, filenames: string[]): Promise<void>;
    unwatch(): Promise<void>;
    onChanged(callback: (filenames: string[]) => void): () => void;
}

interface ElectronPathApi {
    join(...segments: string[]): string;
    // The on-disk path of a dropped File; "" when it has none (e.g. dragged
    // out of another app rather than from the file system).
    forFile(file: File): string;
}

interface ElectronPathsApi {
    // Documents/Quest Games — matches Quest 5's desktop editor default.
    defaultGamesDir(): Promise<string>;
}

// Persisted to a userData file (ElectronApp's locale-store.ts), not
// localStorage — see i18n/index.ts for why Electron can't use the same
// storage as the browser build.
interface ElectronLocaleApi {
    get(): Promise<string | null>;
    set(locale: string): Promise<void>;
}

// Persisted to a userData file (ElectronApp's theme-store.ts), not
// localStorage — same reason as locale above (see theme-store.ts for why).
// getSync is the synchronous variant app.html's pre-paint inline script uses
// (see theme-store.ts's readThemeSync / ipc/theme.ts's "theme:getSync").
interface ElectronThemeApi {
    get(): Promise<string | null>;
    set(theme: string): Promise<void>;
    getSync(): string | null;
}

interface ElectronRecentGame {
    dirPath: string;
    filename: string;
    lastOpened: number;
    // "play"-kind only — see ElectronApp's recent-games.ts. undefined = never resolved;
    // null = resolved, no cover; string = the resolved cover as a data: URL.
    coverDataUrl?: string | null;
}

// "edit" = opened/created/saved-as through the editor (File > Open Recent,
// the /open page's Recent section); "play" = opened through the Play tab's
// file picker (that tab's own Recently Played list) — two separate lists,
// see ElectronApp's recent-games.ts.
type ElectronRecentKind = "edit" | "play";

interface ElectronRecentApi {
    list(kind: ElectronRecentKind): Promise<ElectronRecentGame[]>;
    add(kind: ElectronRecentKind, dirPath: string, filename: string, coverDataUrl?: string | null): Promise<ElectronRecentGame[]>;
    remove(kind: ElectronRecentKind, dirPath: string, filename: string): Promise<ElectronRecentGame[]>;
    // Patches an existing entry's coverDataUrl in place — unlike add(), doesn't bump
    // lastOpened or reorder. Used to self-heal a legacy/unresolved entry in the background.
    setCover(kind: ElectronRecentKind, dirPath: string, filename: string, coverDataUrl: string | null): Promise<ElectronRecentGame[]>;
    onChanged(callback: (kind: ElectronRecentKind) => void): () => void;
}

// action is one of MenuAction in ElectronApp's src/main.ts ("new-game" |
// "open-file" | "save" | "save-as") — kept as a plain string since these
// are separate npm projects with no shared type.
interface ElectronMenuApi {
    onAction(callback: (action: string) => void): () => void;
    onOpenRecent(callback: (game: { dirPath: string; filename: string }) => void): () => void;
}

// Mirrors CatalogGame in home-catalog.ts — kept as its own shape since
// preload.ts's module graph is separate from AppShell's.
interface ElectronCatalogGame {
    id: string;
    name: string;
    author: string | null;
    cover: string | null;
    thumbnail: string | null;
    rating: number;
    isGamebook: boolean;
    language: string;
}

interface ElectronRecentCatalogPlay extends ElectronCatalogGame {
    lastPlayed: number;
}

// Persisted to a userData file (ElectronApp's catalog-plays-store.ts), not
// localStorage — see recent-catalog-plays.ts for why.
interface ElectronCatalogPlaysApi {
    list(): Promise<ElectronRecentCatalogPlay[]>;
    record(game: ElectronCatalogGame): Promise<ElectronRecentCatalogPlay[]>;
    remove(id: string): Promise<ElectronRecentCatalogPlay[]>;
}

// Persisted to a userData file (ElectronApp's update-dismiss-store.ts), not
// localStorage — see UpdateBanner.svelte for why.
interface ElectronUpdateDismissApi {
    get(): Promise<string | null>;
    set(version: string): Promise<void>;
}

// Per-game editor UI state (currently the tree's expanded-node ids), keyed by
// the game's <gameid> element — persisted to a userData file (ElectronApp's
// ui-state-store.ts), not localStorage — see tree-state.ts for why.
interface ElectronUiStateApi {
    get(): Promise<Record<string, string[]>>;
    set(gameId: string, state: string[]): Promise<void>;
}

// Per-game last-used Publish dialog target — persisted to a userData file
// (ElectronApp's publish-target-store.ts), not localStorage — see
// publish-target.ts for why.
interface ElectronPublishTargetApi {
    get(gameId: string): Promise<string | null>;
    set(gameId: string, target: string): Promise<void>;
}

// One-off editor notices dismissed for good, by id — persisted to a userData
// file (ElectronApp's dismissed-notices-store.ts), not localStorage — see
// dismissed-notices.ts for why.
interface ElectronDismissedNoticesApi {
    get(): Promise<string[]>;
    add(id: string): Promise<void>;
}

// Whether ScriptEditor instances default to raw code view — persisted to a
// userData file (ElectronApp's default-code-view-store.ts), not localStorage
// — see code-view-store.ts for why.
interface ElectronDefaultCodeViewApi {
    get(): Promise<boolean | null>;
    set(enabled: boolean): Promise<void>;
}

// Where the editor's map docks — persisted to a userData file (ElectronApp's
// map-dock-store.ts), not localStorage — see map-dock-store.ts for why.
interface ElectronMapDockApi {
    get(): Promise<"side" | "top" | null>;
    set(dock: "side" | "top"): Promise<void>;
}

// Whether the editor's Preview button opens the pane or a window — persisted to a userData file
// (ElectronApp's preview-target-store.ts), not localStorage — see map-dock-store.ts for why.
interface ElectronPreviewTargetApi {
    get(): Promise<"pane" | "tab" | null>;
    set(target: "pane" | "tab"): Promise<void>;
}

interface ElectronPaneSizesApi {
    get(): Promise<{ mapHeight?: number; previewWidth?: number; debuggerHeight?: number; verbsPanelWidth?: number; attributesPanelWidth?: number }>;
    set(name: "mapHeight" | "previewWidth" | "debuggerHeight" | "verbsPanelWidth" | "attributesPanelWidth", value: number): Promise<void>;
}

interface ElectronStartTabApi {
    get(): Promise<"play" | "create">;
    set(tab: "play" | "create"): Promise<void>;
}

interface ElectronHardwareAccelerationState {
    enabled: boolean;
    restartNeeded: boolean;
}

interface ElectronHardwareAccelerationApi {
    get(): Promise<ElectronHardwareAccelerationState>;
    set(enabled: boolean): Promise<ElectronHardwareAccelerationState>;
}

interface ElectronForceX11State {
    // False except in a Linux Wayland session with XWayland running.
    available: boolean;
    forced: boolean;
    restartNeeded: boolean;
}

interface ElectronForceX11Api {
    get(): Promise<ElectronForceX11State>;
    set(forced: boolean): Promise<ElectronForceX11State>;
}

// id: catalog game (textadventures.co.uk id). local: a game on disk, which
// main hands to the window itself, with the files beside it — see
// ElectronApp's ipc/player.ts and ipc/local-game.ts. One or the other is
// required.
interface ElectronPlayerApi {
    openWindow(request: { id?: string; local?: { dirPath: string; filename: string } }): Promise<boolean>;
    // Fired by a file-association open of a play-kind file (.quest/.asl/.cas)
    // while a window already exists — see ElectronApp's main.ts
    // (routeOpenedFile) and preload.ts. PlayCatalog.svelte's listener
    // loads the file and launches a player window for it via
    // playElectronFile, same as its own file-picker/Recently Played flows.
    onOpenPlayFile(callback: (file: { dirPath: string; filename: string }) => void): () => void;
}

interface ElectronApi {
    fs: ElectronFsApi;
    dialog: ElectronDialogApi;
    shell: ElectronShellApi;
    path: ElectronPathApi;
    paths: ElectronPathsApi;
    locale: ElectronLocaleApi;
    theme: ElectronThemeApi;
    recent: ElectronRecentApi;
    catalogPlays: ElectronCatalogPlaysApi;
    updateDismiss: ElectronUpdateDismissApi;
    uiState: ElectronUiStateApi;
    dismissedNotices: ElectronDismissedNoticesApi;
    defaultCodeView: ElectronDefaultCodeViewApi;
    mapDock: ElectronMapDockApi;
    previewTarget: ElectronPreviewTargetApi;
    paneSizes: ElectronPaneSizesApi;
    startTab: ElectronStartTabApi;
    hardwareAcceleration: ElectronHardwareAccelerationApi;
    forceX11: ElectronForceX11Api;
    // Quits and starts again, unless the user cancels leaving unsaved changes.
    relaunch(): Promise<void>;
    publishTarget: ElectronPublishTargetApi;
    fileWatch: ElectronFileWatchApi;
    menu: ElectronMenuApi;
    player: ElectronPlayerApi;
    // Populated by preload.ts from process.platform (main/preload only —
    // unavailable in the sandboxed renderer). Sent as analytics metadata
    // alongside webhome_games_list/webhome_game_play (see ClientInfo on
    // textadventures.co.uk's ApiController). Optional since process.platform
    // could in principle be something outside this union (e.g. freebsd).
    platform?: "Mac" | "Windows" | "Linux";
    // Populated by preload.ts from process.arch. Only used server-side to
    // disambiguate Linux downloads (GetDownloadUrlAsync) — Windows/Mac
    // electron-builder targets are each single-arch.
    arch?: "x64" | "arm64";
    // True when running from the Microsoft Store package (Electron's
    // process.windowsStore, read in preload.ts). The Store installs updates
    // itself, so PlayCatalog hides the "new version, download it" banner.
    // Absent in desktop builds older than this field.
    windowsStore?: boolean;
    // Where the editor's Preview pane loads the player from: the desktop app's
    // player-only port, as http://localhost:<port>/player/, so the game is on
    // another site from the editor and can't reach window.electronApp (see
    // ElectronApp's static-server.ts). Absent in desktop builds older than the
    // pane, which keep the Preview window.
    previewPlayerUrl?: string;
    // Fired when a Preview window this editor opened closes, with the handoff
    // token in its URL — see ElectronApp's main.ts and editor-store.ts. Absent
    // in desktop builds older than per-window Preview links.
    onPreviewWindowClosed?(callback: (handoff: string) => void): () => void;
}

declare global {
    interface Window {
        electronApp?: ElectronApi;
    }
}
