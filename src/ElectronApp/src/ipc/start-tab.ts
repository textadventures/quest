import { ipcMain } from "electron";
import { getStartTab, setStartTab } from "../start-tab-store";

// Backs window.electronApp.startTab in preload.ts — see start-tab-store.ts.
export function registerStartTabHandlers(): void {
    ipcMain.handle("startTab:get", () => getStartTab());
    ipcMain.handle("startTab:set", async (_event, tab: unknown) => setStartTab(tab));
}
