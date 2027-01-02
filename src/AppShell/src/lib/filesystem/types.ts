import type { DiskState } from "./disk-state";

export interface AssetInfo {
    key: string;
    // Byte size, when the adapter can get it without reading the file (the Publish dialog's summary).
    size?: number;
    // When the file last changed (ms since 1970), when the adapter can get it without reading the
    // file. With size, it tells refreshAssets that a file changed outside the app (issue #3470). A
    // copy that keeps both (cp -p, rsync -t, unzipping) isn't noticed until the game is reopened:
    // telling would mean reading every file each time the editor gets the focus.
    modified?: number;
}

export interface SaveAsResult {
    filename: string;
    // The file was saved as a copy, and the editor carries on editing the game where it was. File
    // System Access can't give the folder of a file picked outside the game's own folder, so the
    // editor can neither follow it there nor copy the game's other files to it.
    copyOnly?: boolean;
    // Files that weren't copied because the new folder already had a different file of that name.
    notCarried?: string[];
    // Files that couldn't be written to the new folder.
    notCopied?: string[];
}

export interface FileAdapter {
    readonly filename: string;
    readonly canSaveAs: boolean;
    saveFile(data: Uint8Array | string): Promise<void>;
    // Returns what was saved, or null if the user cancelled. listCarryFiles gives the files next to
    // the game that it uses (its assets and Included Libraries): an adapter over a real folder
    // copies them along when the game is saved into a different folder, so the game still finds
    // them. A callback, so it's only listed once a new folder has been picked: in the browser, the
    // file picker has to open while the click that asked for it still counts.
    saveFileAs(data: Uint8Array | string, listCarryFiles?: () => Promise<string[]>): Promise<SaveAsResult | null>;
    putAsset(key: string, data: Blob): Promise<void>;
    getAsset(key: string): Promise<Blob | null>;
    listAssets(): Promise<AssetInfo[]>;
    // The real folder listAssets() scans, for adapters over an arbitrary user folder — every
    // file in it gets published, so the Publish dialog names it. Unset for storage that only
    // ever holds this game's own uploaded assets (OPFS drafts, server).
    readonly assetFolderName?: string;
    deleteAsset(key: string): Promise<void>;
    // Every .aslx sibling of this game's own main file — i.e. every candidate Included Library
    // editor-store.ts's preloadAdjacentLibraryAssets needs to stage via AddAdjacentFile before a
    // (re)load can resolve <include ref="..."/> elements. Deliberately separate from
    // listAssets(): adapters over a real, arbitrary folder (BrowserFileAdapter, ElectronFileAdapter)
    // must hide .aslx there so an unrelated game sharing that folder never shows up as a
    // deletable "asset" of this one — but that same filtering, if reused for library discovery,
    // silently breaks loading any game with a custom Included Library (it did, for both — see
    // git history). Optional: adapters whose listAssets() already surfaces every .aslx
    // unfiltered (LocalDraftAdapter) don't need their own implementation —
    // preloadAdjacentLibraryAssets() falls back to filtering listAssets() itself when absent.
    listLibraryCandidates?(): Promise<string[]>;
    // Only implemented by adapters keyed by GameId (LocalDraftAdapter) — moves
    // storage to a new key when the game's gameid field changes mid-edit.
    rekey?(newGameId: string): Promise<void>;
    // Re-reads this adapter's own current file from its backing store, for an
    // in-place reload (e.g. after adding an Included Library — see
    // LibraryReloadBanner.svelte) that re-runs WASM Initialise() without a full
    // browser navigation. Every adapter already holds what it needs to do this
    // with no user interaction (no picker/dialog), so it's always implemented.
    reload(): Promise<Uint8Array>;
    // Compares the game file with what this adapter last read or wrote, so the editor can
    // refuse to save over a change made outside it (editor-store.ts's doPersist): by another program
    // for a real folder (BrowserFileAdapter, ElectronFileAdapter), or by the editor in another tab
    // for a local draft (LocalDraftAdapter).
    checkDisk?(): Promise<DiskState>;
    // Runs fn while nothing else writes the game file, so doPersist's disk check and its save
    // happen as one step. Only LocalDraftAdapter has it: another tab can save the same draft.
    writeLock?<T>(fn: () => Promise<T>): Promise<T>;
}

export interface LoadedFile {
    bytes: Uint8Array;
    adapter: FileAdapter;
}

// Real on-disk folders (BrowserFileAdapter, ElectronFileAdapter) can pick up
// Finder-generated sidecar files that were never game assets — filter these
// out of listAssets() wherever a real directory is being scanned, same as
// local-adapter.ts already does for zip imports (isMacZipJunk).
export function isJunkAssetName(name: string): boolean {
    return name === ".DS_Store" || name.startsWith("._");
}

// Included Library files are their own standalone .aslx with a <library> root
// (no <asl>/<game> wrapper) — see GameLoader's own "not a library"/"must begin
// with an ASL element" checks (src/Engine/GameLoader/ElementLoaders.cs,
// GameLoader.cs). Not directly openable/playable as a game, so callers building
// a "pick which file to open" list can use this to hide them. A plain regex
// for the first element tag is enough here — no need for a full XML parse just
// to read one tag name.
export function isLibraryAslxContent(text: string): boolean {
    return text.match(/<([a-zA-Z][\w:-]*)/)?.[1] === "library";
}

// Included Library filenames are normally .aslx, but Quest 5's desktop editor also accepted
// .xml for them (its docs mentioned it too) — kept here so libraries authored back then still
// upload/import/watch/edit correctly. Never applies to a game's own main file, which is always
// .aslx regardless.
export function isLibraryFilename(name: string): boolean {
    const lower = name.toLowerCase();
    return lower.endsWith(".aslx") || lower.endsWith(".xml");
}
