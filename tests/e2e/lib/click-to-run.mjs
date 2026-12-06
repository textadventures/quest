// Runs a link-opening action in a player page as the player's click would. A game's link goes to
// the OS only for a real click (or now and then without one, #3379), so the action is a button's,
// and the button is clicked. The action is set up first (`setUp` assigns window.__action), and the
// button only calls it.
//
// The click is at the button's place (page.mouse), not page.click: after a navigation main refused,
// Playwright waits for one that never comes before it clicks an element.
//
// Waits for the page to paint a frame with the button in it first. Chromium drops input to a page
// that hasn't painted yet: main still sees the click (so it counts as the player's), but the page
// gets no click event, so the action never runs. On a slow CI runner a spec that clicks just
// after the player window loads got there first.
export async function onClick(page, setUp, arg) {
    await page.evaluate(setUp, arg);
    const box = await page.evaluate(async () => {
        const button = document.createElement('button');
        button.id = 'run-on-click';
        button.textContent = 'Run';
        button.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647';
        button.onclick = () => { button.remove(); window.__action(); };
        document.body.appendChild(button);
        // The second frame's callback runs once the first, with the button, has gone out. A
        // window the OS counts as hidden runs no frames, so this gives up after a second.
        await new Promise(resolve => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
            setTimeout(resolve, 1000);
        });
        const r = button.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(box.x, box.y);
}
