// The page that plays the docs' example games (#2338): /demo/?url=/examples/<game>.aslx&embed=1.
// QuestDemo.astro puts it in an iframe.
//
// It's WasmPlayer's own index.html from a published release, with a <base href> so the player
// loads from jsDelivr, as PlayerExport (src/PlayerCore/PlayerExport.cs) makes a single-file
// export. The site hosts no copy of the runtime. The game comes from this site, which the player
// fetches by the page's own address, not the <base>.
//
// The release is the npm dist-tag for this site's channel: `beta` on beta.questviva.com, `latest`
// on questviva.com. A dist-tag only ever names a version that's already published, which VERSION
// in the repo doesn't: a release PR's merge changes it minutes before npm-publish finishes. The
// demo moves to a new release the next time the site is built. QV_DEMO_PLAYER_VERSION overrides
// it, for example to try an unreleased player.

/* global fetch, setTimeout */
import process from "node:process";
import { betaSite } from "./channel.mjs";

const packageName = "@textadventures/quest-viva-wasmplayer";

// Fetches with a few retries, so a moment's network trouble doesn't fail the build. A failure that
// lasts still does: a demo page that can't play would ship broken examples on every page.
// waitForCdn: a 404 is retried too, for 75 seconds in all. jsDelivr answers 404 for a version
// until it has synced it from npm, which takes up to a minute after the publish, and a site
// build in that window (say, one started by the push that released it) would otherwise fail.
// A version that doesn't exist, such as a mistyped QV_DEMO_PLAYER_VERSION, fails after that wait.
async function fetchWithRetry(url, options, { waitForCdn = false } = {}) {
    const attempts = waitForCdn ? 6 : 3;
    const delay = waitForCdn ? 5000 : 1000;
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            const response = await fetch(url, options);
            if (response.ok) return response;
            lastError = new Error(`HTTP ${response.status} for ${url}`);
            if (response.status < 500 && !(waitForCdn && response.status === 404)) break;
        } catch (err) {
            lastError = err;
        }
        if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, attempt * delay));
    }
    throw new Error(`Demo page: ${lastError?.message ?? lastError}`);
}

// Compares two versions as semver orders them: a prerelease comes before its release.
function compareVersions(a, b) {
    const parse = (v) => {
        const [core, pre] = v.split("-", 2);
        return { core: core.split(".").map(Number), pre: pre?.split(".") ?? [] };
    };
    const x = parse(a), y = parse(b);
    for (let i = 0; i < 3; i++) {
        if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
    }
    if (!x.pre.length || !y.pre.length) return y.pre.length - x.pre.length;
    for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
        if (x.pre[i] === undefined) return -1;
        if (y.pre[i] === undefined) return 1;
        const [m, n] = [Number(x.pre[i]), Number(y.pre[i])];
        if (!Number.isNaN(m) && !Number.isNaN(n)) {
            if (m !== n) return m - n;
        } else if (x.pre[i] !== y.pre[i]) {
            return x.pre[i] < y.pre[i] ? -1 : 1;
        }
    }
    return 0;
}

// The beta site's player is the newer of `beta` and `latest`: once a release goes stable, `beta`
// stays on its last prerelease until the next one.
export function pickDemoVersion(distTags, beta) {
    const { latest, beta: prerelease } = distTags ?? {};
    if (!beta || !prerelease) return latest;
    if (!latest) return prerelease;
    return compareVersions(prerelease, latest) > 0 ? prerelease : latest;
}

export async function demoPlayerVersion() {
    const pinned = process.env.QV_DEMO_PLAYER_VERSION;
    if (pinned) return pinned;
    const response = await fetchWithRetry(`https://registry.npmjs.org/${packageName}`, {
        headers: { accept: "application/vnd.npm.install-v1+json" },
    });
    const version = pickDemoVersion((await response.json())["dist-tags"], betaSite);
    if (!version) throw new Error(`npm registry: ${packageName} has no "latest" dist-tag`);
    return version;
}

export function demoPlayerBase(version) {
    return `https://cdn.jsdelivr.net/npm/${packageName}@${version}/`;
}

// Each rewrite throws if its pattern doesn't match, as PlayerExport's do: a page left unchanged
// would look right and not play.
function replaceOrFail(html, pattern, replacement, what) {
    if (!pattern.test(html)) throw new Error(`Demo page: the player's index.html has no ${what}`);
    return html.replace(pattern, replacement);
}

// This page is on the docs' own origin, and a game can run any JavaScript (JS.eval, its own
// scripts). So it plays only this site's own examples: ?url= must name a file under /examples/ on
// this origin, and nothing else may say what to play (?id=, ?source=). Anything else stops the page
// before the player's scripts run. First in <head>, so it runs before any of them.
const guardScript = `    <script type="text/javascript">
        (function () {
            var params = new URLSearchParams(location.search);
            var ok = params.has("url");
            params.forEach(function (value, key) {
                if (key !== "url" && key !== "embed" && key !== "demo" && key !== "scheme") ok = false;
            });
            if (ok) {
                try {
                    var game = new URL(params.get("url"), location.href);
                    ok = game.origin === location.origin && game.pathname.indexOf("/examples/") === 0
                        && game.pathname.indexOf("..") === -1;
                } catch (e) { ok = false; }
            }
            if (!ok) {
                window.stop();
                location.replace("/");
            }
        })();
    </script>`;

/** Turns the player's index.html, as published at `base`, into the demo page. */
export function buildDemoPage(template, base) {
    let html = template;
    html = replaceOrFail(html, /<head>/, `<head>\n    <base href="${base}" />\n${guardScript}`, "<head> tag");
    // Example games are for reading beside the docs page that frames them, not on their own.
    html = replaceOrFail(html, /<title>[^<]*<\/title>/,
        "<title>Quest Viva example</title>\n    <meta name=\"robots\" content=\"noindex\" />", "<title> tag");
    // The player's link-preview tags describe play.questviva.com.
    html = html.replace(/^[ \t]*<meta (?:name="description"|property="og:[^"]*"|name="twitter:[^"]*")[^>]*\/>\r?\n/gm, "");
    // quest-config.js configures a hosted player (API root, default game); the demo uses neither.
    html = replaceOrFail(html, /^[ \t]*<script[^>]*src="quest-config\.js(?:\?[^"]*)?"[^>]*><\/script>\r?\n/m, "",
        "quest-config.js tag");
    // A stylesheet from the CDN needs crossorigin for scripts to read its cssRules (#2192).
    for (const stylesheet of ["chrome.css", "fonts/fonts.css"]) {
        const escaped = stylesheet.replace(/[.]/g, "\\.");
        html = replaceOrFail(html, new RegExp(`(<link [^>]*href="${escaped}(?:\\?[^"]*)?"[^>]*?) />`),
            "$1 crossorigin=\"anonymous\" />", `${stylesheet} stylesheet link`);
    }
    // Notes about the player shell's own implementation.
    html = html.replace(/[ \t]*<!--[\s\S]*?-->\r?\n?/g, "");
    return html;
}

export async function fetchDemoPage() {
    const base = demoPlayerBase(await demoPlayerVersion());
    const response = await fetchWithRetry(base + "index.html", undefined, { waitForCdn: true });
    return buildDemoPage(await response.text(), base);
}
