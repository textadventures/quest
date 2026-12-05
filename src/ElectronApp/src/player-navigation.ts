// Where a player window may navigate to. Player windows load the player from
// the static server and get player-preload.ts's bridges (game saves,
// transcripts, player settings). A preload runs on every page a window loads,
// so if game JavaScript sent the window to another site, that site would get
// the bridges too. A player window only ever needs the player's own pages:
// anything under the static server's /player/ on the origin it was opened on.
//
// Kept free of any electron import so test/player-navigation.test.ts can run
// it under plain node.
export function isPlayerNavigationAllowed(url: string, origin: string): boolean {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return false;
    }
    return parsed.origin === origin && parsed.pathname.startsWith("/player/");
}
