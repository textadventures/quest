// Which URLs the app may hand to shell.openExternal. Electron's security
// checklist says never to pass untrusted content to it: it opens any URL with
// whatever the OS registers for its scheme, so a game's window.open of a
// file: path would launch that file, and a custom scheme would start whatever
// app handles it. Game JavaScript runs in the player windows, so a URL from a
// game is untrusted. Only web pages and mail links go out; everything else is
// dropped. A mail link may set only the usual fields: some mail clients have
// attached a local file named by an attach= or attachment= field.
//
// Kept free of any electron import so test/external-url.test.ts can run it
// under plain node.
const WEB_PROTOCOLS = new Set(["http:", "https:"]);
const MAILTO_FIELDS = new Set(["to", "cc", "bcc", "subject", "body"]);

export function isSafeExternalUrl(url: unknown): url is string {
    if (typeof url !== "string") return false;
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return false;
    }
    if (WEB_PROTOCOLS.has(parsed.protocol)) return true;
    if (parsed.protocol !== "mailto:") return false;
    for (const field of parsed.searchParams.keys()) {
        if (!MAILTO_FIELDS.has(field.toLowerCase())) return false;
    }
    return true;
}
