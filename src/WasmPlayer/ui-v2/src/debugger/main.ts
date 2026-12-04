// debugger.js: the Debugger (debugger.ts), which wasm-player.js loads the first time its dialog
// opens. The editor imports debugger.ts itself (AppShell's src/lib/debugger.ts).

import { create } from './debugger';

declare global {
    interface Window {
        QuestDebugger?: { create: typeof create };
    }
}

window.QuestDebugger = { create };
