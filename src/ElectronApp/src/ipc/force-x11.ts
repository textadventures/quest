import { ipcMain } from "electron";
import { getForceX11, setForceX11 } from "../force-x11-store";

// Backs window.electronApp.forceX11 in preload.ts — see force-x11-store.ts.
export function registerForceX11Handlers(): void {
    ipcMain.handle("forceX11:get", () => getForceX11());
    ipcMain.handle("forceX11:set", async (_event, value: unknown) => {
        await setForceX11(value);
        return getForceX11();
    });
}
