// A Preview (?source=editor) or a Play-tab game (?source=local) is handed its game over a
// BroadcastChannel named after the handoff token in its URL (#3352, #3359). A page opened without
// one used to wait on the old fixed channel name, which any page of the origin could answer: with
// a game that then ran as a Preview, Debug and all. Now it says it has no game, and listens on
// nothing.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';

test('handoff-token-required', async ({ page, context, baseURL }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    const attacker = await context.newPage();
    await attacker.goto(baseURL);

    for (const [source, channelName, expected] of [
        ['editor', 'quest-preview', 'This Preview has no link to the editor.'],
        ['local', 'quest-play-local', 'This window has no game to play.'],
    ]) {
        // Another page of the origin answers the old fixed name, and the names it could guess.
        await attacker.evaluate(async ({ channelName, fixtureUrl }) => {
            const bytes = new Uint8Array(await (await fetch(fixtureUrl)).arrayBuffer());
            window.__answered = 0;
            window.__channels = ['', ':', ':undefined', ':null', ':0'].map((suffix) => {
                const bc = new BroadcastChannel(channelName + suffix);
                bc.onmessage = ({ data }) => {
                    if (data.type !== 'ready') return;
                    window.__answered++;
                    bc.postMessage({ type: 'game', bytes, filename: 'hijacked.aslx' });
                };
                return bc;
            });
        }, { channelName, fixtureUrl: `${baseURL}/e2e-fixtures/dialogue-pages-test.aslx` });

        await page.goto(`${baseURL}/?source=${source}`);
        await page.waitForSelector('#qv-error', { state: 'visible', timeout: 30000 });
        const text = await page.$eval('#qv-error', el => el.textContent);
        if (!text.includes(expected)) throw new Error(`?source=${source} with no handoff token shows ${JSON.stringify(text)}`);
        await page.waitForTimeout(1000);
        if (await page.locator('#txtCommand, qv-command-bar input').count() > 0 && await page.locator('#txtCommand, qv-command-bar input').first().isVisible()) {
            throw new Error(`?source=${source} with no handoff token started a game`);
        }
        const answered = await attacker.evaluate(() => { for (const bc of window.__channels) bc.close(); return window.__answered; });
        if (answered) throw new Error(`?source=${source} with no handoff token sent 'ready' on a channel another page could answer`);
        console.log(`PASS: ?source=${source} with no handoff token says so, and listens on no channel`);
    }
    if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
});
