import { writable } from "svelte/store";
import { persistenceSurvivesRestart } from "./filesystem/local-adapter";
import { localStorageOrNull } from "./web-storage";

const STORAGE_KEY = "questviva-warn-close-without-backup";

function readStored(): boolean {
    const fallback = !persistenceSurvivesRestart();
    const storage = localStorageOrNull();
    if (!storage) return fallback;
    try {
        const stored = storage.getItem(STORAGE_KEY);
        return stored === null ? fallback : stored === "true";
    } catch {
        return fallback;
    }
}

// Whether the editor warns before its tab closes while a local draft has changes that no backup
// has (needsBackup in editor-store.ts). The browser shows its own "Leave site?" question, with
// wording a page can't change. Browser only: Electron saves to real files, not local drafts.
//
// On by default in Firefox, off elsewhere. Firefox can be set to delete every site's data when it
// closes, which no page can detect (see persistenceSurvivesRestart), and that takes this setting
// with it too: so for the people it matters most to, it must already be on when nothing is saved.
// Someone who keeps their data in Firefox and doesn't want the question can turn it off once.
export const warnBeforeCloseWithoutBackup = writable<boolean>(readStored());

export function setWarnBeforeCloseWithoutBackup(value: boolean): void {
    warnBeforeCloseWithoutBackup.set(value);
    const storage = localStorageOrNull();
    if (!storage) return;
    try {
        storage.setItem(STORAGE_KEY, String(value));
    } catch {
        // Storage can be unavailable (private browsing, quota): the setting then lasts this visit.
    }
}
