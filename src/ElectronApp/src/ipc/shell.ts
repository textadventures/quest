import { ipcMain, shell } from "electron";
import { isSafeExternalUrl } from "../external-url";

// Backs window.electronApp.shell in preload.ts.
export function registerShellHandlers(): void {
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
