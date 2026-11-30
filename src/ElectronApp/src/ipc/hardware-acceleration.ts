import { ipcMain } from "electron";
import { getHardwareAccelerationEnabled, setHardwareAccelerationEnabled } from "../hardware-acceleration-store";

// Backs window.electronApp.hardwareAcceleration in preload.ts — see
// hardware-acceleration-store.ts.
export function registerHardwareAccelerationHandlers(): void {
    ipcMain.handle("hardwareAcceleration:get", () => getHardwareAccelerationEnabled());
    ipcMain.handle("hardwareAcceleration:set", async (_event, enabled: unknown) => setHardwareAccelerationEnabled(enabled));
}
