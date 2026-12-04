import http from "node:http";
import path from "node:path";
import { readFile, stat } from "node:fs/promises";

// Mirrors src/WasmPlayer/dev-server.mjs's mime map — same static-asset serving
// need, just for the three directories deploy-play.yml already produces
// (editor/, AppBundle/, player/) instead of nginx.
const MIME_TYPES: Record<string, string> = {
    ".html": "text/html",
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".wasm": "application/wasm",
    ".json": "application/json",
    ".css": "text/css",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".dat": "application/octet-stream",
    ".blat": "application/octet-stream",
    ".dll": "application/octet-stream",
    ".pdb": "application/octet-stream",
    ".aslx": "application/xml",
};

export interface StaticServerRoots {
    editor: string;
    appBundle: string;
    player: string;
}

export interface StaticServerHandle {
    port: number;
    // Serves only /player/, for the editor's Preview pane: see startStaticServer
    playerPort: number;
    close(): Promise<void>;
}

// spaFallback serves index.html for any path that doesn't match a real file —
// needed for the editor root (SvelteKit adapter-static's client-side routing),
// not for AppBundle/player which are plain asset trees.
async function resolveFile(root: string, urlPath: string, spaFallback: boolean): Promise<string | null> {
    const normalizedRoot = path.normalize(root);
    const relative = urlPath === "/" || urlPath === "" ? "/index.html" : urlPath;
    const filePath = path.normalize(path.join(normalizedRoot, decodeURIComponent(relative)));
    if (filePath !== normalizedRoot && !filePath.startsWith(normalizedRoot + path.sep)) return null;

    try {
        const s = await stat(filePath);
        if (s.isFile()) return filePath;
    } catch {
        // fall through to SPA fallback below
    }

    if (spaFallback) {
        const indexPath = path.join(normalizedRoot, "index.html");
        try {
            await stat(indexPath);
            return indexPath;
        } catch {
            return null;
        }
    }
    return null;
}

type Resolver = (urlPath: string) => Promise<string | null>;

function serve(resolve: Resolver, headers: Record<string, string> = {}): Promise<{ port: number; close(): Promise<void> }> {
    const server = http.createServer((req, res) => {
        void (async () => {
            const urlPath = (req.url ?? "/").split("?")[0] ?? "/";
            try {
                const filePath = await resolve(urlPath);
                if (!filePath) {
                    res.writeHead(404);
                    res.end("Not found");
                    return;
                }

                const data = await readFile(filePath);
                res.writeHead(200, { ...headers, "Content-Type": MIME_TYPES[path.extname(filePath)] ?? "application/octet-stream" });
                res.end(data);
            } catch (err) {
                res.writeHead(500);
                res.end(String(err));
            }
        })();
    });

    return new Promise((resolvePromise, reject) => {
        const onError = (err: NodeJS.ErrnoException) => {
            server.removeListener("listening", onListening);
            reject(err);
        };
        const onListening = () => {
            server.removeListener("error", onError);
            const address = server.address();
            if (!address || typeof address === "string") {
                reject(new Error("Failed to determine static server port"));
                return;
            }
            resolvePromise({
                port: address.port,
                close: () => new Promise((res) => server.close(() => res())),
            });
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(0, "127.0.0.1");
    });
}

function isUnder(urlPath: string, prefix: string): boolean {
    return urlPath === prefix || urlPath.startsWith(prefix + "/");
}

// Two servers, both on 127.0.0.1. The editor, the WASM editor and the player are on `port`. The
// second, `playerPort`, serves only the player, for the editor's Preview pane
// (docs/preview-pane-and-replay.md, decision 5): the editor window loads it as
// http://localhost:<playerPort>, which is another origin and another site from the editor's
// http://127.0.0.1:<port>. So the game in the pane can't reach the editor's window.electronApp,
// and Chromium runs it in a process of its own, so a game starting doesn't freeze the editor.
// Chromium resolves localhost to the loopback addresses itself, and goes on to 127.0.0.1 if
// ::1 refuses the connection.
export async function startStaticServer(roots: StaticServerRoots): Promise<StaticServerHandle> {
    const main = await serve(async (urlPath) => {
        if (isUnder(urlPath, "/AppBundle")) return resolveFile(roots.appBundle, urlPath.slice("/AppBundle".length), false);
        if (isUnder(urlPath, "/player")) return resolveFile(roots.player, urlPath.slice("/player".length), false);
        return resolveFile(roots.editor, urlPath, true);
    }, {
        // Nothing on this port is ever framed. The game in the Preview pane could otherwise frame
        // a page from it, such as the player, inside the editor window, where it would be the same
        // origin as the editor and could reach window.top.electronApp.
        "Content-Security-Policy": "frame-ancestors 'none'",
    });
    let player;
    try {
        player = await serve(async (urlPath) => (isUnder(urlPath, "/player") ? resolveFile(roots.player, urlPath.slice("/player".length), false) : null));
    } catch (err) {
        await main.close();
        throw err;
    }
    return {
        port: main.port,
        playerPort: player.port,
        close: async () => {
            await Promise.all([main.close(), player.close()]);
        },
    };
}
