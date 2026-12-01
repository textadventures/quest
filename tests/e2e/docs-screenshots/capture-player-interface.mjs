// Captures the player interface screenshots on customise/player-interface.md,
// customise/classic/index.md and customise/look-and-feel.md (the themes), playing
// fixtures/interface-demo.aslx straight in WasmPlayer rather than through the editor.
// See .claude/skills/docs-screenshots/SKILL.md.
//
// Run against a WasmPlayer dev server (node src/WasmPlayer/dev-server.mjs), not AppShell:
//   cd tests/e2e && node docs-screenshots/capture-player-interface.mjs http://localhost:5175
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { runCapture, waitForPlayer, sendCommand, capturePlayer } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const imagesDir = join(here, '..', '..', '..', 'site', 'public', 'images');
const out = name => join(imagesDir, name);
const fixture = readFileSync(join(here, 'fixtures', 'interface-demo.aslx'), 'utf8');

// The game is served from a made-up path under /examples/, answered here, so each capture can
// play it with a different theme or interface without a fixture file for each.
const GAME_PATH = '/examples/__docs-interface-demo.aslx';

async function play(page, baseUrl, { theme, classic = false, colorScheme = 'light' } = {}) {
    const xml = fixture
        .replace('<!--THEME-->', theme ? `<inherit name="theme_${theme}" />` : '')
        .replace('<!--CLASSIC-->', classic ? '<classicinterface />' : '');
    await page.unrouteAll();
    await page.route(url => url.pathname === GAME_PATH, route => route.fulfill({ contentType: 'application/xml', body: xml }));
    await page.emulateMedia({ colorScheme });
    await page.goto(`${baseUrl}/?url=${GAME_PATH}`);
    await waitForPlayer(page);
    await sendCommand(page, 'x lighthouse');
}

// A phone-sized window, cropped to the window itself: on a phone the command bar sits at the
// bottom of the screen, so there's no empty space to trim.
async function capturePhone(page, path) {
    await captureWindow(page, path, { width: 390, height: 760 });
}

// Waits for the layout to settle and any transition (such as the drawer sliding in) to finish.
async function settled(page) {
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
}

// A window of a fixed size, so the pictures put side by side line up whatever each theme's
// font does to the length of the text.
async function captureWindow(page, path, size) {
    await page.setViewportSize(size);
    await settled(page);
    await page.screenshot({ path });
    console.log(`SAVED: ${path}`);
}

const THEME_WINDOW = { width: 960, height: 600 };

await runCapture(async ({ page, baseUrl }) => {
    // The new interface, on a desktop and on a phone, with the drawer closed and open.
    await play(page, baseUrl);
    await capturePlayer(page, out('player-interface-desktop.png'));
    const phoneTmp = mkdtempSync(join(tmpdir(), 'qv-phone-'));
    try {
        await capturePhone(page, join(phoneTmp, 'closed.png'));
        await page.locator('.qv-topbar .qv-panes-button').click();
        await settled(page);
        await capturePhone(page, join(phoneTmp, 'open.png'));
        execFileSync('magick', ['montage', join(phoneTmp, 'closed.png'), join(phoneTmp, 'open.png'),
            '-tile', '2x', '-geometry', '+12+12', '-background', 'white', out('player-interface-phone.png')]);
        console.log(`SAVED: ${out('player-interface-phone.png')}`);
    } finally {
        rmSync(phoneTmp, { recursive: true, force: true });
    }

    // A link's verb menu, on a desktop.
    await play(page, baseUrl);
    await page.setViewportSize({ width: 960, height: 440 });
    await page.locator('qv-output').getByText('rope', { exact: true }).click();
    await captureWindow(page, out('player-interface-verb-menu.png'), { width: 960, height: 440 });
    await page.setViewportSize({ width: 960, height: 800 });

    // The classic interface.
    await play(page, baseUrl, { classic: true });
    // capturePlayer() measures the new interface's panes, which the classic one doesn't have.
    await captureWindow(page, out('classic-interface-desktop.png'), { width: 960, height: 440 });

    // The themes, each captured on its own, then put together in one picture.
    const tmp = mkdtempSync(join(tmpdir(), 'qv-themes-'));
    try {
        const themes = ['standard', 'parchment', 'noir', 'storybook', 'novella', 'typewriter', 'midnight', 'terminal'];
        const shots = [];
        for (const theme of themes) {
            await play(page, baseUrl, { theme: theme === 'standard' ? undefined : theme });
            const path = join(tmp, `${theme}.png`);
            await captureWindow(page, path, THEME_WINDOW);
            shots.push(path);
        }
        const label = name => name[0].toUpperCase() + name.slice(1);
        const labelled = shots.map((path, i) => {
            const labelledPath = path.replace('.png', '-labelled.png');
            execFileSync('magick', [path, '-resize', '480x', '-gravity', 'south', '-background', 'white',
                '-splice', '0x34', '-font', 'Helvetica', '-pointsize', '20', '-fill', '#222',
                '-annotate', '+0+6', label(themes[i]), labelledPath]);
            return labelledPath;
        });
        execFileSync('magick', ['montage', ...labelled, '-tile', '2x', '-geometry', '+12+12',
            '-background', 'white', out('themes.png')]);
        console.log(`SAVED: ${out('themes.png')}`);

        // Light and dark mode, for a theme with colours for both.
        await play(page, baseUrl, { theme: 'parchment', colorScheme: 'light' });
        await captureWindow(page, join(tmp, 'light.png'), THEME_WINDOW);
        await play(page, baseUrl, { theme: 'parchment', colorScheme: 'dark' });
        await captureWindow(page, join(tmp, 'dark.png'), THEME_WINDOW);
        execFileSync('magick', ['montage', join(tmp, 'light.png'), join(tmp, 'dark.png'), '-resize', '480x',
            '-tile', '2x', '-geometry', '+8+8', '-background', 'white', out('theme-light-dark.png')]);
        console.log(`SAVED: ${out('theme-light-dark.png')}`);
    } finally {
        rmSync(tmp, { recursive: true, force: true });
    }
});
