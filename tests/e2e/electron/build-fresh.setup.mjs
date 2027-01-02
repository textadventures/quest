// Runs before the electron specs (the electron project depends on the electron-build
// project, which is this file). The specs launch src/ElectronApp as it was last built and
// never build it themselves, so a branch switch or a reused worktree can leave them
// testing an old AppShell, WasmEditor or WasmPlayer while the source says otherwise.
// This fails first, and says what to rebuild, instead of letting the specs pass or fail
// against old code. QV_ALLOW_STALE_BUILD=1 skips it.
import { test } from '@playwright/test';
import { allowStale, checkBundle, describeProblems, describeUncopiedBuilds } from '../../../tools/build-freshness.mjs';

test('the Electron app is built from the current source', () => {
    test.skip(allowStale(), 'QV_ALLOW_STALE_BUILD=1');
    const config = process.env.WASM_CONFIG === 'Release' ? 'Release' : 'Debug';
    const results = ['appshell', 'wasmeditor', 'wasmplayer', 'electron'].map(name => checkBundle(name, { config }));
    const problems = [describeProblems(results), describeUncopiedBuilds(config)];

    const message = problems.filter(Boolean).join('\n\n');
    if (message) throw new Error(`${message}\n\nOr run ./electron.sh, which builds everything and then opens the app.`);
});
