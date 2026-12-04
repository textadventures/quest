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

/* global fetch */
import process from "node:process";
import { betaSite } from "./channel.mjs";

const packageName = "@textadventures/quest-viva-wasmplayer";

export async function demoPlayerVersion() {
    const pinned = process.env.QV_DEMO_PLAYER_VERSION;
    if (pinned) return pinned;
    const tag = betaSite ? "beta" : "latest";
    const response = await fetch(`https://registry.npmjs.org/${packageName}`, {
        headers: { accept: "application/vnd.npm.install-v1+json" },
    });
    if (!response.ok) throw new Error(`npm registry: HTTP ${response.status} for ${packageName}`);
    const version = (await response.json())["dist-tags"]?.[tag];
    if (!version) throw new Error(`npm registry: ${packageName} has no "${tag}" dist-tag`);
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

/** Turns the player's index.html, as published at `base`, into the demo page. */
export function buildDemoPage(template, base) {
    let html = template;
    html = replaceOrFail(html, /<head>/, `<head>\n    <base href="${base}" />`, "<head> tag");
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
    const response = await fetch(base + "index.html");
    if (!response.ok) throw new Error(`Demo page: HTTP ${response.status} for ${base}index.html`);
    return buildDemoPage(await response.text(), base);
}
