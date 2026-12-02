import { test } from '@playwright/test';

// The .NET runtime can't start in Safari/iOS 17 or older, and used to hang there with nothing
// shown (#3153). The player now says the browser needs updating, before downloading the
// runtime, and tells textadventures.co.uk the load failed.
const IOS_17 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 '
    + '(KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const MAC_SAFARI_17 = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 '
    + '(KHTML, like Gecko) Version/17.4 Safari/605.1.15';

async function load(browser, baseURL, userAgent) {
    const context = await browser.newContext({ userAgent });
    const page = await context.newPage();
    const progress = [];
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.route('**/api/gameprogress/**', (route) => {
        progress.push(new URL(route.request().url()).searchParams);
        return route.fulfill({ status: 204 });
    });
    await page.route('**/api/game/**', (route) => route.fulfill({
        status: 200, contentType: 'application/json', body: '{}',
    }));
    await page.goto(`${baseURL}/?id=test-game-id`);
    const errorEl = page.locator('#qv-error');
    await errorEl.waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(500);
    const text = await errorEl.innerText();
    await context.close();
    return { text, progress, requests };
}

for (const [name, ua, expectedText, expectedError] of [
    ['iOS 17', IOS_17, 'update your iPhone or iPad', 'Unsupported browser: iOS 17'],
    ['Mac Safari 17', MAC_SAFARI_17, 'update Safari', 'Unsupported browser: Safari 17'],
]) {
    test(`${name} is told to update instead of hanging`, async ({ browser, baseURL }) => {
        const { text, progress, requests } = await load(browser, baseURL, ua);
        if (!text.includes('This browser is too old to play Quest games.') || !text.includes(expectedText)) {
            throw new Error(`Expected the update message, got: ${text}`);
        }
        // index.html's <link rel="modulepreload"> fetches dotnet.js itself before any script
        // runs; nothing else of the runtime should follow.
        if (requests.some((url) => url.includes('/_framework/') && !/\/dotnet\.js(\?|$)/.test(url))) {
            throw new Error('The .NET runtime should not be downloaded in an unsupported browser');
        }
        if (requests.some((url) => url.includes('/api/game/'))) {
            throw new Error('The game should not be fetched in an unsupported browser');
        }
        const failed = progress.filter((p) => p.get('stage') === 'failed');
        if (failed.length !== 1 || failed[0].get('error') !== expectedError) {
            throw new Error(`Expected one failed report with "${expectedError}", got `
                + JSON.stringify(progress.map((p) => Object.fromEntries(p))));
        }
    });
}
