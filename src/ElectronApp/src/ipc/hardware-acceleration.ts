import { ipcMain } from "electron";
import { getHardwareAcceleration, setHardwareAccelerationEnabled } from "../hardware-acceleration-store";

// Backs window.electronApp.hardwareAcceleration in preload.ts — see
// hardware-acceleration-store.ts.
export function registerHardwareAccelerationHandlers(): void {
    ipcMain.handle("hardwareAcceleration:get", () => getHardwareAcceleration());
    ipcMain.handle("hardwareAcceleration:set", async (_event, enabled: unknown) => {
        await setHardwareAccelerationEnabled(enabled);
        return getHardwareAcceleration();
    });
}
