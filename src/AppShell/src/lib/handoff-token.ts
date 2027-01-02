// A token that names the BroadcastChannel a game is handed to a new player window or tab over:
// a local game from the Play tab (filesystem/local-play.ts, #3352) or the editor's Preview in a
// new tab (editor-store.ts, #3359). Every player page is on the same origin as the page that
// opens it, and a BroadcastChannel reaches every page of an origin, so a fixed name would let a
// game in another window answer the new one's 'ready' with a game of its own, or send 'ready'
// itself and be handed the game and the files beside it. The token goes only into the new page's
// URL (?handoff=), so no other page can find the channel.
//
// 128 random bits as hex. getRandomValues rather than randomUUID, which only exists in a secure
// context, and a self-hosted player may be served over plain http.
export function newHandoffToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
