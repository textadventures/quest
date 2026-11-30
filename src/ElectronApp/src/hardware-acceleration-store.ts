import { app } from "electron";
import { readFileSync, promises as fs } from "node:fs";
import path from "node:path";

// Whether the desktop app uses the GPU. Some older machines and Linux drivers
// draw the window wrongly with it on, and Chromium's --disable-gpu fixes them,
// so Settings has a switch for it. app.disableHardwareAcceleration() only
// works before the app is ready, so this file is read synchronously at
// startup (applyHardwareAccelerationPreference, called at the top of main.ts)
// and a change takes effect on the next launch: Settings then offers to
// restart (relaunchForHardwareAcceleration in main.ts).
//
// --disable-hardware-acceleration on the command line turns it off too,
// whatever the setting says. That switch is VS Code's, not Chromium's, but
// it's the one people find when they search for this, and it gives someone
// whose window is too broken to reach Settings a way in.
let disabled = false;
// What the saved setting was when this run started, to tell whether a change
// still needs a restart.
let disabledAtLaunch = false;

function storePath(): string {
    return path.join(app.getPath("userData"), "hardware-acceleration.json");
}

// Missing file (first run) or corrupt JSON leaves it on.
function readDisabled(): boolean {
    try {
        const parsed = JSON.parse(readFileSync(storePath(), "utf-8")) as unknown;
        return typeof parsed === "object" && parsed !== null && (parsed as { disabled?: unknown }).disabled === true;
    } catch {
        return false;
    }
}

export function applyHardwareAccelerationPreference(): void {
    disabled = readDisabled();
    disabledAtLaunch = disabled;
    if (disabled || app.commandLine.hasSwitch("disable-hardware-acceleration")) {
        app.disableHardwareAcceleration();
    }
}

// enabled is the saved setting, not what this run is using: after a change,
// Settings should show what the next launch will do. restartNeeded compares
// it with the setting this run started with, not with whether the GPU is in
// use, since a restart wouldn't undo --disable-hardware-acceleration.
export interface HardwareAccelerationState {
    enabled: boolean;
    restartNeeded: boolean;
}

export function getHardwareAcceleration(): HardwareAccelerationState {
    return { enabled: !disabled, restartNeeded: disabled !== disabledAtLaunch };
}

// Same atomic tmp-file + rename as theme-store.ts's writeTheme.
export async function setHardwareAccelerationEnabled(enabled: unknown): Promise<void> {
    if (typeof enabled !== "boolean") return;
    disabled = !enabled;
    const finalPath = storePath();
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, JSON.stringify({ disabled }));
    await fs.rename(tmpPath, finalPath);
}
