import { app } from "electron";
import { readFileSync, promises as fs } from "node:fs";
import path from "node:path";

// Whether the desktop app uses the GPU. Some older machines and Linux drivers
// draw the window wrongly with it on, and Chromium's --disable-gpu fixes them,
// so Settings has a switch for it. app.disableHardwareAcceleration() only
// works before the app is ready, so this file is read synchronously at
// startup (applyHardwareAccelerationPreference, called at the top of main.ts)
// and a change takes effect on the next launch.
//
// --disable-hardware-acceleration on the command line turns it off too,
// whatever the setting says. That switch is VS Code's, not Chromium's, but
// it's the one people find when they search for this, and it gives someone
// whose window is too broken to reach Settings a way in.
let disabled = false;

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
    if (disabled || app.commandLine.hasSwitch("disable-hardware-acceleration")) {
        app.disableHardwareAcceleration();
    }
}

// The saved setting, not what this run is using: after a change, Settings
// should show what the next launch will do.
export function getHardwareAccelerationEnabled(): boolean {
    return !disabled;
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
