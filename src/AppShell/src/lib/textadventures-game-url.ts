// Links on textadventures.co.uk that open a game in this editor come to /open?url=<address>:
// - "forum": the "Open in editor" link beside a game attached to a forum post, as an .aslx, or as a
//   .zip with its pictures and libraries;
// - "account": the "Open in new editor" button beside a game that its author made in the site's own
//   online editor, which is on Quest Viva 6.0. It's a .zip of the game's folder.
// Anyone can post a file on the forums, and anyone can pass on a link to a game of their own, and the
// editor's Preview runs a game's scripts. So /open asks before it fetches either, unlike a docs example
// (docs-example-url.ts). Any other address is refused. The file comes from the site's API rather than
// the address its download link has, because that's the one other sites may fetch.

export interface TextAdventuresGame {
    kind: "forum" | "account";
    url: URL;
    // The file's own name, safe to keep a draft under
    filename: string;
}

const KEY = /^\?key=[\w-]+$/;

// The game, or null when the URL isn't one the editor can open.
export function textAdventuresGame(raw: string | null): TextAdventuresGame | null {
    if (!raw) return null;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || url.hostname !== "textadventures.co.uk" || url.port !== "") return null;
    if (url.username || url.password) return null;
    // URL has already resolved any "..", so the path is what will be fetched
    const forumName = /^\/api\/forumattachment\/\d+\/([^/]+\.(?:aslx|zip))$/i.exec(url.pathname)?.[1];
    const accountName = /^\/api\/editorgame\/\d+\/([^/]+\.zip)$/i.exec(url.pathname)?.[1];
    const name = forumName ?? accountName;
    if (!name) return null;
    // A forum post that's waiting for a moderator has a key, which only some people are given. A
    // game in someone's account always has one, as only they can open it.
    if (!KEY.test(url.search) && (accountName || url.search)) return null;
    try {
        return {
            kind: accountName ? "account" : "forum",
            url,
            // Characters that can't be in a file name, on any system
            // eslint-disable-next-line no-control-regex
            filename: decodeURIComponent(name).replace(/[\u0000-\u001f\\/:*?"<>|]/g, "_"),
        };
    } catch {
        return null;
    }
}
