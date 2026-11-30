// Single source of truth for links out to the documentation site
// (questviva.com — the Astro/Starlight project in site/).
//
// Each release channel has its own docs site: questviva.com is built from the
// stable release branch, beta.questviva.com from main. A beta build of the
// editor (play-beta.questviva.com, Quest Viva Beta) sets PUBLIC_BETA_DOCS so
// its help links go to the beta docs, which document what that editor does.
// docs-index.generated.ts is built from this branch's site/, so either way the
// links are checked against the pages on the site they point to. See "Docs
// site" in docs/release-channels.md.
//
// questviva.com's root is a marketing splash (site/src/content/docs/index.mdx,
// template: splash), so it's the wrong landing spot for someone who clicked
// "Documentation" from inside the app — that page's own Documentation action
// points at /intro, and so do we.
//
// Sibling hard-coded link: src/ElectronApp/src/main.ts's Help menu. It's a
// separate build (Electron main process) with no import path into AppShell, so
// it stays duplicated rather than shared.

import { PUBLIC_BETA_DOCS } from "$app/env/public";
import { DOCS_INDEX } from "./docs-index.generated";

const DOCS_BASE_URL = PUBLIC_BETA_DOCS === "true" ? "https://beta.questviva.com" : "https://questviva.com";

// Trailing slashes are deliberate: the site builds to directory-style routes,
// so questviva.com/intro answers 308 -> /intro/. Linking to the canonical form
// saves every click a redirect hop.
function docsUrl(path: string): string {
    return `${DOCS_BASE_URL}${path}/`;
}

/** Documentation home — the reference/guide entry point, not the splash page. */
export const DOCS_URL = docsUrl("/intro");

/** Step-by-step "build your first game" walkthrough, for first-time authors. */
export const DOCS_TUTORIAL_URL = docsUrl("/tutorial/tutorial-introduction");

/** The desktop app's download page, for when the browser can't keep local drafts. */
export const DOCS_DOWNLOAD_URL = docsUrl("/download");

/** What changes when the editor saves a game made with an older Quest version. */
export const DOCS_ASL_VERSIONS_URL = docsUrl("/reference/asl-versions");

/** What to use instead of code that changes the classic interface, for the legacy-UI banner. */
export const DOCS_MOVING_FROM_CLASSIC_URL = docsUrl("/customise/moving-from-classic");

/**
 * Absolute URL for a site-relative documentation path, as stored in a
 * <helpurl> in the editor definitions (e.g. "/howto/rooms/exits/"). Paths are
 * stored with their trailing slash so this adds no redirect hop; CI checks
 * that each one resolves to a built page.
 */
export function docsUrlForPath(path: string): string {
    return `${DOCS_BASE_URL}${path}`;
}

/**
 * Where an editor tab's <helpurl> links to: a site-relative path is a page on
 * this docs site (Core's are all of this kind), and an http(s) URL is used as
 * it is, which is how a library points at its own documentation. Anything else
 * (a javascript: URL, say) gets no link.
 */
export function helpUrlHref(helpUrl: string): string | null {
    if (helpUrl.startsWith("/") && !helpUrl.startsWith("//")) return docsUrlForPath(helpUrl);
    return /^https?:\/\//i.test(helpUrl) ? helpUrl : null;
}

/**
 * The command's name as an author would write it in code — the editor keyword
 * minus the "(function)" marker that distinguishes a function call from a
 * built-in script command. "(function)MoveObject" -> "MoveObject", "msg" -> "msg".
 */
export function scriptKeywordName(keyword: string): string {
    return keyword.startsWith("(function)") ? keyword.slice("(function)".length) : keyword;
}

/**
 * Documentation URL for a script editor keyword (a script's <appliesto> value,
 * e.g. "msg" or "(function)OutputTextNoBr"), or null when that command has no
 * reference entry at all (see build-docs-index.mjs's `unmatched`/`undocumented`
 * reporting for why a given keyword might still be missing).
 *
 * isGamebook picks between the two same-named functions where the gamebook and
 * Text Adventure page APIs collide (AddPageLink and friends).
 */
export function docsUrlForScriptKeyword(keyword: string | undefined, isGamebook: boolean): string | null {
    if (!keyword) return null;
    const entry = DOCS_INDEX[keyword];
    if (!entry) return null;
    return `${DOCS_BASE_URL}${isGamebook && entry.gamebookPath ? entry.gamebookPath : entry.path}`;
}
