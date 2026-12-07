// Two fixes to player UI v2's map renderer (map/renderer.ts), checked by playing
// fixtures/v2-map-test.aslx (610, so v2), which answers clicks with "Clicked x,y.":
//
// - On a map the game has made non-interactive (setInteractive(false)), a two-finger tap is not a
//   click (#3251). The second finger used to leave the first one's press in place, so each lift
//   clicked and the game's click script ran twice.
//   A pointer whose up was lost (the map hidden mid-touch) doesn't turn every later tap into two.
// - Ids and class names inside two loaded SVG pictures don't collide (#3252). Each picture's get a
//   prefix of their own, and its references follow them (url(#…), also in upper case and in a
//   <style>, href="#…", begin="id.end", aria-labelledby, and .class and #id selectors), so two
//   pictures that both use id="g" and class="st0", as Illustrator writes them, each keep their own.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('v2-map-touch-and-svg-ids', async ({ baseURL }) => {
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

        // #3252: two pictures with the same ids inside.
        const picture = (colour) => `<svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink' viewBox='0 0 10 10'>`
            + `<defs><linearGradient id='g'><stop offset='0' stop-color='${colour}'/></linearGradient>`
            + `<circle id='dot' cx='5' cy='5' r='2'/></defs>`
            + `<style>.st0{fill:url(#g)} #dot{opacity:.5}</style>`
            + `<rect width='10' height='10' fill='url(#g)' style='stroke: URL("#g")'/>`
            + `<rect class='st0' width='5' height='5'/>`
            + `<title id='t'>${colour}</title><circle aria-labelledby='t' r='1'><animate id='first' attributeName='r' to='2' dur='1s'/>`
            + `<animate attributeName='r' to='1' dur='1s' begin='first.end'/></circle>`
            + `<use href='#dot'/><use xlink:href='#dot'/></svg>`;
        await page.evaluate(([red, blue]) => {
            QuestUI.map.loadSvg(red, 'red');
            QuestUI.map.loadSvg(blue, 'blue');
        }, [picture('red'), picture('blue')]);
        await page.waitForFunction(() => document.querySelectorAll('[data-qv-part="map"] svg defs symbol').length >= 2, null, { timeout: 10000 })
            .catch(() => { throw new Error('the two pictures were never loaded'); });
        const symbols = await page.evaluate(() => [...document.querySelectorAll('[data-qv-part="map"] svg defs symbol')].slice(-2).map((symbol) => {
            const target = (ref) => {
                const element = ref && document.getElementById(ref);
                return element ? { inside: symbol.contains(element), tag: element.localName, colour: element.querySelector('stop')?.getAttribute('stop-color') ?? null } : null;
            };
            const rect = symbol.querySelector('rect');
            // The computed style gives the url with the page's address in front of the #
            const urlId = (value) => /url\(\s*["']?[^"')\s#]*#([^"')\s]+)/i.exec(value ?? '')?.[1];
            const circle = symbol.querySelector('circle[aria-labelledby]');
            const later = symbol.querySelector('animate[begin]');
            return {
                fill: target(urlId(rect.getAttribute('fill'))),
                stroke: target(urlId(rect.getAttribute('style'))),
                // A <style> applies to the whole page, so the class rule is matched as the page sees it
                styled: target(urlId(getComputedStyle(symbol.querySelector('rect[class]')).fill)),
                label: target(circle.getAttribute('aria-labelledby'))?.inside && document.getElementById(circle.getAttribute('aria-labelledby')).textContent,
                begins: target(later.getAttribute('begin').replace(/\.end$/, ''))?.tag,
                uses: [...symbol.querySelectorAll('use')].map((use) =>
                    target((use.getAttribute('href') ?? use.getAttributeNS('http://www.w3.org/1999/xlink', 'href'))?.slice(1))),
            };
        }));
        for (const [i, colour] of ['red', 'blue'].entries()) {
            const s = symbols[i];
            for (const [what, t] of [['fill', s.fill], ['style URL()', s.stroke], ['.st0 rule', s.styled]]) {
                if (!t?.inside || t.colour !== colour) {
                    throw new Error(`the ${colour} picture's ${what} doesn't point at its own gradient: ${JSON.stringify(s)}`);
                }
            }
            if (s.label !== colour || s.begins !== 'animate') {
                throw new Error(`the ${colour} picture's aria-labelledby or begin doesn't point inside it: ${JSON.stringify(s)}`);
            }
            if (s.uses.length !== 2 || !s.uses.every((t) => t?.inside && t.tag === 'circle')) {
                throw new Error(`the ${colour} picture's <use> elements don't point at its own circle: ${JSON.stringify(s)}`);
            }
        }
        console.log('PASS: each loaded picture keeps its own ids and references');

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
