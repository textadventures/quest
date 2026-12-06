// Runs a link-opening action in a player page as the player's click would. A game's link goes to
// the OS only for a real click (or now and then without one, #3379), so the action is a button's,
// and the button is clicked. The action is set up first (`setUp` assigns window.__action), and the
// button only calls it.
//
// The click is at the button's place (page.mouse), not page.click: after a navigation main refused,
// Playwright waits for one that never comes before it clicks an element.
//
// Waits for the page to have painted first. Chromium drops input to a page that hasn't shown a
// frame yet: main still sees the click (so it counts as the player's), but the page gets no click
// event, so the action never runs. On a slow CI runner a spec that clicks just after the player
// window loads got there first. The first-contentful-paint entry is timed when that frame is
// shown, so once it's there the page takes input; then two more frames put the button on screen.
export async function onClick(page, setUp, arg) {
    await page.evaluate(setUp, arg);
    const box = await page.evaluate(async () => {
        const painted = await new Promise(resolve => {
            const observer = new PerformanceObserver(list => {
                if (list.getEntriesByName('first-contentful-paint').length) {
                    observer.disconnect();
                    resolve(true);
                }
            });
            observer.observe({ type: 'paint', buffered: true });
            setTimeout(() => { observer.disconnect(); resolve(false); }, 10000);
        });
        if (!painted) throw new Error('onClick: the page never painted, so a click would be dropped');
        const button = document.createElement('button');
        button.id = 'run-on-click';
        button.textContent = 'Run';
        button.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647';
        button.onclick = () => { button.remove(); window.__action(); };
        document.body.appendChild(button);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const r = button.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(box.x, box.y);
}
