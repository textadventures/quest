// In Firefox, "Warn before closing a game that isn't backed up" starts on (backup-warning-store.ts).
// Firefox can be set to delete every site's data when it closes, which a page can't detect, and
// that deletes the setting along with the drafts, so it has to be on before anything is stored.
// Turning it off is kept. (backup-tracking.spec.mjs checks the warning itself, in Chromium, where
// the setting starts off.)
import { test } from '@playwright/test';
import { firefox } from 'playwright';

test('backup-warning-default', async ({ baseURL }) => {
    const browser = await firefox.launch();
    const page = await browser.newPage();
    try {
        const toggle = page.getByRole('checkbox', { name: 'Warn before closing a game that isn\'t backed up' });
        async function openSettings() {
            await page.goto(`${baseURL}/open`, { waitUntil: 'domcontentloaded', timeout: 60000 });
            await page.getByRole('button', { name: 'Settings' }).first().click({ timeout: 30000 });
            await toggle.waitFor({ state: 'attached', timeout: 10000 });
        }

        await openSettings();
        if (!(await toggle.isChecked())) throw new Error('The warning starts off in Firefox');

        await page.getByText('Warn before closing a game that isn\'t backed up').click();
        // The switch reports the change a moment after the click.
        await page.waitForFunction(() => localStorage.getItem('questviva-warn-close-without-backup') === 'false', null, { timeout: 5000 })
            .catch(() => { throw new Error('Clicking the switch did not store the warning as off'); });
        if (await toggle.isChecked()) throw new Error('The switch still shows on after turning the warning off');

        await openSettings();
        if (await toggle.isChecked()) throw new Error('Turning the warning off was not kept');
    } finally {
        await browser.close();
    }
});
