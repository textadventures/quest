import { ipcMain } from "electron";
import { readPaneSizes, writePaneSize } from "../pane-sizes-store";

// Backs window.electronApp.paneSizes in preload.ts — see pane-sizes-store.ts for why this can't
// just be AppShell's own localStorage-based persistence.
export function registerPaneSizesHandlers(): void {
    ipcMain.handle("paneSizes:get", async () => readPaneSizes());
    ipcMain.handle("paneSizes:set", async (_event, name: unknown, value: unknown) => writePaneSize(name, value));
}
