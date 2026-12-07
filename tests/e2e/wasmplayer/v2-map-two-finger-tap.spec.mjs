// A two-finger tap on player UI v2's map, when the game has made it non-interactive
// (setInteractive(false)), is not a click (#3251). Played on fixtures/v2-map-test.aslx (610, so
// v2), which answers clicks with "Clicked x,y.". The second finger used to leave the first one's
// press in place, so each lift clicked and the game's click script ran twice. Also: a pointer
// whose up was lost (the map hidden mid-touch) doesn't turn every later tap into two, and a mouse
// pressed while a finger is down is a pointer of its own, not a stale one.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('v2-map-two-finger-tap', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
        const errors = [];
        page.on('pageerror', (err) => errors.push(String(err)));
        page.on('console', (msg) => {
            if (msg.type() === 'error') errors.push(msg.text());
        });

        await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-map-test.aslx`);
        await page.waitForFunction(() => !document.getElementById('qv-start') && window.canSendCommand
            && document.querySelector('qv-output')?.textContent.includes('A hall.')
            && document.querySelector('[data-qv-part="map"] svg'), null, { timeout: 30000 })
            .catch(() => { throw new Error('the game never started on v2 with its map'); });

        // #3251: a two-finger tap on a non-interactive map, then a one-finger tap. The one-finger
        // tap's click comes after anything the two-finger tap sent, so once it's in, any click from
        // the two-finger tap is too.
        await page.evaluate(() => QuestUI.map.setInteractive(false));
        await page.evaluate(() => {
            const svg = document.querySelector('[data-qv-part="map"] svg');
            const box = svg.getBoundingClientRect();
            const x = box.left + box.width / 2;
            const y = box.top + box.height / 2;
            const fire = (type, pointerId, dx = 0) => svg.dispatchEvent(new PointerEvent(type, {
                pointerId, pointerType: 'touch', isPrimary: pointerId !== 2, clientX: x + dx, clientY: y, bubbles: true, cancelable: true,
            }));
            fire('pointerdown', 1);
            fire('pointerdown', 2, 3);
            fire('pointerup', 2, 3);
            fire('pointerup', 1);
            // A press whose up never came, then a tap: the tap is a new primary pointer
            fire('pointerdown', 7);
            // A mouse pressed while a finger is down is a pointer of its own, not a stale one: it
            // mustn't let the finger's press click
            fire('pointerdown', 9);
            svg.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 20, pointerType: 'mouse', isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true }));
            fire('pointerup', 9);
            svg.dispatchEvent(new PointerEvent('pointerup', { pointerId: 20, pointerType: 'mouse', isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true }));
            fire('pointerdown', 8);
            fire('pointerup', 8);
        });
        await page.waitForFunction(() => window.canSendCommand && document.querySelector('qv-output').textContent.includes('Clicked'),
            null, { timeout: 15000 })
            .catch(() => { throw new Error('the one-finger tap after a lost pointer never clicked'); });
        const clicks = await page.evaluate(() => document.querySelector('qv-output').textContent.split('Clicked').length - 1);
        if (clicks !== 1) throw new Error(`expected only the one-finger tap to click, got ${clicks} clicks`);
        console.log('PASS: a two-finger tap on a non-interactive map is not a click');

        if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
