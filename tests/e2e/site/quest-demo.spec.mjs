// A playable example on a docs page (site/src/components/QuestDemo.astro, #2338): the page shows
// a "Play this example" button, and clicking it plays the game in an iframe of /demo/, the
// published player from jsDelivr (site/src/demo-page.mjs).
//
// Runs against the beta build, whose /demo/ page uses the npm `beta` player. The stable build's
// uses `latest`, which has no embedded mode before 6.2.
// Needs a beta build served separately from the stable one, e.g.:
//   cd site && PUBLIC_BETA_SITE=true npm run build -- --outDir dist-beta && python3 -m http.server 4322 -d dist-beta
// Point it elsewhere with BETA_SITE_URL.
import { test } from '@playwright/test';

const baseUrl = process.env.BETA_SITE_URL ?? 'http://localhost:4322';

test('a docs page plays its example game in an embedded player', async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto(`${baseUrl}/tutorial/cloak-of-darkness/`);
    // Nothing of the player loads until the reader asks for it.
    if (await page.locator('iframe.quest-demo-frame').count() !== 0) {
        throw new Error('The example\'s player loaded before "Play this example" was clicked');
    }
    await page.getByRole('button', { name: 'Play this example' }).click();

    const frameElement = page.locator('iframe.quest-demo-frame');
    await frameElement.waitFor({ timeout: 10000 });
    const src = new URL(await frameElement.getAttribute('src'), baseUrl);
    if (src.pathname !== '/demo/' || src.searchParams.get('embed') !== '1'
        || src.searchParams.get('url') !== `${new URL(baseUrl).origin}/examples/cloak_of_darkness.aslx`) {
        throw new Error(`Unexpected frame src: ${src}`);
    }

    const frame = page.frameLocator('iframe.quest-demo-frame');
    // The game's opening, then a move: the game is running, not just loaded.
    await frame.getByText('the old opera house').waitFor({ timeout: 60000 });
    // What embedded mode does is wasmplayer/embed-mode.spec.mjs's to check, against the player
    // in this checkout. This one plays whichever release the npm tag names, so it checks only
    // that the player is in embedded mode, which needs 6.2.0-beta.3 or later.
    if (!await frame.locator('html.qv-embed').count()) {
        throw new Error('The example\'s player is not in embedded mode');
    }
    const input = frame.locator('qv-command-bar input');
    await input.fill('w');
    await input.press('Enter');
    await frame.getByText('cloakroom', { exact: false }).last().waitFor({ timeout: 15000 });

    // The download link stays once the game is playing.
    if (!await page.locator('quest-demo a[download]').isVisible()) {
        throw new Error('The download link went away when the game started');
    }

    // "Open in editor" (#3314) goes to the beta editor's /open with this example's URL on the
    // beta docs site, the only examples that editor accepts.
    const editorHref = await page.getByRole('link', { name: 'Open in editor' }).getAttribute('href');
    const expected = 'https://play-beta.questviva.com/open?url=' + encodeURIComponent('https://beta.questviva.com/examples/cloak_of_darkness.aslx');
    if (editorHref !== expected) throw new Error(`Open in editor links to ${editorHref}, not ${expected}`);

    if (errors.length) throw new Error(`Errors on the docs page: ${errors.join('; ')}`);
});

// Each of the other pages with an example game: the button plays it, and it answers a command.
// `play` gets past anything the game asks before its first room, and returns the command box.
for (const { path, src, opening, play, command, reply } of [
    { path: '/howto/rooms/doors/', src: 'doors.aslx', opening: 'The lounge is very retro',
        command: 'w', reply: 'The door is closed.' },
    { path: '/howto/scripting/asking-the-player/', src: 'asking.aslx', opening: 'What is your name?',
        // GetInput, then WaitForKeyPress, before the first room.
        play: async (frame, input) => {
            await input.fill('Sam');
            await input.press('Enter');
            await frame.getByText('Pleased to meet you, Sam.').waitFor({ timeout: 15000 });
            await input.press('Space');
            await frame.getByText('A busy market square').waitFor({ timeout: 15000 });
        },
        command: 'n', reply: 'A sphinx lies across the road' },
    { path: '/howto/time/time-turns-and-timers/', src: 'time.aslx', opening: 'A tidy kitchen',
        command: 'credits', reply: 'This game was written for the Quest Viva documentation.' },
    { path: '/howto/rpg/combat/', src: 'simple-combat.aslx', opening: 'A back yard',
        command: 'x pistol', reply: 'rounds loaded' },
]) {
    test(`${path} plays ${src}`, async ({ page }) => {
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.goto(`${baseUrl}${path}`);
        await page.getByRole('button', { name: 'Play this example' }).click();
        const frameSrc = new URL(await page.locator('iframe.quest-demo-frame').getAttribute('src'), baseUrl);
        if (frameSrc.searchParams.get('url') !== `${new URL(baseUrl).origin}/examples/${src}`) {
            throw new Error(`Unexpected frame src: ${frameSrc}`);
        }
        const frame = page.frameLocator('iframe.quest-demo-frame');
        await frame.getByText(opening).first().waitFor({ timeout: 60000 });
        const input = frame.locator('qv-command-bar input, #txtCommand').first();
        if (play) await play(frame, input);
        await input.fill(command);
        await input.press('Enter');
        await frame.getByText(reply, { exact: false }).last().waitFor({ timeout: 15000 });
        if (errors.length) throw new Error(`Errors on the docs page: ${errors.join('; ')}`);
    });
}

// The gamebook tutorial's example is a gamebook: the reader clicks links, not commands.
test('the gamebook tutorial plays The Lighthouse', async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${baseUrl}/tutorial/gamebook/`);
    await page.getByRole('button', { name: 'Play this example' }).click();
    const frame = page.frameLocator('iframe.quest-demo-frame');
    await frame.getByText('There is a lantern hanging on a post').waitFor({ timeout: 60000 });
    await frame.getByText('Take the lantern').click();
    await frame.getByText('It is heavier than it looks').waitFor({ timeout: 15000 });
    if (errors.length) throw new Error(`Errors on the docs page: ${errors.join('; ')}`);
});

// /demo/ is on the docs' own origin, and a game can run any JavaScript, so it plays only this
// site's /examples/ games. Anything else goes to the home page before the player starts.
test('the demo page plays only the site\'s own examples', async ({ page }) => {
    const origin = new URL(baseUrl).origin;
    const playerRequests = [];
    page.on('request', request => {
        if (request.url().includes('_framework/')) playerRequests.push(request.url());
    });
    for (const query of [
        'url=https://example.com/game.aslx',
        `url=${encodeURIComponent(`${origin}/games/elsewhere.aslx`)}`,
        'url=/examples/../games/elsewhere.aslx',
        'id=abc123',
        'source=local',
        'url=/examples/cloak_of_darkness.aslx&source=editor',
        '',
    ]) {
        await page.goto(`${baseUrl}/demo/?${query}`);
        await page.waitForURL(url => new URL(url).pathname === '/', { timeout: 10000 });
    }
    // The runtime's loader is a modulepreload, which the stop may or may not beat; what must not
    // happen is the runtime itself starting.
    const started = playerRequests.filter(url => !url.endsWith('dotnet.js') && !url.includes('dotnet.js?'));
    if (started.length) throw new Error(`The player started for a refused game: ${started.join(', ')}`);
});
