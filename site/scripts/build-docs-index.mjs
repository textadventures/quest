#!/usr/bin/env node
// Generates src/AppShell/src/lib/docs-index.generated.ts, which carries two
// maps the editor needs from the docs:
//
//   DOCS_INDEX       script editor keyword (the <appliesto> value in
//                    src/Engine/Core/CoreEditor*.aslx) -> the documentation
//                    page + anchor describing it, for deep-linking each
//                    script command into questviva.com
//   HELP_PAGE_TITLES documentation path -> that page's title, so an element
//                    editor tab's help link can name the guide it opens
//                    instead of showing a bare "?"
//
// Generated rather than hand-maintained because the mapping is mechanical: the
// docs already use "## Name" headings whose anchors match the keyword. Sibling
// script check-function-docs.mjs makes CI fail if a Core.aslx function has no
// such heading, so this index stays complete by construction.
//
// Run from repo root or from site/:
//   node site/scripts/build-docs-index.mjs           # rewrite the generated file
//   node site/scripts/build-docs-index.mjs --check   # fail if it's out of date

import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..", "..");

const coreDir = join(repoRoot, "src", "Engine", "Core");
const docsDir = join(repoRoot, "site", "src", "content", "docs");
const outPath = join(repoRoot, "src", "AppShell", "src", "lib", "docs-index.generated.ts");

// Where the function reference lives, as a site slug. Not top-level /functions/:
// Cloudflare Pages reserves a root `functions` directory for Pages Functions and
// excludes it from static assets entirely, so every page there 404'd in
// production until it moved (see site/public/_redirects).
const FUNCTIONS_SECTION = "reference/functions";

// Keywords that name a script command but have no useful reference entry:
// syntax rather than a command (`@failed`), or internal pseudo-elements the
// editor uses to group the tree (`_objects`, ...). Applied to the bare name,
// after any "(function)" prefix has been stripped. A handful of *real*,
// author-facing commands also fail this letter check because they're pure
// punctuation (`=`, `//`, ...) - those are listed in manualTargets below
// instead of being excluded here.
const isInternalName = (name) => name.startsWith("_") || !/^[A-Za-z]/.test(name);

// Script keywords that are pure punctuation/operators, so they have no
// readable name a "## " heading could carry - findPage() below matches a
// keyword to a heading by name, which doesn't work for "()" or "=>". Two of
// them also describe concepts that live outside the reference/functions +
// scripts docs this file otherwise indexes (a howto guide, the JS binding
// page), so they're pointed at a fixed target instead of being discovered.
// Where the target *is* in readHeadings()'s scope, `heading` is checked
// against it so a rename doesn't silently leave this pointing at nothing.
const manualTargets = {
  "=": { path: "/reference/script-commands/#setting-variables", slug: "reference/script-commands", heading: "Setting variables" },
  "=>": { path: "/reference/script-commands/#setting-variables", slug: "reference/script-commands", heading: "Setting variables" },
  "//": { path: "/reference/script-commands/#comments", slug: "reference/script-commands", heading: "Comments" },
  "()": { path: "/howto/tasks/about-functions/#using-functions" },
  "JS.": { path: "/reference/js/#calling-js-functions" },
};

// Element-type editors (<editor name="object">, etc.) rather than script
// commands - they belong to the element reference, not the function reference.
// Handled by Mechanism B (a curated <helpurl>), deliberately not indexed here.
const elementTypeKeywords = new Set([
  "command", "exit", "function", "game", "include", "javascript",
  "object", "timer", "turnscript", "type", "verb", "walkthrough",
]);

// Three function names appear as a "## " heading on two pages at once, because
// gamebook pages and Text Adventure dialogue pages have same-named functions.
// Which one is right depends on the game type, which the caller knows and this
// index doesn't - so both are recorded. Spelled out in both directions rather
// than letting one side fall out of readdir order, which would silently pick
// functions/gamebook for every one of them (g sorts before u).
const dualPageFunctions = {
  AddPageLink: { default: `${FUNCTIONS_SECTION}/user-interface`, gamebook: `${FUNCTIONS_SECTION}/gamebook` },
  HasSeenPage: { default: `${FUNCTIONS_SECTION}/user-interface`, gamebook: `${FUNCTIONS_SECTION}/gamebook` },
  RemovePageLink: { default: `${FUNCTIONS_SECTION}/user-interface`, gamebook: `${FUNCTIONS_SECTION}/gamebook` },
};

function readScriptKeywords() {
  const keywords = new Set();
  for (const entry of readdirSync(coreDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".aslx")) continue;
    const text = readFileSync(join(coreDir, entry.name), "utf8");
    for (const m of text.matchAll(/<appliesto>(.*?)<\/appliesto>/g)) {
      keywords.add(m[1].trim());
    }
  }
  return keywords;
}

// An entry documented by nothing but its signature has nothing for the reader
// to learn, so no help affordance is offered for it at all. The signature
// itself counts as content - "msg (string message)" tells you the parameter
// type even when the prose is one line - so this deliberately only strips
// entries whose prose is empty, rather than applying a length threshold.
function explanationLength(sectionBody) {
  return sectionBody.replace(/^\s*```quest\n[\s\S]*?\n```\n?/, "").trim().length;
}

// slug -> Map of "## " heading -> length of its explanation.
function readHeadings() {
  const bySlug = new Map();
  const add = (slug, file) => {
    const text = readFileSync(file, "utf8");
    const headings = new Map();
    const parts = text.split(/^## /m).slice(1);
    for (const part of parts) {
      const newline = part.indexOf("\n");
      const name = (newline === -1 ? part : part.slice(0, newline)).trim();
      headings.set(name, explanationLength(newline === -1 ? "" : part.slice(newline + 1)));
    }
    bySlug.set(slug, headings);
  };
  const functionsDir = join(docsDir, ...FUNCTIONS_SECTION.split("/"));
  for (const entry of readdirSync(functionsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const slug = `${FUNCTIONS_SECTION}/${entry.name.replace(/\.md$/, "")}`;
    add(slug === `${FUNCTIONS_SECTION}/index` ? FUNCTIONS_SECTION : slug, join(functionsDir, entry.name));
  }
  add("reference/script-commands", join(docsDir, "reference", "script-commands.md"));
  return bySlug;
}

// Starlight derives an anchor from the heading text: lowercased, spaces to
// dashes. Every heading involved here is a single word, but normalise anyway.
const anchorFor = (heading) => heading.toLowerCase().replace(/\s+/g, "-");

function findPage(headingsBySlug, name, preferredSlugs) {
  const matches = [];
  for (const [slug, headings] of headingsBySlug) {
    for (const heading of headings.keys()) {
      if (heading.toLowerCase() === name.toLowerCase()) matches.push([slug, heading]);
    }
  }
  if (matches.length === 0) return null;
  for (const preferred of preferredSlugs) {
    const hit = matches.find(([slug]) => slug === preferred);
    if (hit) return hit;
  }
  // Prefer a functions/* page over scripts for a (function) keyword and vice
  // versa; beyond that, first match wins deterministically (readdir is sorted).
  return matches[0];
}

// Every <helpurl> in the editor definitions, with the title of the page it
// points at. Titles are read from the docs rather than repeated in the .aslx
// so they can't drift out of sync with the page they name.
function readHelpPageTitles() {
  const paths = new Set();
  for (const entry of readdirSync(coreDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".aslx")) continue;
    const text = readFileSync(join(coreDir, entry.name), "utf8");
    for (const m of text.matchAll(/<helpurl>([^<]*)<\/helpurl>/g)) paths.add(m[1].trim());
  }

  const titles = {};
  for (const url of [...paths].sort()) {
    const [path, anchor] = url.split("#");
    const slug = path.replace(/^\/|\/$/g, "");
    const candidates = [`${slug}.md`, `${slug}/index.md`, `${slug}.mdx`, `${slug}/index.mdx`];
    let text = null;
    for (const c of candidates) {
      const file = join(docsDir, ...c.split("/"));
      if (!existsSync(file)) continue;
      text = readFileSync(file, "utf8");
      break;
    }
    if (text === null) throw new Error(`<helpurl> ${url} has no page - check-editor-help-urls.mjs covers this too`);

    let found = null;
    if (anchor) {
      // An anchored link points at one section, so name that section rather
      // than the whole page: "The display tab" beats "The UI style" on a tab
      // whose guide covers several tabs at once.
      for (const m of text.matchAll(/^#{2,3} (.+)$/gm)) {
        const heading = m[1].trim();
        if (anchorFor(heading.replace(/[*_`]/g, "")) === anchor) {
          found = heading.replace(/[*_`]/g, "");
          break;
        }
      }
    }
    if (!found) {
      const m = /^title:\s*["']?(.*?)["']?\s*$/m.exec(text);
      found = m ? m[1] : null;
    }
    if (!found) throw new Error(`<helpurl> ${url} has no title or matching heading`);
    titles[url] = found;
  }
  return titles;
}

// Below this length (chars of prose, same measure as explanationLength), an
// entry is reported as worth fleshing out - informational only, unlike
// unmatched/undocumented it never changes the generated file or fails
// --check. Picked to match the ad-hoc measurement in issue #2220 that first
// surfaced this tail.
const THIN_EXPLANATION_CHARS = 60;

function build() {
  const headingsBySlug = readHeadings();
  const entries = [];
  const unmatched = [];
  const undocumented = [];
  const thin = [];

  for (const keyword of [...readScriptKeywords()].sort()) {
    const manual = manualTargets[keyword];
    if (manual) {
      if (manual.slug && headingsBySlug.get(manual.slug)?.get(manual.heading) === undefined) {
        throw new Error(`manualTargets["${keyword}"]: no "## ${manual.heading}" heading on ${manual.slug} - is it stale?`);
      }
      entries.push({ keyword, path: manual.path });
      continue;
    }

    const isFunction = keyword.startsWith("(function)");
    const name = isFunction ? keyword.slice("(function)".length) : keyword;
    if (isInternalName(name) || elementTypeKeywords.has(name)) continue;

    // A plain keyword is a script command (documented on the scripts page); a
    // (function) keyword is a function. This is what keeps `ask` the script
    // command and `Ask` the function pointing at different pages.
    const dual = isFunction ? dualPageFunctions[name] : undefined;
    const preferred = isFunction ? (dual ? [dual.default] : []) : ["reference/script-commands"];

    const match = findPage(headingsBySlug, name, preferred);
    if (!match) {
      unmatched.push(keyword);
      continue;
    }
    const [slug, heading] = match;
    const length = headingsBySlug.get(slug).get(heading);
    if (length === 0) {
      undocumented.push(`${keyword} (${slug}#${anchorFor(heading)})`);
      continue;
    }
    if (length < THIN_EXPLANATION_CHARS) {
      thin.push(`${keyword} (${length} chars) - ${slug}#${anchorFor(heading)}`);
    }
    const entry = { keyword, path: `/${slug}/#${anchorFor(heading)}` };
    if (dual) {
      if (slug !== dual.default) throw new Error(`${name}: expected ${dual.default}, resolved ${slug}`);
      if (!headingsBySlug.get(dual.gamebook)?.has(heading)) {
        throw new Error(`${name}: no "## ${heading}" heading on ${dual.gamebook} - is dualPageFunctions stale?`);
      }
      entry.gamebookPath = `/${dual.gamebook}/#${anchorFor(heading)}`;
    }
    entries.push(entry);
  }

  return { entries, unmatched, undocumented, thin };
}

const { entries, unmatched, undocumented, thin } = build();
const helpPageTitles = readHelpPageTitles();

const lines = [
  "// GENERATED FILE - do not edit by hand.",
  "// Regenerate with: node site/scripts/build-docs-index.mjs",
  "//",
  "// Maps a script editor keyword (<appliesto> in src/Engine/Core/CoreEditor*.aslx)",
  "// to the documentation page and anchor describing it. See that script for how",
  "// entries are derived and why a few keywords are deliberately absent.",
  "",
  "export interface DocsIndexEntry {",
  "    /** Site-relative path, including the anchor. */",
  "    path: string;",
  "    /** Same-named function on the gamebook page, when one exists. */",
  "    gamebookPath?: string;",
  "}",
  "",
  "export const DOCS_INDEX: Readonly<Record<string, DocsIndexEntry>> = {",
  ...entries.map(({ keyword, path, gamebookPath }) => {
    const value = gamebookPath
      ? `{ path: ${JSON.stringify(path)}, gamebookPath: ${JSON.stringify(gamebookPath)} }`
      : `{ path: ${JSON.stringify(path)} }`;
    return `    ${JSON.stringify(keyword)}: ${value},`;
  }),
  "};",
  "",
  "/** Documentation path (as used in a <helpurl>) -> that page's title. */",
  "export const HELP_PAGE_TITLES: Readonly<Record<string, string>> = {",
  ...Object.entries(helpPageTitles).map(([path, title]) => `    ${JSON.stringify(path)}: ${JSON.stringify(title)},`),
  "};",
  "",
];
const output = lines.join("\n");

if (process.argv.includes("--check")) {
  let current = null;
  try {
    current = readFileSync(outPath, "utf8");
  } catch {
    // Missing file - reported as out of date below.
  }
  if (current !== output) {
    console.error(
      "\nsrc/AppShell/src/lib/docs-index.generated.ts is out of date with the docs.\n" +
      "Regenerate it with: node site/scripts/build-docs-index.mjs\n"
    );
    process.exit(1);
  }
  console.log(
    `OK: docs index is up to date (${entries.length} script keywords, ` +
    `${Object.keys(helpPageTitles).length} help page titles).`
  );
} else {
  writeFileSync(outPath, output, "utf8");
  console.log(
    `Wrote ${entries.length} script keyword entries and ${Object.keys(helpPageTitles).length} ` +
    "help page titles to src/AppShell/src/lib/docs-index.generated.ts"
  );
  if (unmatched.length > 0) {
    console.log(`\n${unmatched.length} keyword(s) had no matching "## " heading and were skipped:`);
    for (const k of unmatched) console.log(`  - ${k}`);
  }
  if (undocumented.length > 0) {
    console.log(
      `\n${undocumented.length} keyword(s) skipped because their docs entry is a signature with no ` +
      "explanation -\nadd a line of prose to give them a help link:"
    );
    for (const k of undocumented) console.log(`  - ${k}`);
  }
  if (thin.length > 0) {
    console.log(
      `\n${thin.length} keyword(s) are linked but have a short explanation (under ${THIN_EXPLANATION_CHARS} ` +
      "chars) that may be worth fleshing out:"
    );
    for (const k of thin) console.log(`  - ${k}`);
  }
}
