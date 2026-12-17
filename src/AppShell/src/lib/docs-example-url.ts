// The docs pages' "Open in editor" links (#3314) come to /open?url=<example>. An example opens
// as a local draft, and the editor's Preview then runs its scripts, so only the docs sites' own
// example games are accepted: a link elsewhere can't use /open to put any game it likes in
// front of the user. Both docs sites are accepted whichever editor this is, since a reader may
// follow a stable page's link to the beta editor or the other way round.
// site/public/_headers lets this origin fetch them (CORS).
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
