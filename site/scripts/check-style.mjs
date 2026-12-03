#!/usr/bin/env node
// Checks the "STE-lite" rules (docs/docs-style-guide.md), our subset of
// ASD-STE100 Simplified Technical English, on the docs pages that follow them:
//   node site/scripts/check-style.mjs            # the pages in STE_PAGES
//   node site/scripts/check-style.mjs --report   # every page, as a summary
//   node site/scripts/check-style.mjs <file...>  # these files
//
// Fails if, on a checked page:
//   - a sentence in a numbered step is longer than 20 words (STE's limit for
//     procedural writing)
//   - any other sentence is longer than 25 words (STE's limit for descriptive
//     writing)
//   - a paragraph has more than 6 sentences
//   - a word in AVOID_WORDS is used ("thus", "whilst" and so on)
//
// The tutorials (TUTORIAL_DIR) teach in their own voice, so on those pages
// only the numbered steps and AVOID_WORDS are checked.
//
// Only these rules are checked. The rest of the style guide (one instruction
// per step, the active voice, one word for one concept) needs a person.
//
// Code blocks, headings, images and frontmatter are skipped. An inline `code`
// span, a link and a "quoted" piece of text (an editor label or a game
// message) each count as one word.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const docsDir = join(__dirname, "..", "src", "content", "docs");
const skillDir = join(__dirname, "..", "..", "plugins", "questviva", "skills", "questviva");

// Pages written to STE's sentence-length rules. Add a page here when it is
// rewritten to them.
const STE_PAGES = [
  "customise/classic/css.md",
  "customise/classic/index.md",
  "customise/css.md",
  "customise/delegates.md",
  "customise/editor-tabs.md",
  "customise/game-controllers.md",
  "customise/interface-scripts.md",
  "customise/javascript.md",
  "customise/libraries.md",
  "customise/look-and-feel.md",
  "customise/moving-from-classic.md",
  "customise/object-types.md",
  "customise/object-verbs.md",
  "customise/other-languages.md",
  "customise/overriding.md",
  "customise/panes.md",
  "customise/player-interface.md",
  "howto/characters/ask-tell.md",
  "howto/index.md",
  "howto/characters/moving.md",
  "howto/characters/pages.md",
  "howto/characters/talking.md",
  "howto/commands/before-command.md",
  "howto/commands/how-commands-work.md",
  "howto/commands/multiple-items.md",
  "howto/commands/regular-expressions.md",
  "howto/commands/scope.md",
  "howto/commands/two-objects.md",
  "howto/commands/verbs.md",
  "howto/extras/hints.md",
  "howto/extras/journals.md",
  "howto/media/pictures.md",
  "howto/media/sound-and-video.md",
  "howto/objects/clothing.md",
  "howto/objects/containers.md",
  "howto/objects/features.md",
  "howto/objects/food.md",
  "howto/objects/liquids.md",
  "howto/objects/pushing.md",
  "howto/objects/switchable.md",
  "howto/objects/taking-and-dropping.md",
  "howto/objects/transforming.md",
  "howto/player/character-creation.md",
  "howto/player/player-object.md",
  "howto/player/saving.md",
  "howto/rooms/doors.md",
  "howto/rooms/exits.md",
  "howto/rooms/fast-travel.md",
  "howto/rooms/light-and-darkness.md",
  "howto/rooms/map.md",
  "howto/rooms/objects-and-rooms.md",
  "howto/rpg/combat.md",
  "howto/rpg/designing-an-rpg.md",
  "howto/rpg/spells.md",
  "howto/score/score-health-money.md",
  "howto/score/shop.md",
  "howto/scripting/advanced-game-scripts.md",
  "howto/scripting/asking-the-player.md",
  "howto/scripting/clones.md",
  "howto/scripting/dictionaries.md",
  "howto/scripting/functions.md",
  "howto/scripting/lists.md",
  "howto/scripting/maths.md",
  "howto/scripting/randomness.md",
  "howto/scripting/raw-xml.md",
  "howto/scripting/writing-code.md",
  "howto/testing/ai-agents.md",
  "howto/testing/backups.md",
  "howto/testing/command-line.md",
  "howto/testing/debugging.md",
  "howto/testing/transcripts.md",
  "howto/testing/troubleshooting.md",
  "howto/testing/walkthroughs.md",
  "howto/text/messages.md",
  "howto/text/neutral-language.md",
  "howto/text/text-processor.md",
  "howto/time/time-turns-and-timers.md",
  "publishing/competition-entry.md",
  "publishing/game-details.md",
  "publishing/hosting.md",
  "publishing/index.md",
  "publishing/updating-a-released-game.md",
  "publishing/webplayer.mdx",
  "reference/asl-requirements.md",
  "reference/asl-versions.md",
  "reference/aslx.md",
  "reference/attributes/all.md",
  "reference/attributes/change-scripts.md",
  "reference/attributes/important.md",
  "reference/attributes/index.md",
  "reference/attributes/status.md",
  "reference/attributes/types.md",
  "reference/elements.md",
  "reference/functions/attributes.md",
  "reference/functions/clothing.md",
  "reference/functions/core.md",
  "reference/functions/dictionary.md",
  "reference/functions/gamebook.md",
  "reference/functions/general.md",
  "reference/functions/hardcoded.md",
  "reference/functions/index.md",
  "reference/functions/internal-core.md",
  "reference/functions/list.md",
  "reference/functions/maths.md",
  "reference/functions/objects.md",
  "reference/functions/random.md",
  "reference/functions/scope.md",
  "reference/functions/string.md",
  "reference/functions/timers-turnscripts.md",
  "reference/functions/user-interface.md",
  "reference/functions/variables.md",
  "reference/js-classic.md",
  "reference/js.md",
  "reference/script-commands.md",
  "understanding/attributes-and-types.md",
  "understanding/undo.md",
  "understanding/values-and-types.md",
  "understanding/when-scripts-run.md",
];

// Every page in this folder gets the lighter check: steps and words only.
const TUTORIAL_DIR = "tutorial";

// The agent skill follows the rules too, because AI agents read it.
const SKILL_PAGES = [
  "SKILL.md",
  "references/asl-primer.md",
  "references/elements.md",
  "references/gamebooks.md",
];

const PROCEDURAL_LIMIT = 20;
const DESCRIPTIVE_LIMIT = 25;
const PARAGRAPH_LIMIT = 6;
// The longest quoted text that counts as one word. Some editor labels are long:
// "Leave blank to allow the object to be turned on; give a message if it
// cannot be turned on" is 18 words.
const MAX_QUOTE_WORDS = 20;

// Words that are not house style, with what to use instead. Keep in step with
// the table in docs/docs-style-guide.md.
const AVOID_WORDS = [
  [/\b(thus|hence|therefore)\b/i, "so"],
  [/\bin order to\b/i, "to"],
  [/\bwhilst\b/i, "while"],
  [/\butili[sz](e|es|ed|ing)\b/i, "use"],
  [/\boperat(e|es|ed|ing)\b/i, "work"],
  [/\bsufficient\b/i, "enough"],
  [/\boccur(s|red|ring)?\b/i, "happen"],
];

/** Splits a page into blocks of prose: { text, line, procedural }. */
function proseBlocks(source) {
  const lines = source.split("\n");
  const blocks = [];
  let i = 0;
  if (lines[0] === "---") {
    i = lines.indexOf("---", 1) + 1;
  }
  let fence = null;
  let current = null;
  // True while inside a numbered step: its indented paragraphs and nested
  // bullets are part of the step, so they get the procedural limit too.
  let inStep = false;
  const flush = () => {
    if (current) {
      blocks.push(current);
    }
    current = null;
  };
  for (; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    const fenceMatch = line.match(/^(```+|~~~+)/);
    if (fence) {
      if (fenceMatch && line.startsWith(fence)) {
        fence = null;
      }
      continue;
    }
    if (fenceMatch) {
      flush();
      fence = fenceMatch[1];
      continue;
    }
    const indented = /^\s/.test(raw);
    if (line !== "" && !indented && !/^\d+\.\s/.test(line)) {
      inStep = false;
    }
    // A line that is only HTML tags (a block element or a component) is not
    // prose. A line that starts with inline HTML or an autolink is.
    const onlyTags = /^(<[^>]+>\s*)+$/.test(line) && !/^<https?:/.test(line);
    if (line === "" || line.startsWith("#") || line.startsWith("![") || onlyTags || line.startsWith(":::") || line.startsWith("import ")) {
      flush();
      continue;
    }
    if (line.startsWith("|")) {
      flush();
      if (/^\|[\s|:-]+\|$/.test(line)) {
        continue;
      }
      for (const cell of line.split("|").slice(1, -1)) {
        blocks.push({ text: cell.trim(), line: i + 1, procedural: false });
      }
      continue;
    }
    const numbered = line.match(/^\d+\.\s+(.*)$/);
    const bullet = line.match(/^[-*+]\s+(.*)$/);
    if (numbered && !indented) {
      inStep = true;
    }
    if (numbered || bullet) {
      flush();
      current = { text: (numbered ?? bullet)[1], line: i + 1, procedural: Boolean(numbered) || (inStep && indented) };
      continue;
    }
    if (current) {
      current.text += " " + line;
    } else {
      current = { text: line, line: i + 1, procedural: inStep && indented };
    }
  }
  flush();
  return blocks;
}

/** Replaces Markdown that would confuse a word count with single words. */
function plainText(text) {
  return text
    .replace(/`[^`]*`/g, "CODE")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "LINK")
    .replace(/<https?:[^>]*>/g, "LINK")
    .replace(/<[^>]+>/g, "")
    // Remove bold and italic marks first, so that a quote in them
    // (**"Can be switched on/off"**) starts and ends at a word boundary.
    .replace(/[*_]/g, "")
    // A quote that ends a sentence ("You open it.") keeps its full stop, so
    // the sentence still ends there. A quote mark only opens a quote at the
    // start of a word and only closes one at the end of a word, so a stray
    // mark (a 5" screen) does not pair with a later one. A "quote" longer than
    // MAX_QUOTE_WORDS is still most likely a mistake, so its words count.
    .replace(/(^|[\s([—-])["“]([^"”\n]*?)([.!?]?)["”](?=$|[\s.,;:!?)\]])/g, (match, before, quoted, stop) =>
      wordCount(quoted) > MAX_QUOTE_WORDS ? match : before + "QUOTE" + stop)
    .replace(/\{[^}]*\}/g, "");
}

/** Splits text into sentences. A full stop inside quotes ("It is on.") ends a sentence only if one follows. */
function sentences(text) {
  return plainText(text)
    .split(/(?<=[.!?]["”)]?)\s+(?=["“(]?[A-Z0-9`])/)
    .map((s) => s.trim())
    .filter((s) => /[A-Za-z]/.test(s));
}

function wordCount(sentence) {
  return sentence.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

function isTutorial(path) {
  const rel = relative(docsDir, path);
  return rel === TUTORIAL_DIR || rel.startsWith(TUTORIAL_DIR + "/") || rel.startsWith(TUTORIAL_DIR + "\\");
}

function checkPage(path) {
  const light = isTutorial(path);
  const problems = [];
  const stats = { sentences: 0, words: 0, long: 0 };
  for (const block of proseBlocks(readFileSync(path, "utf8"))) {
    const found = sentences(block.text);
    for (const [pattern, instead] of AVOID_WORDS) {
      const match = plainText(block.text).match(pattern);
      if (match) {
        problems.push(`line ${block.line}: "${match[0]}" is not house style - use "${instead}"`);
      }
    }
    const limit = block.procedural ? PROCEDURAL_LIMIT : DESCRIPTIVE_LIMIT;
    for (const sentence of found) {
      const words = wordCount(sentence);
      stats.sentences++;
      stats.words += words;
      if (words > limit && (block.procedural || !light)) {
        stats.long++;
        problems.push(`line ${block.line}: ${words} words (limit ${limit}): ${sentence}`);
      }
    }
    if (found.length > PARAGRAPH_LIMIT && !light) {
      problems.push(`line ${block.line}: paragraph has ${found.length} sentences (limit ${PARAGRAPH_LIMIT})`);
    }
  }
  return { problems, stats };
}

function allPages(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return allPages(path);
    }
    return /\.mdx?$/.test(name) ? [path] : [];
  });
}

const args = process.argv.slice(2);
const usage = "Usage: node scripts/check-style.mjs [--report | <file...>]";

if (args.includes("--help") || args.includes("-h")) {
  console.log(usage);
  process.exit(0);
}
const unknown = args.filter((a) => a.startsWith("-") && a !== "--report");
const missing = args.filter((a) => !a.startsWith("-") && !existsSync(a));
if (unknown.length > 0 || missing.length > 0 || (args.includes("--report") && args.length > 1)) {
  for (const a of unknown) {
    console.error(`Unknown option: ${a}`);
  }
  for (const a of missing) {
    console.error(`No such file: ${a}`);
  }
  console.error(usage);
  process.exit(2);
}

if (args[0] === "--report") {
  const rows = allPages(docsDir).map((path) => ({ page: relative(docsDir, path), ...checkPage(path).stats }));
  const total = rows.reduce((t, r) => ({ sentences: t.sentences + r.sentences, words: t.words + r.words, long: t.long + r.long }), { sentences: 0, words: 0, long: 0 });
  rows.sort((a, b) => b.long - a.long);
  for (const r of rows.slice(0, 20)) {
    console.log(`${String(r.long).padStart(4)} long of ${String(r.sentences).padStart(4)}  avg ${(r.words / (r.sentences || 1)).toFixed(1).padStart(4)}  ${r.page}`);
  }
  console.log(`\n${rows.length} pages: ${total.long} of ${total.sentences} sentences over the limit (${((100 * total.long) / total.sentences).toFixed(1)}%), average ${(total.words / total.sentences).toFixed(1)} words`);
  process.exit(0);
}

const pages = args.length > 0
  ? args
  : [
      ...STE_PAGES.map((p) => join(docsDir, p)),
      ...allPages(join(docsDir, TUTORIAL_DIR)),
      ...SKILL_PAGES.map((p) => join(skillDir, p)),
    ];
let failed = false;
for (const path of pages) {
  const { problems } = checkPage(path);
  for (const problem of problems) {
    console.error(`${relative(process.cwd(), path)}: ${problem}`);
    failed = true;
  }
}
if (failed) {
  process.exit(1);
}
console.log(`${pages.length} page(s) meet the STE-lite rules (docs/docs-style-guide.md).`);
