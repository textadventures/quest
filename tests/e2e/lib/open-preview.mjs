// Opens the editor's Preview from its toolbar, for the appshell specs.
//
// mode 'pane' (the default, as in the editor) clicks Preview and returns the Preview pane's frame
// (a Playwright Frame, which has the Page methods most specs use: locator, evaluate,
// waitForFunction, waitForSelector). Wait for the game in it as on a page.
//
// mode 'tab' opens it in a tab of its own and returns that Page. Use it where a spec needs a page
// (its console, its own keyboard, closing it) or tests the tab.
//
// The Preview button opens the Preview where it was last opened (#3402), and its menu offers the
// other place: so each mode clicks whichever of the two opens the Preview there, which also makes
// that the button's choice from then on, as it does for an author.
//
// clickPreview is how the Preview is opened, for a spec that clicks something else that opens
// it (a walkthrough's Play or Record): by default, the toolbar's Preview button.
export async function openPreview(page, { mode = 'pane', clickPreview } = {}) {
    const opensTab = await page.locator('button[title="Preview game in a new tab"]').count() > 0;
    if (mode === 'tab') {
        const [preview] = await Promise.all([
            page.context().waitForEvent('page'),
            (async () => {
                if (opensTab) {
                    await page.click('button[title="Preview game in a new tab"]');
                } else {
                    await page.click('button[title="More ways to preview"]');
                    await page.getByRole('menuitem', { name: 'Open in new tab' }).click();
                }
            })(),
        ]);
        return preview;
    }
    // A Preview that's already open restarts in its frame, but a walkthrough loads a new frame,
    // so wait for whichever frame is there once the click has happened.
    const before = await page.$('.preview-pane iframe');
    await (clickPreview ? clickPreview()
        : opensTab ? (async () => {
            await page.click('button[title="More ways to preview"]');
            await page.getByRole('menuitem', { name: 'Open in the Preview pane' }).click();
        })()
        : page.click('button[title="Preview game"]'));
    const handle = await page.waitForSelector('.preview-pane iframe', { timeout: 30000 });
    if (before && clickPreview) {
        await page.waitForFunction((old) => document.querySelector('.preview-pane iframe') !== old, before, { timeout: 10000 })
            .catch(() => { throw new Error('The Preview pane kept its frame: a walkthrough should load a fresh one'); });
        return (await page.waitForSelector('.preview-pane iframe')).contentFrame();
    }
    return handle.contentFrame();
}
