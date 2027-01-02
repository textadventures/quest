// Says whether a build's output is older than the source it was built from.
//
// The e2e suite, the Electron app's copy-static step and the WasmPlayer dev server all
// serve build output that sits in gitignored folders (src/AppShell/build, the WasmPlayer
// and WasmEditor AppBundles, src/ElectronApp/dist), and none of them builds it first.
// A checkout that moves to another branch, or a worktree that is reused for a new
// branch, changes the source but leaves that output as it was. Without this check, the
// app then runs yesterday's build of today's source, and a test result or a screenshot
// from it looks real.
//
// The rule is make's: a build is stale when a source file it is built from is newer than
// the newest file it wrote. A checkout gives every file it changes the current time, so
// a branch switch makes the build stale until it is rebuilt. The sources are the files
// git tracks (plus new files it doesn't ignore), so other build output is never counted
// as a source. A change that only deletes source files leaves nothing newer, so it isn't
// seen; that is rare enough to accept. Set QV_ALLOW_STALE_BUILD=1 to turn a refusal into
// a warning.

import { execFileSync } from 'node:child_process';
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const repoRoot = resolve(import.meta.dirname, '..');

// Files under these source folders that no build reads.
// A file listed here can change without a rebuild rewriting anything, which would make the
// build look stale for good.
const NOT_BUILD_INPUTS = [
    /\.md$/, /\.gitignore$/, /\/test\//, /\/tests\//, /\.test\.ts$/,
    /eslint\.config\.mjs$/, /\/dev-server\.mjs$/, /\/fetch-builtin-fonts\.mjs$/,
];

const dotnetShared = ['src/Common', 'src/Engine', 'src/WasmAppBundle.targets', 'Directory.Build.props', 'global.json'];

/** The builds this repo serves without building them first. `config` is Debug or Release. */
export function bundles(config = 'Debug') {
    return {
        appshell: {
            label: 'AppShell (src/AppShell/build)',
            output: 'src/AppShell/build',
            sources: ['src/AppShell', 'src/WasmPlayer/ui-v2/src', 'src/WasmPlayer/wwwroot/fonts'],
            rebuild: 'npm --prefix src/AppShell run build',
        },
        wasmplayer: {
            label: `WasmPlayer ${config} AppBundle`,
            output: `src/WasmPlayer/bin/${config}/net11.0/browser-wasm/AppBundle`,
            stamp: `src/WasmPlayer/bin/${config}/net11.0/browser-wasm/AppBundle.stamp`,
            sources: ['src/WasmPlayer', 'src/qv7/src', 'src/qv7/core', 'src/PlayerCore', 'src/Legacy', ...dotnetShared],
            rebuild: config === 'Release'
                ? 'dotnet publish -c Release src/WasmPlayer/WasmPlayer.csproj'
                : 'dotnet build src/WasmPlayer/WasmPlayer.csproj',
        },
        wasmeditor: {
            label: `WasmEditor ${config} AppBundle`,
            output: `src/WasmEditor/bin/${config}/net11.0/browser-wasm/AppBundle`,
            stamp: `src/WasmEditor/bin/${config}/net11.0/browser-wasm/AppBundle.stamp`,
            sources: ['src/WasmEditor', 'src/EditorCore', ...dotnetShared],
            rebuild: config === 'Release'
                ? 'dotnet publish -c Release src/WasmEditor/WasmEditor.csproj'
                : 'dotnet build src/WasmEditor/WasmEditor.csproj',
        },
        electron: {
            label: 'Electron main process (src/ElectronApp/dist)',
            output: 'src/ElectronApp/dist',
            sources: ['src/ElectronApp/src', 'src/ElectronApp/tsconfig.json'],
            rebuild: 'npm --prefix src/ElectronApp run build',
        },
    };
}

/** The most recently written file under `dir`, as { path, mtime }, or null if it has none. */
export function newestFile(dir) {
    let newest = null;
    const walk = (d) => {
        for (const entry of readdirSync(d, { withFileTypes: true })) {
            const path = join(d, entry.name);
            if (entry.isDirectory()) walk(path);
            else if (entry.isFile()) {
                const mtime = statSync(path).mtimeMs;
                if (!newest || mtime > newest.mtime) newest = { path, mtime };
            }
        }
    };
    walk(dir);
    return newest;
}

function sourceFiles(sources) {
    // -c tracked files, -o untracked ones that aren't ignored; ignored build output is neither.
    const out = execFileSync('git', ['ls-files', '-z', '-c', '-o', '--exclude-standard', '--', ...sources], {
        cwd: repoRoot,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
    });
    return [...new Set(out.split('\0').filter(Boolean))].filter(f => !NOT_BUILD_INPUTS.some(re => re.test(f)));
}

function newestSource(sources) {
    let newest = null;
    for (const file of sourceFiles(sources)) {
        let mtime;
        try {
            mtime = statSync(join(repoRoot, file)).mtimeMs;
        } catch {
            continue; // deleted in the working tree but still in the index
        }
        if (!newest || mtime > newest.mtime) newest = { path: file, mtime };
    }
    return newest;
}

/**
 * Checks one bundle. Returns { name, label, output, missing, stale, builtAt, newestSource, rebuild }.
 * Without git (a source tarball) nothing is ever stale.
 */
export function checkBundle(name, { config = 'Debug' } = {}) {
    const bundle = bundles(config)[name];
    if (!bundle) throw new Error(`Unknown bundle "${name}"`);
    const outDir = join(repoRoot, bundle.output);
    const result = { name, ...bundle, missing: false, stale: false };
    if (!existsSync(outDir)) return { ...result, missing: true };
    const built = newestFile(outDir);
    if (!built) return { ...result, missing: true };
    // The AppBundles copy files with their own dates, so a build that compiled nothing new
    // writes nothing newer into them. src/WasmAppBundle.targets touches a stamp instead.
    const stamp = bundle.stamp && join(repoRoot, bundle.stamp);
    if (stamp && existsSync(stamp)) built.mtime = Math.max(built.mtime, statSync(stamp).mtimeMs);
    let source;
    try {
        source = newestSource(bundle.sources);
    } catch {
        return result;
    }
    result.builtAt = built.mtime;
    result.newestSource = source;
    result.stale = !!source && source.mtime > built.mtime;
    return result;
}

const when = (ms) => new Date(ms).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');

/** A message for the stale or missing results, or null when every one is fresh. */
export function describeProblems(results) {
    const bad = results.filter(r => r.missing || r.stale);
    if (bad.length === 0) return null;
    const lines = bad.map(r => r.missing
        ? `- ${r.label} is missing (${r.output}).\n    Build it: ${r.rebuild}`
        : `- ${r.label} was built at ${when(r.builtAt)}, but ${r.newestSource.path} changed at ${when(r.newestSource.mtime)}.\n    Rebuild it: ${r.rebuild}`);
    const stale = bad.some(r => r.stale);
    return `These builds are missing or older than their source, so they don't show the code in this checkout:\n${lines.join('\n')}\n` +
        (stale ? 'A build goes stale after switching branches, or in a reused worktree, because build output is gitignored and a checkout leaves it alone.\n' : '') +
        'Set QV_ALLOW_STALE_BUILD=1 to go on anyway.';
}

export const allowStale = () => process.env.QV_ALLOW_STALE_BUILD === '1';

// copy-static.mjs copies the three builds into resources/app-static, which is what the Electron
// app serves. A build that is newer than its copy was rebuilt without copying it again. Returns
// what to say about it, or null.
export function describeUncopiedBuilds(config) {
    const all = bundles(config);
    const copies = { appshell: 'editor', wasmeditor: 'AppBundle', wasmplayer: 'player' };
    const notCopied = Object.entries(copies).flatMap(([name, dir]) => {
        const output = join(repoRoot, all[name].output);
        if (!existsSync(output)) return []; // checkBundle reports it as missing
        const copy = join(repoRoot, 'src/ElectronApp/resources/app-static', dir);
        const built = newestFile(output);
        const copied = existsSync(copy) ? newestFile(copy) : null;
        return built && (!copied || copied.mtime < built.mtime) ? [`- ${all[name].label} was rebuilt after it was copied to src/ElectronApp/resources/app-static/${dir}.`] : [];
    });
    if (notCopied.length === 0) return null;
    return `These builds are newer than the copies the app serves:\n${notCopied.join('\n')}\n    Copy them: ${config === 'Release' ? 'WASM_CONFIG=Release ' : ''}npm --prefix src/ElectronApp run build`;
}
