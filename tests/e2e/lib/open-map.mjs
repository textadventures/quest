// Shows or hides the editor's map (MapPanel). A game can open with it already showing
// (map-open-store.ts in AppShell: a new game does), so the toolbar's Map button is only clicked
// when it needs to change. Specs that measure the properties at a set width hide it first, as the
// map beside them takes some of that width.
async function setMap(page, open) {
    const button = page.locator('button.toolbar-map-btn');
    await button.waitFor({ timeout: 60000 });
    if ((await button.getAttribute('aria-pressed') === 'true') !== open) await button.click();
    await page.locator('.map-panel').waitFor({ state: open ? 'visible' : 'detached', timeout: 10000 });
}

export const openMap = page => setMap(page, true);
export const closeMap = page => setMap(page, false);
