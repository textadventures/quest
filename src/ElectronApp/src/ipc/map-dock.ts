import { ipcMain } from "electron";
import { readMapDock, writeMapDock, type MapDock } from "../map-dock-store";

// Backs window.electronApp.mapDock in preload.ts — see map-dock-store.ts for why this can't
// just be AppShell's own localStorage-based persistence.
export function registerMapDockHandlers(): void {
    ipcMain.handle("mapDock:get", async () => readMapDock());
    ipcMain.handle("mapDock:set", async (_event, dock: MapDock) => writeMapDock(dock));
}
