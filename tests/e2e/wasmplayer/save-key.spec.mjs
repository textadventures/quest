// Saves are kept under the game's IFID (#3247), so two games with the same file name don't share
// them, and a .quest package of a game finds the saves its .aslx made. Saves kept under the file
// name, as every save was before, move to the IFID of the game that made them the first time
// that game is opened, and another game with the same file name doesn't take them.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import zlib from 'node:zlib';

const IFID_A = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
const IFID_B = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';

function gameAslx(name, ifid) {
    return `<asl version="580">
  <include ref="English.aslx"/>
  <include ref="Core.aslx"/>
  <game name="${name}">
    <gameid>${ifid}</gameid>
  </game>
  <object name="room">
    <object name="player">
    </object>
  </object>
</asl>
`;
}

// A one-file .zip, as Packager writes a .quest: game.aslx, deflated.
function questPackage(aslx) {
    const name = Buffer.from('game.aslx');
    const raw = Buffer.from(aslx);
    const data = zlib.deflateRawSync(raw);
    const crc = zlib.crc32 ? zlib.crc32(raw) : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(0, 42);
    const centralOffset = local.length + name.length + data.length;
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(1, 8);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(central.length + name.length, 12);
    end.writeUInt32LE(centralOffset, 16);
    return Buffer.concat([local, name, data, central, name, end]);
}

test('save-key', async ({ page, baseURL }) => {
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    const games = {
        '/e2e-fixtures/save-key/a/game.aslx': { contentType: 'application/xml', body: gameAslx('Game A', IFID_A) },
        '/e2e-fixtures/save-key/b/game.aslx': { contentType: 'application/xml', body: gameAslx('Game B', IFID_B) },
        '/e2e-fixtures/save-key/c/game.quest': { contentType: 'application/octet-stream', body: questPackage(gameAslx('Game A', IFID_A)) },
    };
    // Matched by path: the page's own URL has the game's path in its query.
    await page.route(url => url.pathname in games, route => route.fulfill(games[new URL(route.request().url()).pathname]));

    function check(condition, message) {
        if (!condition) throw new Error(message);
        console.log(`PASS: ${message}`);
    }

    // Opens a game, and says whether it asked "Continue your game?" (and, if so, what Continue
    // would load). Starts from the beginning either way.
    async function open(path) {
        await page.goto(`${baseURL}/?url=${path}`);
        await page.waitForFunction(
            () => window.canSendCommand === true || !!document.querySelector('#qv-saves[open][data-mode="boot"]'),
            null, { timeout: 30000 });
        let continueDetail = null;
        if (await page.locator('#qv-saves[open][data-mode="boot"]').isVisible()) {
            continueDetail = await page.locator('#qv-saves-continue-detail').textContent();
            await page.click('#qv-saves-start-new');
        }
        await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 30000 });
        return continueDetail;
    }

    // Every save in the browser's store, as [gameId, slotIndex, name].
    const allSaves = () => page.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('quest-viva-saves', 1);
        request.onsuccess = () => {
            const all = request.result.transaction('saves').objectStore('saves').getAll();
            all.onsuccess = () => resolve(all.result.map(e => [e.gameId, e.slotIndex, e.name]));
            all.onerror = () => reject(all.error);
        };
        request.onerror = () => reject(request.error);
    }));

    // Rewrites the store as it was before #3247: each save under the file name. A copy of each,
    // with its IFID changed to Game B's, stands for a save Game B made under the same name.
    const keepUnderFileName = () => page.evaluate(([ifidA, ifidB]) => new Promise((resolve, reject) => {
        const request = indexedDB.open('quest-viva-saves', 1);
        request.onsuccess = () => {
            const tx = request.result.transaction('saves', 'readwrite');
            const store = tx.objectStore('saves');
            const all = store.getAll();
            all.onsuccess = () => {
                store.clear();
                let slot = 0;
                for (const entry of all.result) {
                    store.put({ ...entry, gameId: 'game.aslx', slotIndex: slot++ });
                    const text = new TextDecoder().decode(entry.data).replace(ifidA, ifidB);
                    store.put({ ...entry, gameId: 'game.aslx', slotIndex: slot++, name: 'Save from game B', data: new TextEncoder().encode(text) });
                }
            };
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        };
        request.onerror = () => reject(request.error);
    }), [IFID_A, IFID_B]);

    const keyA = `ifid:${IFID_A}`;
    const keyB = `ifid:${IFID_B}`;

    try {
        // Two games called game.aslx: a save made in one isn't offered by the other.
        check(await open('/e2e-fixtures/save-key/a/game.aslx') === null, 'game A starts with no saves');
        check(await page.evaluate(() => WebPlayer.gameId) === keyA, "game A's saves are kept under its IFID");
        await page.evaluate(() => GameSaver.save('Save from game A'));

        check(await open('/e2e-fixtures/save-key/b/game.aslx') === null, "game B, also called game.aslx, doesn't offer game A's save");
        check((await page.evaluate(() => GameSaver.listSaves())).length === 0, "game B's Save dialog lists none of game A's saves");

        // A .quest package of game A finds the save its .aslx made.
        const detail = await open('/e2e-fixtures/save-key/c/game.quest');
        check(detail?.startsWith('Save from game A'), `a .quest of game A offers its save (got ${JSON.stringify(detail)})`);

        // Saves kept under the file name: game B takes only its own, and game A then takes its own.
        await keepUnderFileName();
        check(JSON.stringify(await allSaves()) === JSON.stringify([['game.aslx', 0, 'Save from game A'], ['game.aslx', 1, 'Save from game B']]),
            'both saves are kept under the file name, as before #3247');

        const detailB = await open('/e2e-fixtures/save-key/b/game.aslx');
        check(detailB?.startsWith('Save from game B'), `game B finds its old save (got ${JSON.stringify(detailB)})`);
        check((await page.evaluate(() => GameSaver.listSaves())).map(s => s.name).join() === 'Save from game B', "game B doesn't take game A's old save");
        let saves = await allSaves();
        check(saves.some(([id, , name]) => id === keyB && name === 'Save from game B')
            && saves.some(([id, , name]) => id === 'game.aslx' && name === 'Save from game A'),
            `game B's save moved to its IFID, game A's stayed (${JSON.stringify(saves)})`);
        const notMine = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), `questviva-saves-not-mine:${keyB}:game.aslx`);
        check(notMine.length === 1 && notMine[0].startsWith('0@'), `game B remembers that game A's save isn't its own, so it isn't loaded again (${JSON.stringify(notMine)})`);

        const detailA = await open('/e2e-fixtures/save-key/a/game.aslx');
        check(detailA?.startsWith('Save from game A'), `game A finds its old save (got ${JSON.stringify(detailA)})`);
        saves = await allSaves();
        check(!saves.some(([id]) => id === 'game.aslx') && saves.some(([id, , name]) => id === keyA && name === 'Save from game A'),
            `nothing is left under the file name (${JSON.stringify(saves)})`);

        // The moved save still loads.
        await page.goto(`${baseURL}/?url=/e2e-fixtures/save-key/a/game.aslx`);
        await page.locator('#qv-saves[open][data-mode="boot"]').waitFor({ timeout: 30000 });
        await page.click('#qv-saves-continue');
        check(await page.waitForFunction(() => window.canSendCommand === true && bugReportFromSave, null, { timeout: 30000 }).then(() => true, () => false),
            'the moved save loads');

        if (pageErrors.length) throw new Error(`Page errors: ${JSON.stringify(pageErrors)}`);
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    }
});
