// A Quest 5 game could lay the page out at its own fixed width with
// JS.setCss("#gameBorder", "width:1150px") and fit #gameContent to it (The Pixie's
// "Deeper" and "SDQ" do). The responsive layout's max-width on #gameBorder used to
// win over that, and doLayout() reset #gameContent's width on every resize, so the
// game's text ran under its panes. This checks that a width the game sets wins, that
// the status bar keeps to the border, that a later setGameWidth() doesn't cap it again,
// and that a game which sets no width keeps the default layout, narrow one included.
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';

test('fixed-game-width', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    await page.goto('/?url=/e2e-fixtures/fixed-game-width-test.aslx');
    await page.waitForFunction(
        () => document.querySelector('#divOutput')?.textContent.includes('Fixed width ready.'),
        null,
        { timeout: 30000 },
    );

    const measure = () => page.evaluate(() => ({
        border: document.querySelector('#gameBorder').getBoundingClientRect().width,
        status: document.querySelector('#qv-status').getBoundingClientRect().width,
        content: document.querySelector('#gameContent').style.width,
    }));

    let m = await measure();
    if (m.border !== 1150) throw new Error(`#gameBorder should be the game's 1150px, got ${m.border}`);
    if (m.status !== 1150) throw new Error(`#qv-status should match #gameBorder's 1150px, got ${m.status}`);
    if (m.content !== '620px') throw new Error(`#gameContent should keep the game's 620px, got ${m.content}`);
    console.log('PASS: the game\'s own widths apply');

    // doLayout() runs on every resize; it must leave the game's #gameContent width alone.
    await page.setViewportSize({ width: 1500, height: 900 });
    await page.waitForFunction(() => window.innerWidth === 1500);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => r())));
    m = await measure();
    if (m.content !== '620px') throw new Error(`#gameContent width reset on resize: got ${m.content}`);
    if (m.border !== 1150) throw new Error(`#gameBorder width changed on resize: got ${m.border}`);
    console.log('PASS: a resize keeps the game\'s widths');

    // A game that sets no width keeps the responsive 950px cap.
    await page.goto('/?url=/e2e-fixtures/location-bar-custom-colour-test.aslx');
    await page.waitForSelector('#gameBorder', { state: 'visible', timeout: 30000 });
    const defaultWidth = await page.$eval('#gameBorder', el => el.clientWidth);
    if (defaultWidth !== 950) throw new Error(`a game with no width should keep 950px, got ${defaultWidth}`);
    console.log('PASS: the default width is unchanged');

    // A game that styles #gameContent without a width still gets the narrow layout's width.
    await page.goto('/?url=/e2e-fixtures/content-style-no-width-test.aslx');
    await page.waitForFunction(
        () => document.querySelector('#divOutput')?.textContent.includes('Content styled.'),
        null,
        { timeout: 30000 },
    );
    await page.setViewportSize({ width: 600, height: 900 });
    await page.waitForFunction(() => document.body.classList.contains('qv-narrow'));
    const narrowContent = await page.$eval('#gameContent', el => el.style.width);
    if (narrowContent !== 'initial') {
        throw new Error(`#gameContent should take the narrow layout's width, got ${narrowContent}`);
    }
    console.log('PASS: styling #gameContent without a width keeps the narrow layout');
});
