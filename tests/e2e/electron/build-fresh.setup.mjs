// Runs before the electron specs (the electron project depends on the electron-build
// project, which is this file). The specs launch src/ElectronApp as it was last built and
// never build it themselves, so a branch switch or a reused worktree can leave them
// testing an old AppShell, WasmEditor or WasmPlayer while the source says otherwise.
// This fails first, and says what to rebuild, instead of letting the specs pass or fail
// against old code. QV_ALLOW_STALE_BUILD=1 skips it.
import { test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { allowStale, bundles, checkBundle, describeProblems, newestFile, repoRoot } from '../../../tools/build-freshness.mjs';

test('the Electron app is built from the current source', () => {
    test.skip(allowStale(), 'QV_ALLOW_STALE_BUILD=1');
    const config = process.env.WASM_CONFIG === 'Release' ? 'Release' : 'Debug';
    const results = ['appshell', 'wasmeditor', 'wasmplayer', 'electron'].map(name => checkBundle(name, { config }));
    const problems = [describeProblems(results)];

    // copy-static.mjs copies the three builds into resources/app-static, which is what the
    // app serves. A build that is newer than its copy was rebuilt without copying it again.
    const all = bundles(config);
    const copies = { appshell: 'editor', wasmeditor: 'AppBundle', wasmplayer: 'player' };
    const notCopied = Object.entries(copies).flatMap(([name, dir]) => {
        const output = join(repoRoot, all[name].output);
        if (!existsSync(output)) return []; // reported as missing above
        const copy = join(repoRoot, 'src/ElectronApp/resources/app-static', dir);
        const built = newestFile(output);
        const copied = existsSync(copy) ? newestFile(copy) : null;
        return built && (!copied || copied.mtime < built.mtime) ? [`- ${all[name].label} was rebuilt after it was copied to src/ElectronApp/resources/app-static/${dir}.`] : [];
    });
    if (notCopied.length > 0) {
        problems.push(`These builds are newer than the copies the app serves:\n${notCopied.join('\n')}\n    Copy them: npm --prefix src/ElectronApp run build`);
    }

    const message = problems.filter(Boolean).join('\n\n');
    if (message) throw new Error(`${message}\n\nOr run ./electron.sh, which builds everything and then opens the app.`);
});
