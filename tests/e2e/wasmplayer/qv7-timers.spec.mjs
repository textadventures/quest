// A QV7 game's timers run on the player's clock while a script waits for the player's answer, so a
// question can be timed (docs/qv7/README.md, Where it stands). The engine's side of it is tested in
// src/qv7/test/tutorial.test.ts.
//
// The game is a few lines, packaged here and served in place of a file on the dev server.
//
// Run against the WasmPlayer dev server:
//   node src/WasmPlayer/dev-server.mjs
//   (cd tests/e2e && npx playwright test --project=wasmplayer qv7-timers)
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { packageGame } from '../../../src/qv7/src/node.ts';

const GAME = `game
room cellar
object player in cellar
timer fuse
  interval: 10
  script {
    msg("Bang!")
    player.toolate = true
    DisableTimer(fuse)
  }
command
  pattern: p"cut"
  script {
    EnableTimer(fuse)
    msg("Which wire?")
    answer = GetInput()
    if (player.toolate) {
      msg("Too late for the {answer} wire.")
    }
    else {
      msg("You cut the {answer} wire.")
    }
    DisableTimer(fuse)
  }
`;

function buildGame() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qv7-timers-'));
    try {
        fs.writeFileSync(path.join(dir, 'qv.json'), JSON.stringify({ qv: 700, id: 'c0ffee00-0000-4000-8000-000000000003', title: 'Fuse', version: '1.0' }));
        fs.writeFileSync(path.join(dir, 'game.qv'), GAME);
        return Buffer.from(packageGame(dir));
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
}

test('qv7-timers', async ({ page, baseURL }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const game = buildGame();
    await page.route((url) => url.pathname === '/fuse.qvg', (route) => route.fulfill({ body: game, contentType: 'application/octet-stream' }));
    await page.goto(`${baseURL}/?url=/fuse.qvg`);
    await page.waitForFunction(() => window.QuestVivaTest?.engine === 'qv' && !document.getElementById('qv-start'), null, { timeout: 30000 });

    const output = page.locator('qv-output');
    const input = page.locator('qv-command-bar input:visible').first();
    const send = async (command) => {
        await input.fill(command);
        await input.press('Enter');
        await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
    };
    await page.clock.install();

    // In time.
    await send('cut');
    await expect(output).toContainText('Which wire?');
    await page.clock.runFor(5000);
    await send('red');
    await expect(output).toContainText('You cut the red wire.');

    // Too late: the timer goes off with the question still open.
    await send('cut');
    await page.clock.runFor(11000);
    await expect(output).toContainText('Bang!');
    await send('blue');
    await expect(output).toContainText('Too late for the blue wire.');

    expect(errors).toEqual([]);
});
