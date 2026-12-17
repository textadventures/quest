import { ipcMain } from "electron";
import { readPreviewTarget, writePreviewTarget, type PreviewTarget } from "../preview-target-store";

// Backs window.electronApp.previewTarget in preload.ts — see preview-target-store.ts for why
// this can't just be AppShell's own localStorage-based persistence.
export function registerPreviewTargetHandlers(): void {
    ipcMain.handle("previewTarget:get", async () => readPreviewTarget());
    ipcMain.handle("previewTarget:set", async (_event, target: PreviewTarget) => writePreviewTarget(target));
}
