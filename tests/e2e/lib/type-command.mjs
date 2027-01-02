// Types a command into the legacy player UI and presses Enter, all in one page task.
//
// page.fill() followed by page.press('Enter') loses the command now and then. Every
// 250ms the legacy UI (jquery.inview, in legacy/playercore.js) checks whether the
// command box is on screen, and blurs it if not, so that the spacebar scrolls the page.
// A turn that prints more than a screenful pushes the box off the bottom, so that blur
// lands just as a spec types its next command. If it falls between Playwright focusing
// the box and pressing the key, Enter goes to <body>: the command stays in the box and
// its turn never starts. Nothing can blur the box in the middle of one page task.
export async function typeCommand(page, command, { timeout = 15000 } = {}) {
    // canSendCommand is true from the moment player.js loads, before the game has begun, and
    // while a synchronous sound holds the turn. The box is hidden in both cases.
    await page.waitForSelector('#txtCommand', { state: 'visible', timeout });
    // A turn's output is on screen before the turn itself returns: SendCommand flushes
    // it, then yields before canSendCommand flips back to true. runCommand silently drops
    // a command typed in that gap, so seeing the last turn's text isn't enough.
    await page.waitForFunction(() => window.canSendCommand === true, null, { timeout });
    const leftOver = await page.evaluate((text) => {
        const box = document.getElementById('txtCommand');
        box.focus();
        box.value = text;
        // legacy's keyPressCode reads keyCode.
        box.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true,
        }));
        return box.value;
    }, command);
    // runCommand clears the box as it accepts a command, so text still there means it was
    // refused, and whatever the spec waits for next would never come.
    if (leftOver !== '') {
        throw new Error(`the player refused the command "${command}" (still in the box: ${JSON.stringify(leftOver)})`);
    }
}
