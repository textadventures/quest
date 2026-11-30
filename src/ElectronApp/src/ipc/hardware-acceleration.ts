import { ipcMain } from "electron";
import { getHardwareAcceleration, setHardwareAccelerationEnabled } from "../hardware-acceleration-store";

// Backs window.electronApp.hardwareAcceleration in preload.ts — see
// hardware-acceleration-store.ts. relaunch is main.ts's, since it has to work
// with the editor window's unsaved-changes check.
export function registerHardwareAccelerationHandlers(relaunch: () => void): void {
    ipcMain.handle("hardwareAcceleration:get", () => getHardwareAcceleration());
    ipcMain.handle("hardwareAcceleration:set", async (_event, enabled: unknown) => {
        await setHardwareAccelerationEnabled(enabled);
        return getHardwareAcceleration();
    });
    ipcMain.handle("hardwareAcceleration:relaunch", () => relaunch());
}
