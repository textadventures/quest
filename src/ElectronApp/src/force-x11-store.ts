import { app } from "electron";
import { readFileSync, promises as fs } from "node:fs";
import path from "node:path";

// Whether the desktop app runs under X11 (through XWayland) instead of
// Wayland, on a Linux Wayland desktop. Electron uses Wayland there by
// default, and some compositors and drivers draw the window wrongly with it;
// --ozone-platform=x11 fixes those without turning the GPU off, as
// hardware-acceleration-store.ts's switch does.
//
// Unlike that switch, this can't be applied from here: Electron picks the
// display platform from the command line before the main script runs, so
// app.commandLine.appendSwitch("ozone-platform", ...) would come too late. So
// at startup applyForceX11Preference relaunches the app with the flag added,
// before anything else has happened, and the relaunched copy, seeing the
// flag, carries on. Someone who passes --ozone-platform themselves keeps
// what they asked for.
//
// The flag we add is marked with FORCED_ENV, so relaunchArgs can take it off
// again when Settings restarts the app after the switch is turned off.
const FORCED_ENV = "QUEST_VIVA_FORCED_X11";
const FLAG = "--ozone-platform=x11";

let forced = false;
// What the saved setting was when this run started, to tell whether a change
// still needs a restart.
let forcedAtLaunch = false;

function storePath(): string {
    return path.join(app.getPath("userData"), "force-x11.json");
}

// Missing file (first run) or corrupt JSON leaves it off.
function readForced(): boolean {
    try {
        const parsed = JSON.parse(readFileSync(storePath(), "utf-8")) as unknown;
        return typeof parsed === "object" && parsed !== null && (parsed as { forced?: unknown }).forced === true;
    } catch {
        return false;
    }
}

// Only a Wayland session gives the switch anything to do, and only one with
// XWayland running (DISPLAY set) can start the app under X11 at all: without
// it, the relaunched app would fail to open a window.
function available(): boolean {
    return process.platform === "linux"
        && (!!process.env.WAYLAND_DISPLAY || process.env.XDG_SESSION_TYPE === "wayland")
        && !!process.env.DISPLAY;
}

// An AppImage runs from a mount that goes away once the app quits, so
// relaunch the AppImage file itself rather than the binary inside it.
function relaunchExecPath(): string {
    return process.env.APPIMAGE || process.execPath;
}

// The arguments to start this app again with, for app.relaunch: this run's
// own, less the --ozone-platform=x11 we added, if we added it and the switch
// is now off. The new run adds it again itself if the switch is on.
export function relaunchOptions(): { execPath: string; args: string[] } {
    let args = process.argv.slice(1);
    if (process.env[FORCED_ENV] && !forced) {
        args = args.filter((arg) => arg !== FLAG);
        delete process.env[FORCED_ENV];
    }
    return { execPath: relaunchExecPath(), args };
}

// Called at the top of main.ts. When it relaunches, app.exit ends this process
// on the spot (the app isn't ready yet, so there's nothing to shut down) and
// never returns.
export function applyForceX11Preference(): void {
    forced = readForced();
    forcedAtLaunch = forced;
    // process.argv, not app.commandLine: on Linux, Chromium writes the
    // platform it picked back into app.commandLine as --ozone-platform=wayland,
    // so hasSwitch is always true there.
    if (!forced || !available() || process.argv.some((arg) => arg.startsWith("--ozone-platform="))) return;
    process.env[FORCED_ENV] = "1";
    app.relaunch({ execPath: relaunchExecPath(), args: [...process.argv.slice(1), FLAG] });
    app.exit(0);
}

// forced is the saved setting, not what this run is using: after a change,
// Settings should show what the next launch will do.
export interface ForceX11State {
    available: boolean;
    forced: boolean;
    restartNeeded: boolean;
}

export function getForceX11(): ForceX11State {
    return { available: available(), forced, restartNeeded: forced !== forcedAtLaunch };
}

// Same atomic tmp-file + rename as theme-store.ts's writeTheme.
export async function setForceX11(value: unknown): Promise<void> {
    if (typeof value !== "boolean") return;
    forced = value;
    const finalPath = storePath();
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, JSON.stringify({ forced }));
    await fs.rename(tmpPath, finalPath);
}
