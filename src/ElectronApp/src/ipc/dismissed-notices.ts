import { ipcMain } from "electron";
import { addDismissedNotice, readDismissedNotices } from "../dismissed-notices-store";

// Backs window.electronApp.dismissedNotices in preload.ts — see
// dismissed-notices-store.ts for why this can't just be localStorage.
export function registerDismissedNoticesHandlers(): void {
    ipcMain.handle("dismissedNotices:get", async () => readDismissedNotices());
    ipcMain.handle("dismissedNotices:add", async (_event, id: string) => addDismissedNotice(id));
}
