import { ipcMain } from "electron";
import { FileWatcher } from "../file-watcher";

// Backs window.electronApp.fileWatch in preload.ts — lets the renderer flag
// when the currently-open game file (or one of its included-library .aslx
// siblings) was modified by something other than this app, e.g. an external
// text editor. Renderer-driven, not adapter-driven: electron-adapter.ts calls
// watch() every time it loads/saves/reloads a file, which both arms the
// watch and re-baselines it so the app's own writes never self-trigger.
// Single active watch at a time, matching ElectronApp's single-editor-window
// model — a new watch() call always supersedes whatever was watched before.
export function registerFileWatchHandlers(onChanged: (filenames: string[]) => void): void {
    const watcher = new FileWatcher(onChanged);
    ipcMain.handle("fileWatch:watch", (_event, dirPath: string, filenames: string[]) => watcher.watch(dirPath, filenames));
    ipcMain.handle("fileWatch:unwatch", () => watcher.stop());
}
