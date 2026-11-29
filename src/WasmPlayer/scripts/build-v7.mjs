#!/usr/bin/env node
// Bundles the ASL 700 engine (src/v7, docs/asl-700.md) into wwwroot/v7/qv-engine.js, which
// wasm-player.js imports only when the game is an ASL 700 package, so those games never
// download the .NET runtime. Generated and gitignored, like the v2 bundle; `npm run build`
// runs this. src/v7 type-checks itself (`npm run check` there), since esbuild doesn't.

import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

await esbuild.build({
    entryPoints: [path.resolve(here, '..', '..', 'v7', 'src', 'browser.ts')],
    outfile: path.resolve(here, '..', 'wwwroot', 'v7', 'qv-engine.js'),
    bundle: true,
    minify: true,
    format: 'esm',
    // As ui-v2/build.mjs: nothing older can run the player anyway.
    target: ['chrome111', 'edge111', 'firefox114', 'safari16.4'],
    legalComments: 'none',
    logLevel: 'warning',
});
