// Shared editor-preview handoff for the WasmPlayer e2e scripts: plays the part
// AppShell's previewInWasmPlayer() plays for a real ?source=editor window,
// handing a fixture game to the player over its handoff channel: a
// 'quest-preview:<token>' BroadcastChannel, named after a token added to the
// preview URL (#3359; the player refuses a Preview without one).
//
// The player posts 'ready' exactly once, as soon as its boot script runs, and a
// BroadcastChannel drops any message sent while nobody is listening rather than
// queueing it. AppShell is safe because it opens the window and creates its
// channel in the same task. The scripts used to start the sender's listener
// with an un-awaited page.evaluate() and navigate the preview page straight
// after, so nothing guaranteed the listener was live before the player booted:
// if the evaluate lost that race, 'ready' was missed and the script waited on
// it forever. That's how nightly run 41435260262 sat silent in
// wasmplayer/autoscroll.spec.mjs for six hours until GitHub cancelled it.
//
// So this awaits the listener's setup before navigating, and puts a time limit
// on the wait for the handoff itself.
//
// It keeps answering the player's 'game-request' (sent when the Preview
// restarts) with the same game, as the editor does with the game as it is then.
// With `resourceBaseUrl`, it also answers 'resource-request' as the editor does: with
// the file from beside the game as a data URL, or null when there's no such file.

/**
 * Hand the game at `fixtureUrl` to the player loaded at `previewUrl`.
 * `senderPage` must already be on a same-origin page (any page of the dev server).
 * Returns the handoff token, which names the channel (`quest-preview:<token>`).
 */
export async function handOffPreviewGame(senderPage, previewPage, { previewUrl, fixtureUrl, filename, resourceBaseUrl = null, timeout = 30000 }) {
    const handoff = newHandoffToken();
    await senderPage.evaluate(({ url, filename, resourceBaseUrl, channelName }) => {
        const bc = new BroadcastChannel(channelName);
        const ready = new Promise((resolve) => {
            bc.onmessage = ({ data }) => {
                if (data.type === 'ready') resolve();
            };
        });
        window.__questPreviewHandoff = (async () => {
            const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
            await ready;
            bc.onmessage = async ({ data }) => {
                if (data.type === 'game-request') {
                    bc.postMessage({ type: 'game', requestId: data.id, bytes, filename });
                } else if (data.type === 'resource-request' && resourceBaseUrl) {
                    // Any failure is "not found", so the player never waits out its timeout.
                    let dataUrl = null;
                    try {
                        const response = await fetch(resourceBaseUrl + encodeURIComponent(data.name));
                        if (response.ok) {
                            const blob = await response.blob();
                            dataUrl = await new Promise((resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(reader.result);
                                reader.onerror = () => reject(reader.error);
                                reader.readAsDataURL(blob);
                            });
                        }
                    } catch { /* null */ }
                    bc.postMessage({ type: 'resource-response', id: data.id, dataUrl });
                }
            };
            bc.postMessage({ type: 'game', bytes, filename });
        })();
    }, { url: fixtureUrl, filename, resourceBaseUrl, channelName: `quest-preview:${handoff}` });

    await previewPage.goto(withHandoff(previewUrl, handoff));

    await senderPage.evaluate((timeout) => Promise.race([
        window.__questPreviewHandoff,
        new Promise((_, reject) => setTimeout(
            () => reject(new Error(`editor-preview handoff timed out after ${timeout}ms (no 'ready' from the player)`)),
            timeout)),
    ]), timeout);
    return handoff;
}

// A random handoff token, as AppShell's handoff-token.ts makes one.
export function newHandoffToken() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}

// The URL with ?handoff=<token> (or &handoff=) added.
export function withHandoff(url, handoff) {
    const u = new URL(url);
    u.searchParams.set('handoff', handoff);
    return u.href;
}
