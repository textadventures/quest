// What the editor knows about a local draft's backups, kept apart from local-adapter.ts so that
// test/backup-info.test.mjs can run it without a browser.

// Firefox can be set to delete every site's data when it closes ("Delete cookies and site data
// when Firefox is closed"), and does so even for a site it has agreed to keep the storage of:
// navigator.storage.persist() resolves true, and the draft is gone after the next restart all
// the same. Nothing a page can read tells that setting apart from the default one, so in Firefox
// a persisted() of true doesn't earn the longer wait between reminders.
export function persistenceSurvivesRestart(userAgent = typeof navigator !== "undefined" ? navigator.userAgent : ""): boolean {
    return !/firefox\//i.test(userAgent);
}

// Whether the draft has changes that no backup has.
export function draftNeedsBackup(draft: { lastModified: number; lastBackupAt?: number }): boolean {
    return draft.lastBackupAt == null || draft.lastModified > draft.lastBackupAt;
}

// A backup's file name: the game's name with the local date and time, so that backups taken on
// different days don't all download as "MyGame.zip", "MyGame (1).zip" and so on, and the newest
// one is easy to find. Colons aren't allowed in Windows file names, so the time is 14-30.
export function backupZipName(filename: string, date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
    return `${filename.replace(/\.aslx$/i, "")} ${stamp}.zip`;
}
