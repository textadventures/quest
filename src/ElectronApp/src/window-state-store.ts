import { app, screen, type BrowserWindow, type Rectangle } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

// Remembers each kind of window's last size, position and maximized state, so
// the app reopens the way it was left (issue #3018). "player" covers every
// game window (Play-flow windows from ipc/player.ts and the editor's Preview
// popup): they share one remembered state, set by whichever one last changed.
//
// Kept in memory once loaded, because BrowserWindow options are needed
// synchronously when a window is created; loadWindowStates() runs once in
// app.whenReady before the first window. Persisted to a userData file for the
// same reason as theme-store.ts.
export type WindowKind = "editor" | "player";

interface WindowState {
    x: number;
    y: number;
    width: number;
    height: number;
    maximized: boolean;
}

let states: Partial<Record<WindowKind, WindowState>> = {};

// Windows of each kind currently open, so a second player window doesn't open
// exactly on top of the first (see windowBoundsFor).
const openWindows: Record<WindowKind, Set<BrowserWindow>> = { editor: new Set(), player: new Set() };

function storePath(): string {
    return path.join(app.getPath("userData"), "window-state.json");
}

function isWindowState(value: unknown): value is WindowState {
    if (typeof value !== "object" || value === null) return false;
    const v = value as Record<string, unknown>;
    return ["x", "y", "width", "height"].every((k) => typeof v[k] === "number" && Number.isFinite(v[k]))
        && typeof v.maximized === "boolean";
}

// Missing file (first run) or corrupt JSON just means default sizes.
export async function loadWindowStates(): Promise<void> {
    try {
        const parsed = JSON.parse(await fs.readFile(storePath(), "utf-8")) as unknown;
        if (typeof parsed !== "object" || parsed === null) return;
        const loaded: Partial<Record<WindowKind, WindowState>> = {};
        for (const kind of ["editor", "player"] as const) {
            const state = (parsed as Record<string, unknown>)[kind];
            if (isWindowState(state)) loaded[kind] = state;
        }
        states = loaded;
    } catch {
        // Keep the defaults.
    }
}

let writeQueue: Promise<void> = Promise.resolve();

// Same atomic tmp-file + rename as theme-store.ts's writeTheme, serialized so
// two overlapping writes can't land out of order.
function persist(): void {
    const snapshot = JSON.stringify(states);
    writeQueue = writeQueue.then(async () => {
        const finalPath = storePath();
        const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
        try {
            await fs.writeFile(tmpPath, snapshot);
            await fs.rename(tmpPath, finalPath);
        } catch {
            // Losing it only means the next window opens at the default size.
        }
    });
}

// How much of the window must still be on some display for its saved
// position to be used — enough to grab the title bar. A window saved on a
// monitor that's since been unplugged falls back to being centred.
const MIN_VISIBLE = 64;

function isVisibleOnSomeDisplay(bounds: Rectangle): boolean {
    return screen.getAllDisplays().some(({ workArea }) => {
        const w = Math.min(bounds.x + bounds.width, workArea.x + workArea.width) - Math.max(bounds.x, workArea.x);
        const h = Math.min(bounds.y + bounds.height, workArea.y + workArea.height) - Math.max(bounds.y, workArea.y);
        return w >= MIN_VISIBLE && h >= MIN_VISIBLE;
    });
}

// BrowserWindow size/position options for a new window of this kind. Without a
// saved state, or with one that's now off-screen, the default size is used
// and Electron centres it.
export function windowBoundsFor(kind: WindowKind, defaults: { width: number; height: number }): Partial<Rectangle> {
    const saved = states[kind];
    if (!saved) return { ...defaults };
    const { workAreaSize } = screen.getPrimaryDisplay();
    const size = {
        width: Math.min(saved.width, workAreaSize.width),
        height: Math.min(saved.height, workAreaSize.height),
    };
    // Another window of this kind is already open: let it centre rather than
    // stack precisely on top of the existing one.
    if (openWindows[kind].size > 0) return size;
    return isVisibleOnSomeDisplay(saved) ? { x: saved.x, y: saved.y, width: saved.width, height: saved.height } : size;
}

const SAVE_DELAY_MS = 500;

// Restores the saved maximized state on a just-created window and records its
// size, position and maximized state as they change. Fullscreen isn't
// remembered: a window that was fullscreen reopens at its normal size.
export function trackWindowState(win: BrowserWindow, kind: WindowKind): void {
    openWindows[kind].add(win);
    if (states[kind]?.maximized) win.maximize();

    let timer: ReturnType<typeof setTimeout> | undefined;
    const capture = () => {
        if (win.isDestroyed() || win.isFullScreen() || win.isMinimized()) return;
        // getNormalBounds is the restored size, so a maximized window still
        // remembers the size to go back to when it's unmaximized.
        states[kind] = { ...win.getNormalBounds(), maximized: win.isMaximized() };
        persist();
    };
    const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(capture, SAVE_DELAY_MS);
    };
    win.on("resize", schedule);
    win.on("move", schedule);
    win.on("maximize", schedule);
    win.on("unmaximize", schedule);
    win.on("close", () => {
        clearTimeout(timer);
        capture();
    });
    win.on("closed", () => {
        clearTimeout(timer);
        openWindows[kind].delete(win);
    });
}
