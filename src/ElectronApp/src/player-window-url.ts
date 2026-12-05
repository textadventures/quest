// The page a new player window opens (ipc/player.ts's player:openWindow).
// Kept free of any electron import so test/player-window-url.test.ts can run
// it under plain node.

export interface PlayerWindowRequest {
    // Catalog game (textadventures.co.uk id) vs. a locally-picked file whose
    // bytes/resource-request handling local-play.ts hands over the
    // BroadcastChannel once this window signals 'ready' — see wasm-player.js's
    // `source=local` boot branch.
    id?: string;
    // A local game's handoff token: the BroadcastChannel the opener hands the
    // game over is named after it, and only the new window learns it, from
    // its URL (#3352). See wasm-player.js's `source=local` boot branch.
    handoff?: string;
}

// A random token (local-play.ts's newHandoffToken gives 32 hex digits), so it
// can go in the URL as it is and no other window can guess it.
const HANDOFF_TOKEN = /^[A-Za-z0-9-]{16,64}$/;

// Null for a request that names neither: a local game with no token (or a bad
// one) would wait on a channel any window could answer, so it isn't opened.
export function playerWindowUrl(origin: string, request: unknown): string | null {
    const req = (request ?? {}) as PlayerWindowRequest;
    if (typeof req.id === "string" && req.id !== "") {
        return `${origin}/player/?id=${encodeURIComponent(req.id)}`;
    }
    if (typeof req.handoff === "string" && HANDOFF_TOKEN.test(req.handoff)) {
        return `${origin}/player/?source=local&handoff=${req.handoff}`;
    }
    return null;
}
