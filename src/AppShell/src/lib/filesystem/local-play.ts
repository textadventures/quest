import { loadElectronFile, openElectronPlayFile, listRecentGames } from "./electron-adapter";
import { resolveAndCacheCover } from "../local-cover";

// The channel the browser build's Play tab hands a picked game to its player tab over
// (PlayCatalog.svelte's handleBrowserStart, #3352). Every player tab is on the same origin as
// the Play tab, and a BroadcastChannel reaches every page of an origin, so a fixed name would let
// a game in another tab answer the new tab's 'ready' with a game of its own, or send 'ready'
// itself and be handed this game. The token is random and goes only into the new tab's URL
// (?handoff=), so no other tab can find the channel. wasm-player.js's `source=local` branch
// names it the same way. The desktop app doesn't use a channel: see playElectronFile.
export function localPlayChannelName(handoff: string): string {
    return `quest-play-local:${handoff}`;
}

// Loads dirPath/filename (which records it in Recently Played, and throws FileNotFoundError if
// it has gone) and opens a dedicated Electron player window for it (see ipc/player.ts's
// player:openWindow). Main hands that window the game and the files beside it itself
// (ipc/local-game.ts, #3368), so the window keeps them whatever happens to this page: closing or
// reloading the editor used to cut an open game off from its pictures, sounds and scripts. Throws
// on failure — the caller (PlayCatalog.svelte, or +layout.svelte's toast) owns its own
// busy/error UI around this call.
export async function playElectronFile(dirPath: string, filename: string, onPlayed?: () => void): Promise<void> {
    await loadElectronFile(dirPath, filename, "play");
    onPlayed?.();

    void resolveCoverIfNeeded(dirPath, filename);

    const opened = await window.electronApp!.player.openWindow({ local: { dirPath, filename } });
    if (!opened) throw new Error("Couldn't open the player window.");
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
