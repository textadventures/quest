import { loadElectronFile, openElectronPlayFile, listRecentGames } from "./electron-adapter";
import type { FileAdapter } from "./types";
import { withGuessedMimeType } from "./mime";
import { resolveAndCacheCover } from "../local-cover";

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
    });
}

// An unpublished .aslx on disk can contain <include ref="custom.aslx"/> for a custom Included
// Library, whose content lives in a sibling file rather than the game bytes themselves — same
// situation editor-store.ts's preloadAdjacentLibraryAssets resolves for the editor. The player
// window here runs as its own separate WASM module with no filesystem access, so those bytes
// have to be resolved here and handed over alongside the game bytes (see WorldModel.GetLibraryStream).
async function resolveAdjacentLibraryFiles(adapter: FileAdapter): Promise<Record<string, Uint8Array>> {
    const candidates = adapter.listLibraryCandidates
        ? await adapter.listLibraryCandidates()
        : [];
    const files: Record<string, Uint8Array> = {};
    for (const key of candidates) {
        const blob = await adapter.getAsset(key);
        if (!blob) continue;
        files[key] = new Uint8Array(await blob.arrayBuffer());
    }
    return files;
}

// The channel a local game is handed to its player window over (#3352). Every player window
// is on the same origin as this page, and a BroadcastChannel reaches every page of an origin,
// so a fixed name would let a game in another player window answer the new window's 'ready'
// with a game of its own, or send 'ready' itself and be handed this game and any file beside
// it. The token is random and goes only into the new window's URL (?handoff=), so no other
// window can find the channel. wasm-player.js's `source=local` branch names it the same way.
export function localPlayChannelName(handoff: string): string {
    return `quest-play-local:${handoff}`;
}

// A new handoff token: 128 random bits as hex. getRandomValues rather than randomUUID, which
// only exists in a secure context, and a self-hosted player may be served over plain http.
export function newHandoffToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// One channel per launch, keyed by its handoff token, each answering its own window's resource
// requests for as long as that window is open: opening another game, or leaving the Play tab,
// leaves it open. Main says when the window closes (player:windowClosed), and only then is the
// channel closed and the game's bytes let go. Shared by every call site (PlayCatalog.svelte's
// toolbar click, Recently Played replay or file-association effect, or +layout.svelte's
// file-association open from outside the Play tab), and kept in this module rather than a
// component so that no component's unmount closes them.
const playChannels = new Map<string, BroadcastChannel>();
let listeningForClosedWindows = false;

function closePlayChannel(handoff: string): void {
    playChannels.get(handoff)?.close();
    playChannels.delete(handoff);
}

function listenForClosedWindows(): void {
    if (listeningForClosedWindows) return;
    listeningForClosedWindows = true;
    window.electronApp!.player.onWindowClosed(closePlayChannel);
}

// Loads dirPath/filename's bytes, opens a dedicated Electron player window (see
// ipc/player.ts's player:openWindow), and answers that window's game/resource-request
// handoff over BroadcastChannel(localPlayChannelName(token)) for as long as it stays open. Throws
// on failure — the caller (PlayCatalog.svelte, or +layout.svelte's toast) owns its own
// busy/error UI around this call.
export async function playElectronFile(dirPath: string, filename: string, onPlayed?: () => void): Promise<void> {
    const { bytes, adapter } = await loadElectronFile(dirPath, filename, "play");
    onPlayed?.();

    void resolveCoverIfNeeded(dirPath, filename);

    listenForClosedWindows();
    const handoff = newHandoffToken();
    const bc = new BroadcastChannel(localPlayChannelName(handoff));
    playChannels.set(handoff, bc);
    // The window may close while an answer is being read from disk, which closes the channel:
    // then there's no one to answer, and posting to a closed channel throws.
    const answer = (message: unknown) => {
        if (playChannels.get(handoff) === bc) bc.postMessage(message);
    };
    bc.onmessage = async ({ data }) => {
        if (data.type === "ready") {
            const adjacentFiles = await resolveAdjacentLibraryFiles(adapter);
            answer({ type: "game", bytes, filename, adjacentFiles });
        } else if (data.type === "resource-request") {
            const blob = await adapter.getAsset(data.name);
            if (blob) {
                const dataUrl = await blobToDataUrl(withGuessedMimeType(blob, data.name));
                answer({ type: "resource-response", id: data.id, dataUrl });
            } else {
                // Not there: say so, so the player goes on now rather than when its wait runs out.
                answer({ type: "resource-response", id: data.id, dataUrl: null });
            }
        }
    };

    const opened = await window.electronApp!.player.openWindow({ handoff });
    if (!opened) {
        closePlayChannel(handoff);
        throw new Error("Couldn't open the player window.");
    }
}

// Fire-and-forget, deliberately not awaited by playElectronFile — cover resolution boots the
// full engine just to read one field (see local-cover.ts), which must never delay the player
// window opening. Runs in this (the main AppShell) renderer, a separate OS process from the
// player window it just opened, so it can't make that window janky either. Skipped when this
// file's cover is already cached — addRecentGame's carry-forward (see recent-games.ts) means
// replaying an already-resolved game leaves its coverDataUrl untouched, so this only ever does
// real work the first time a given local file is played.
async function resolveCoverIfNeeded(dirPath: string, filename: string): Promise<void> {
    const recents = await listRecentGames("play");
    const entry = recents.find((g) => g.dirPath === dirPath && g.filename === filename);
    if (entry && entry.coverDataUrl === undefined) {
        await resolveAndCacheCover(dirPath, filename);
    }
}

// Returns false only when the user cancelled the native file picker — a real failure (e.g.
// playElectronFile's "couldn't open the player window") throws instead, so callers can
// tell "user backed out" apart from "something went wrong".
export async function pickAndPlayElectronFile(onPlayed?: () => void): Promise<boolean> {
    const picked = await openElectronPlayFile();
    if (!picked) return false;
    await playElectronFile(picked.dirPath, picked.filename, onPlayed);
    return true;
}
