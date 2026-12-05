// The player window's window.electronGameSaves bridge (player-preload.ts)
// can be called by the game's own JavaScript with any slot index. A slot index
// like "../../../somewhere/evil" used to go straight into path.join in
// save-store.ts's blobPath, so a game could read, write or delete any .bin file
// on disk (#3264). Only a non-negative integer may name a slot now.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

test('save-slot-path', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const outsideDir = mkdtempSync(join(tmpdir(), 'quest-electron-outside-'));

    const gameId = 'slot-path-test';
    const gameSaveDir = join(userDataDir, 'saves', gameId);
    // "../../../<outsideDir>/x": joined onto the game's save folder, this
    // names <outsideDir>/x.bin.
    const escape = (name) => relative(gameSaveDir, join(outsideDir, name));

    const secretPath = join(outsideDir, 'secret.bin');
    writeFileSync(secretPath, 'secret');

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await win.waitForFunction(() => !!window.electronApp?.player, null, { timeout: 30000 });

        // Any player window gets the bridge; a catalog id is the quickest
        // way to open one, and the game itself never needs to load.
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'slot-path-test-id' })),
        ]);
        await playerWindow.waitForFunction(() => !!window.electronGameSaves, null, { timeout: 30000 });
        // No game loads, so nothing on the page claims its saves (#3268): claim
        // for it, including the bad game ids checked below, so that their
        // refusal is save-store.ts's own and not the claim's.
        await playerWindow.evaluate(ids => window.electronGameSaves.claim(ids), [gameId, '..', '.', '']);

        // Calls one bridge method and reports whether it rejected, and the value if not.
        const call = (method, args) => playerWindow.evaluate(async ({ method, args }) => {
            try {
                const value = await window.electronGameSaves[method](...args);
                return { rejected: false, value: value instanceof Uint8Array ? new TextDecoder().decode(value) : value };
            } catch (err) {
                return { rejected: true, message: String(err?.message ?? err) };
            }
        }, { method, args });

        const saveResult = await call('save', [gameId, escape('evil'), new TextEncoder().encode('evil'), null]);
        if (!saveResult.rejected) throw new Error(`save with a path slot index was accepted: ${JSON.stringify(saveResult)}`);
        if (existsSync(join(outsideDir, 'evil.bin'))) throw new Error('save wrote evil.bin outside the saves folder');
        console.log('PASS: save with a path slot index rejected, nothing written');

        const loadResult = await call('load', [gameId, escape('secret')]);
        if (!loadResult.rejected) throw new Error(`load with a path slot index was accepted: ${JSON.stringify(loadResult)}`);
        console.log('PASS: load with a path slot index rejected');

        const deleteResult = await call('delete', [gameId, escape('secret')]);
        if (!deleteResult.rejected) throw new Error(`delete with a path slot index was accepted: ${JSON.stringify(deleteResult)}`);
        if (readFileSync(secretPath, 'utf-8') !== 'secret') throw new Error('delete removed or changed secret.bin');
        console.log('PASS: delete with a path slot index rejected, secret.bin untouched');

        for (const bad of [-1, 1.5, '0', NaN, null]) {
            const result = await call('save', [gameId, bad, new TextEncoder().encode('x'), null]);
            if (!result.rejected) throw new Error(`save with slot index ${String(bad)} was accepted`);
        }
        console.log('PASS: negative, fractional, string, NaN and null slot indexes rejected');

        // rename never builds a file path, so the IPC handler's check is its only guard.
        for (const bad of [escape('evil'), -1, '0']) {
            const result = await call('rename', [gameId, bad, 'x']);
            if (!result.rejected) throw new Error(`rename with slot index ${String(bad)} was accepted`);
        }
        console.log('PASS: rename with a bad slot index rejected');

        // move takes two slot indexes, and checks both.
        for (const [from, to] of [[escape('secret'), 0], [0, escape('evil')], [-1, 0], [0, '1']]) {
            const result = await call('move', [gameId, from, gameId, to]);
            if (!result.rejected) throw new Error(`move from slot ${String(from)} to slot ${String(to)} was accepted`);
        }
        if (readFileSync(secretPath, 'utf-8') !== 'secret' || existsSync(join(outsideDir, 'evil.bin'))) {
            throw new Error('move read or wrote a file outside the saves folder');
        }
        console.log('PASS: move with a bad slot index rejected');

        // encodeURIComponent leaves "." and "..", so a game id of ".." used to
        // name userData itself as the game's save folder.
        for (const badId of ['..', '.', '']) {
            const result = await call('save', [badId, 0, new TextEncoder().encode('x'), null]);
            if (!result.rejected) throw new Error(`save with game id ${JSON.stringify(badId)} was accepted`);
        }
        if (existsSync(join(userDataDir, '0.bin')) || existsSync(join(userDataDir, 'manifest.json'))) {
            throw new Error('save with game id ".." wrote into userData');
        }
        console.log('PASS: game ids "..", "." and "" rejected, nothing written to userData');

        // A real slot still works.
        const goodSave = await call('save', [gameId, 0, new TextEncoder().encode('good'), 'Slot 0']);
        if (goodSave.rejected) throw new Error(`save to slot 0 failed: ${goodSave.message}`);
        const goodLoad = await call('load', [gameId, 0]);
        if (goodLoad.rejected || goodLoad.value !== 'good') throw new Error(`load of slot 0 gave ${JSON.stringify(goodLoad)}`);
        const list = await call('list', [gameId]);
        const slots = list.value.map(s => s.slotIndex);
        if (JSON.stringify(slots) !== '[0]') throw new Error(`expected only slot 0 in the manifest, got ${JSON.stringify(slots)}`);
        if (!existsSync(join(gameSaveDir, '0.bin'))) throw new Error('slot 0 was not written to the game\'s save folder');
        console.log('PASS: slot 0 saves and loads in the game\'s own folder');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, outsideDir);
    }
});
