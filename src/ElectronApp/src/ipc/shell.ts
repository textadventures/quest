import { ipcMain, session, shell } from "electron";
import { isSafeExternalUrl } from "../external-url";
import { openGameLink } from "./external-links";

// Backs window.electronApp.shell in preload.ts.
export function registerShellHandlers(): void {
    // A page that navigates to a scheme Chromium can't load itself (an
    // iframe src, a link click or location.href set to vscode:, smb:,
    // mailto: and so on) asks for the "openExternal" permission, and with no
    // handler Electron grants it and the OS opens the URL. Game JavaScript
    // runs in the player windows, so deny it here and open only safe URLs,
    // the same as the window.open handlers. Every other permission keeps
    // Electron's default of granting it. All windows use the default session.
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
        if (permission === "openExternal") {
            callback(false);
            const url = "externalURL" in details ? details.externalURL : undefined;
            // Only for a click in the window, or now and then (external-links.ts, #3379).
            if (webContents) openGameLink(webContents, url);
            else if (isSafeExternalUrl(url)) void shell.openExternal(url);
            return;
        }
        callback(true);
    });

    // Only web and mail links, as a backstop: the callers pass https links
    // today, but this must not become a way to launch any file or scheme
    // handler (see external-url.ts).
    ipcMain.handle("shell:openExternal", async (_event, url: unknown) => {
        if (!isSafeExternalUrl(url)) throw new Error("Only http, https and mailto links can be opened");
        await shell.openExternal(url);
    });

    // Reveals a file in Finder/Explorer/the platform file manager — used by
    // the /open page's Recent list. showItemInFolder is synchronous in
    // Electron's API; wrapped in handle() only for a consistent invoke-based
    // call shape with the rest of this namespace.
    ipcMain.handle("shell:showItemInFolder", (_event, fullPath: string) => {
        shell.showItemInFolder(fullPath);
    });
}
