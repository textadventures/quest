// The docs pages' "Open in editor" links (#3314) come to /open?url=<example>. An example opens
// as a local draft, and the editor's Preview then runs its scripts, so only the docs sites' own
// example games are accepted: a link elsewhere can't use /open to put any game it likes in
// front of the user. Each docs site links to its own channel's editor (site/src/channel.mjs), but
// both are safe to open, so either editor accepts both. A site can be fetched from once its
// build has site/public/_headers (CORS): beta.questviva.com now, questviva.com from 6.2.
const DOCS_HOSTS = new Set(["questviva.com", "beta.questviva.com"]);

// The example's URL, or null when it isn't one of the docs sites' example games.
export function docsExampleUrl(raw: string | null): URL | null {
    if (!raw) return null;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || !DOCS_HOSTS.has(url.hostname) || url.port !== "") return null;
    if (url.username || url.password) return null;
    // URL has already resolved any "..", so the path is what will be fetched. Plain names only
    // (the examples' own are): nothing encoded, so the name is also a safe draft filename.
    if (!/^\/examples\/[\w.-]+\.aslx$/i.test(url.pathname)) return null;
    return url;
}

// The filename the draft is kept under: the last part of the path.
export function docsExampleFilename(url: URL): string {
    return url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
}
