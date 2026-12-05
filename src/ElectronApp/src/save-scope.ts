// Which games' saves each player page may use (#3268).
//
// A player window runs the game's own JavaScript, which can call
// player-preload.ts's electronGameSaves bridge with any game id. Main can't
// work out the right id by itself: a locally picked game's id comes from its
// file (wasm-player.js's startGame), which only the page has. So the player's
// own boot code claims the ids its page uses, once, in startGame, before the
// game is loaded and any game script can run. Main keeps the first claim a
// page makes and refuses a second one, and refuses any save call before the
// claim or for a game the claim doesn't name. An editor Preview or a docs
// example claims nothing, since it never saves, so a game there can't claim
// for itself.
//
// A claim belongs to one page, and only the page main loaded when it opened
// the window may make one (see ipc/gamesave.ts). A game can send its window to
// another player page, such as /player/?url= with a game it chose, named like
// the game whose saves it wants, and that page's boot code would claim them;
// so any later page in the window is locked, and so is every page of an
// editor Preview.
//
// Kept free of any electron import so test/save-scope.test.ts can run it
// under plain node. Keyed by an object (the window's WebContents in main), so
// a closed window's claim goes with it.
export class SaveScopes<K extends object> {
    private readonly claims = new WeakMap<K, ReadonlySet<string>>();

    // Records the ids this page may use. Throws if the page has claimed already.
    claim(page: K, gameIds: unknown): void {
        if (this.claims.has(page)) {
            throw new Error("This page has already said which games' saves it uses");
        }
        if (!Array.isArray(gameIds) || !gameIds.every((id) => typeof id === "string")) {
            throw new Error("Invalid game ids for saves");
        }
        this.claims.set(page, new Set(gameIds as string[]));
    }

    // Throws unless the page has claimed gameId.
    check(page: K, gameId: unknown): string {
        const claimed = this.claims.get(page);
        if (!claimed) {
            throw new Error("This page hasn't said which games' saves it uses");
        }
        if (typeof gameId !== "string" || !claimed.has(gameId)) {
            throw new Error(`This page may not use the saves of game ${JSON.stringify(gameId)}`);
        }
        return gameId;
    }

    // A new page is loading: the old page's claim no longer applies.
    reset(page: K): void {
        this.claims.delete(page);
    }

    // A page that may not save at all: claims no games, so its own claim and
    // every save call are refused.
    lock(page: K): void {
        this.claims.set(page, new Set());
    }
}
