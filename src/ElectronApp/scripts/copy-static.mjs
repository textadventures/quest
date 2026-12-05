#!/usr/bin/env node
// Assembles the three static directories main.ts serves (editor/, AppBundle/,
// player/) — the same layout .github/workflows/deploy-play.yml produces for
// play.questviva.com, just copied locally instead of deployed behind nginx.
//
// Prerequisites (build these first):
//   dotnet build -c Debug src/WasmEditor        (Release: dotnet publish -c Release)
//   dotnet build -c Debug src/WasmPlayer        (Release: dotnet publish -c Release)
//   npm run build   (in src/AppShell)
//
// WASM_CONFIG follows the same convention as src/AppShell/vite.config.ts —
// defaults to Debug (fast untrimmed build) for local iteration; set
// WASM_CONFIG=Release to bundle the trimmed Release publish that ships instead.
// Release needs `publish`: a plain `dotnet build -c Release` never trims.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { allowStale, checkBundle, describeProblems } from "../../../tools/build-freshness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const wasmConfig = process.env.WASM_CONFIG === "Release" ? "Release" : "Debug";

const sources = {
    editor: path.join(repoRoot, "src/AppShell/build"),
    AppBundle: path.join(repoRoot, `src/WasmEditor/bin/${wasmConfig}/net11.0/browser-wasm/AppBundle`),
    player: path.join(repoRoot, `src/WasmPlayer/bin/${wasmConfig}/net11.0/browser-wasm/AppBundle`),
};

const destRoot = path.join(__dirname, "../resources/app-static");

for (const [name, src] of Object.entries(sources)) {
    if (!fs.existsSync(src)) {
        console.error(`Missing build output for "${name}": ${src}`);
        console.error("Build it first (see docs/electron-desktop-app.md) before running npm run build here.");
        process.exit(1);
    }
}

// Copying a build that is older than its source gives an app that runs old code with
// no sign of it (the copies get the current time, so nothing downstream can tell).
const stale = describeProblems(["appshell", "wasmeditor", "wasmplayer"].map(name => checkBundle(name, { config: wasmConfig })));
if (stale) {
    console.error(stale);
    if (!allowStale()) process.exit(1);
}

for (const [name, src] of Object.entries(sources)) {
    const dest = path.join(destRoot, name);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(src, dest, { recursive: true });
    console.log(`Copied ${name}: ${src} -> ${dest}`);
}
