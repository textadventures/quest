import { ipcMain } from "electron";

// Backs window.electronApp.relaunch in preload.ts: Settings' "Restart now",
// after a setting that only applies at launch changes. relaunch is main.ts's,
// since it has to work with the editor window's unsaved-changes check.
export function registerRelaunchHandler(relaunch: () => void): void {
    ipcMain.handle("app:relaunch", () => relaunch());
}
