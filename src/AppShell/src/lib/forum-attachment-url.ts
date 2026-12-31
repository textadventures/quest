// The "Open in editor" links on textadventures.co.uk's forums come to /open?url=<attachment>, for a
// game attached to a post as an .aslx, or as a .zip with its pictures and libraries. Anyone can post
// one, and the editor's Preview runs its scripts, so /open asks before it fetches one, unlike a docs
// example (docs-example-url.ts). Any other address is refused. The file comes from the site's API
// rather than the address its download link has, because that's the one other sites may fetch.

export interface ForumAttachment {
    url: URL;
    // The name it was attached with, safe to keep a draft under
    filename: string;
}

// The attachment, or null when the URL isn't a forum attachment the editor can open.
export function forumAttachment(raw: string | null): ForumAttachment | null {
    if (!raw) return null;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || url.hostname !== "textadventures.co.uk" || url.port !== "") return null;
    if (url.username || url.password) return null;
    // The site adds a key for a post that's waiting for a moderator, which only some people can see
    if (url.search && !/^\?key=[\w-]+$/.test(url.search)) return null;
    // URL has already resolved any "..", so the path is what will be fetched
    const name = /^\/api\/forumattachment\/\d+\/([^/]+\.(?:aslx|zip))$/i.exec(url.pathname)?.[1];
    if (!name) return null;
    try {
        // Characters that can't be in a file name, on any system
        // eslint-disable-next-line no-control-regex
        return { url, filename: decodeURIComponent(name).replace(/[\u0000-\u001f\\/:*?"<>|]/g, "_") };
    } catch {
        return null;
    }
}
