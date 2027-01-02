#!/usr/bin/env node
// Checks that someone moving from the current stable release to this build keeps their work:
// makes a local draft and saved games with the stable release, then opens them with this build
// in the same browser profile (or desktop app data folder). Run it by hand before a stable
// release (see the cut runbook in docs/release-channels.md). It isn't a spec, because the "old"
// side is whatever is stable on the day: play.questviva.com itself, over the network.
//
// Build this checkout first, in Release, as it ships:
//   dotnet publish -c Release src/WasmEditor/WasmEditor.csproj
//   dotnet publish -c Release src/WasmPlayer/WasmPlayer.csproj
//   npm --prefix src/AppShell run build
//   WASM_CONFIG=Release npm --prefix src/ElectronApp run build     (for --stable-app)
//
// Then:
//   node tests/e2e/upgrade-check.mjs
//   node tests/e2e/upgrade-check.mjs --stable-app="/Applications/Quest Viva.app"
//
// The browser half loads play.questviva.com, then serves this checkout's builds at the same
// address, so both see the same OPFS, IndexedDB and localStorage. Nothing is sent to the site.
//
// --stable-app also checks the desktop app, from an installed stable release (macOS). It runs a
// copy of that app's own code with this repo's Electron, on a temporary data folder, so the
// installed app and its data aren't touched and no window shows.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { allowStale, checkBundle, describeProblems, describeUncopiedBuilds } from '../../tools/build-freshness.mjs';
import { electron } from './lib/electron.mjs';
import { killElectronApp, removeTempDirs } from './lib/electron-cleanup.mjs';

const ORIGIN = 'https://play.questviva.com';
const GAME_PATH = '/upgrade-check/lamp.aslx';
const GAME_NAME = 'Upgrade Check';
const GAME_ID = '5f0c1c4e-6d0a-4a53-9b0e-3f6f3a7e1d10';
const SAVE_NAME = 'Made before the upgrade';
const DESCRIPTION = 'Written before the upgrade';
const BOOT_TIMEOUT = 90000;

const repoRoot = join(import.meta.dirname, '..', '..');
const bundle = project => join(repoRoot, `src/${project}/bin/Release/net11.0/browser-wasm/AppBundle`);
const stableApp = process.argv.find(a => a.startsWith('--stable-app='))?.slice('--stable-app='.length);

const gameAslx = version => `<asl version="${version}">
  <include ref="English.aslx" />
  <include ref="Core.aslx" />
  <game name="${GAME_NAME}">
    <gameid>${GAME_ID}</gameid>
    <version>1.0</version>
    <description>${DESCRIPTION}</description>
  </game>
  <object name="room">
    <inherit name="editor_room" />
    <object name="player">
      <inherit name="editor_object" />
      <inherit name="editor_player" />
    </object>
    <object name="lamp">
      <inherit name="editor_object" />
      <take />
    </object>
  </object>
</asl>
`;

let failed = 0;
function check(condition, message) {
    console.log(`${condition ? 'PASS' : 'FAIL'}: ${message}`);
    if (!condition) failed++;
}

function watch(page, label) {
    page.on('pageerror', err => check(false, `${label}: page error: ${err.message}`));
}

// The command box in the current interface, or in the classic one, which a game older than ASL 610
// gets.
const COMMAND_BOX = 'qv-command-bar input, #txtCommand';

// canSendCommand is true from when the interface loads, so the start screen has to have gone too.
const gameReady = page => page.waitForFunction(
    () => !document.getElementById('qv-start') && window.canSendCommand === true, null, { timeout: BOOT_TIMEOUT });

async function send(page, command) {
    await gameReady(page);
    await page.fill(COMMAND_BOX, command);
    await page.press(COMMAND_BOX, 'Enter');
}

// Plays the game as far as a saved game that can be told from a new one.
async function playAndSave(page) {
    await send(page, 'take lamp');
    await send(page, 'inventory');
    await page.getByText('You are carrying').first().waitFor({ timeout: 10000 });
    await page.evaluate(name => GameSaver.save(name), SAVE_NAME);
    const saves = await page.evaluate(() => GameSaver.listSaves());
    check(saves.some(s => s.name === SAVE_NAME), 'stable: made a saved game');
}

// The game has been opened again: it should offer the save, and the save should load and play.
async function continueFromSave(page, label) {
    await page.locator('#qv-saves[open][data-mode="boot"]').waitFor({ timeout: BOOT_TIMEOUT });
    const detail = await page.locator('#qv-saves-continue-detail').textContent();
    check(detail.startsWith(SAVE_NAME), `${label}: offers the stable release's save (${JSON.stringify(detail)})`);
    await page.click('#qv-saves-continue');
    await send(page, 'drop lamp');
    const dropped = await page.getByText('You drop it').first().waitFor({ timeout: 10000 }).then(() => true, () => false);
    check(dropped, `${label}: the save loads with the lamp in hand, and plays on`);
    await page.evaluate(() => GameSaver.save('Made after the upgrade'));
    const names = (await page.evaluate(() => GameSaver.listSaves())).map(s => s.name).sort();
    check(names.length === 2, `${label}: keeps the old save beside a new one (${names.join(', ')})`);
}

const TYPES = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};

// This checkout's builds, laid out as deploy-play.yml does.
function serveFile(pathname) {
    const roots = [['/player', bundle('WasmPlayer')], ['/AppBundle', bundle('WasmEditor')], ['', join(repoRoot, 'src/AppShell/build')]];
    const [prefix, root] = roots.find(([p]) => p === '' || pathname === p || pathname.startsWith(`${p}/`));
    let file = normalize(join(root, decodeURIComponent(pathname.slice(prefix.length))));
    if (file !== root && !file.startsWith(root + sep)) return { status: 403 };
    if (!existsSync(file) || statSync(file).isDirectory()) {
        if (extname(file)) return { status: 404 };
        file = join(root, 'index.html');
    }
    return { body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' };
}

const readDraft = page => page.evaluate(async id => {
    const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
    const dir = await games.getDirectoryHandle(id);
    const meta = JSON.parse(await (await (await dir.getFileHandle('meta.json')).getFile()).text());
    return await (await (await dir.getFileHandle(meta.filename)).getFile()).text();
}, GAME_ID);

async function checkBrowser() {
    const profile = mkdtempSync(join(tmpdir(), 'quest-upgrade-profile-'));
    const files = mkdtempSync(join(tmpdir(), 'quest-upgrade-files-'));
    const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1280, height: 800 } });
    try {
        const page = context.pages()[0] ?? await context.newPage();
        watch(page, 'browser');
        const versionOf = async () => (await page.evaluate(() => document.querySelector('script[src*="?v="], link[href*="?v="]')?.outerHTML ?? ''))
            .match(/\?v=([^"&]+)/)?.[1];

        // The game's own version is the one the stable release saves, so the draft starts as a
        // file it would have written.
        let game = gameAslx(600);
        await context.route(url => url.origin === ORIGIN && url.pathname === GAME_PATH,
            route => route.fulfill({ contentType: 'application/xml', body: game }));

        await page.goto(`${ORIGIN}/open`);
        const path = join(files, 'lamp.aslx');
        writeFileSync(path, game);
        const importButton = page.locator('button:has-text("Import game file")').first();
        await importButton.waitFor({ timeout: BOOT_TIMEOUT });
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), importButton.click()]);
        await chooser.setFiles(path);
        await page.waitForSelector('button[title="Manage assets"]', { timeout: BOOT_TIMEOUT });
        await editDescription(page, `${DESCRIPTION}, and edited`);
        const old = await readDraft(page);
        const oldVersion = Number(old.match(/<asl version="(\d+)"/)?.[1]);
        check(old.includes(`${DESCRIPTION}, and edited`), `stable: made and edited a draft (ASL ${oldVersion})`);
        game = gameAslx(oldVersion);

        await page.goto(`${ORIGIN}/player/?url=${GAME_PATH}`);
        await gameReady(page);
        console.log(`Stable release: ${await versionOf()}`);
        await playAndSave(page);

        // The upgrade. Routes added later are tried first, so the game's own is added again.
        await context.route(url => url.origin === ORIGIN, route => route.fulfill(serveFile(new URL(route.request().url()).pathname)));
        await context.route(url => url.origin === ORIGIN && url.pathname === GAME_PATH,
            route => route.fulfill({ contentType: 'application/xml', body: game }));

        await page.goto(`${ORIGIN}/player/?url=${GAME_PATH}`);
        console.log(`This build: ${await versionOf()}`);
        await continueFromSave(page, 'browser');

        await page.goto(`${ORIGIN}/open`);
        const draft = page.getByText('lamp.aslx').first();
        await draft.waitFor({ timeout: BOOT_TIMEOUT });
        check(true, 'browser: the Create tab lists the draft');
        await draft.click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: BOOT_TIMEOUT });
        check(await descriptionBox(page).inputValue() === `${DESCRIPTION}, and edited`, 'browser: the draft opens with its last edit');
        check(await readDraft(page) === old, 'browser: opening the draft leaves its file as it was');
        await editDescription(page, 'Edited after the upgrade');
        const now = await readDraft(page);
        const newVersion = Number(now.match(/<asl version="(\d+)"/)?.[1]);
        check(now.includes('Edited after the upgrade') && newVersion >= oldVersion, `browser: the draft can be edited and saved (now ASL ${newVersion})`);
    } finally {
        await context.close();
        removeTempDirs(profile, files);
    }
}

// The game node is selected when a game opens, and its first text field is the description. See
// appshell/autosave.spec.mjs for why the Filter box is left out and the events sent by hand.
const descriptionBox = page => page.locator('textarea, input[type="text"]:not([placeholder="Filter..."])').first();
async function editDescription(page, text) {
    const box = descriptionBox(page);
    await box.waitFor({ timeout: 10000 });
    await box.fill(text);
    await box.dispatchEvent('input');
    await box.dispatchEvent('change');
    await page.click('.toolbar-divider');
    await page.locator('.save-chip-unsaved').waitFor({ timeout: 5000 });
    await page.locator('.save-chip-saved').waitFor({ timeout: 15000 });
}

async function checkDesktop() {
    const work = mkdtempSync(join(tmpdir(), 'quest-upgrade-app-'));
    const oldApp = join(work, 'app');
    const userData = join(work, 'userdata');
    const gameFile = join(work, 'lamp.aslx');
    const resources = join(stableApp, 'Contents', 'Resources');
    const electronAppDir = join(repoRoot, 'src', 'ElectronApp');
    const executablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    try {
        execFileSync('npx', ['--yes', '@electron/asar', 'extract', join(resources, 'app.asar'), oldApp], { cwd: work });
        // Where an unpackaged app looks for the static files.
        mkdirSync(join(oldApp, 'resources'));
        cpSync(join(resources, 'app-static'), join(oldApp, 'resources', 'app-static'), { recursive: true });
        console.log(`Stable desktop app: ${JSON.parse(readFileSync(join(oldApp, 'package.json'), 'utf8')).version}`);
        writeFileSync(gameFile, gameAslx(600));

        for (const [appDir, play, label] of [
            [oldApp, playAndSave, 'stable desktop app'],
            [electronAppDir, continueFromSave, 'desktop app'],
        ]) {
            const app = await electron.launch({ executablePath, args: [appDir, `--user-data-dir=${userData}`] });
            try {
                const win = await app.firstWindow();
                watch(win, label);
                await app.evaluate(({ dialog }, file) => {
                    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
                }, gameFile);
                const open = win.locator('button:has-text("Open a game file…")').first();
                await open.waitFor({ timeout: BOOT_TIMEOUT });
                if (appDir !== oldApp) {
                    const listed = await win.getByText('lamp').first().waitFor({ timeout: 10000 }).then(() => true, () => false);
                    check(listed, `${label}: the Play tab still lists the game as recently played`);
                }
                const [player] = await Promise.all([app.waitForEvent('window'), open.click()]);
                watch(player, `${label}, player`);
                await play(player, label);
                await app.close();
            } catch (err) {
                // Asking the app to close would wait for ever: it asks about the game in progress,
                // and the background hook answers Cancel.
                await killElectronApp(app).catch(() => {}); // already closed
                throw err;
            }
        }
    } finally {
        removeTempDirs(work);
    }
}

// The desktop half runs src/ElectronApp's own build, and its copies of the other three.
const built = ['appshell', 'wasmeditor', 'wasmplayer', ...(stableApp ? ['electron'] : [])];
const stale = [
    describeProblems(built.map(name => checkBundle(name, { config: 'Release' }))),
    stableApp ? describeUncopiedBuilds('Release') : null,
].filter(Boolean);
if (stale.length > 0) {
    console.error(stale.join('\n\n'));
    if (!allowStale()) process.exit(1);
}

await checkBrowser();
if (stableApp) await checkDesktop();
else console.log('Desktop app not checked: pass --stable-app to check it.');
console.log(failed ? `${failed} check(s) failed` : 'All upgrade checks passed');
process.exit(failed ? 1 : 0);
