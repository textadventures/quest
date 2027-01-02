#!/usr/bin/env node
// Bundles the player's QV7 side (qv7/player.js) and the QV7 engine (src/qv7, docs/qv7/README.md)
// into wwwroot/qv7/qv7-player.js, which wasm-player.js imports only when the game is a QV7 package,
// so those games never download the .NET runtime. Generated and gitignored, like the v2 bundle;
// `npm run build` runs this. src/qv7 type-checks itself (`npm run check` there), since esbuild
// doesn't.

import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

await esbuild.build({
    entryPoints: [path.resolve(here, '..', 'qv7', 'player.js')],
    outfile: path.resolve(here, '..', 'wwwroot', 'qv7', 'qv7-player.js'),
    bundle: true,
    minify: true,
    format: 'esm',
    // As ui-v2/build.mjs: nothing older can run the player anyway.
    target: ['chrome111', 'edge111', 'firefox114', 'safari16.4'],
    legalComments: 'none',
    logLevel: 'warning',
});
