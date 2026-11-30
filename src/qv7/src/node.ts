// Reading games and Core from disk, for Node: the command line, the tests and
// the packager. game.ts itself doesn't touch the file system, so the engine
// also runs in the browser (browser.ts).

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { LoadError, byCodePoint, loadGameWithCore } from "./game.ts";
import { CORE_FOLDER, buildZip } from "./package.ts";
import type { ZipEntry } from "./package.ts";
import type { Game, GameOptions, SourceText } from "./game.ts";

export const CORE_DIR = fileURLToPath(new URL("../core/", import.meta.url));

/** Every .qv file under a folder, in path order by code point. */
export function readQvFiles(dir: string, root = dir): SourceText[] {
  const files: SourceText[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort(byCodePoint)) {
      if (name.startsWith(".")) continue;
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".qv")) files.push({ path: relative(root, full), text: readFileSync(full, "utf8") });
    }
  };
  walk(dir);
  return files.sort((a, b) => byCodePoint(a.path, b.path));
}


export interface GameFolder {
  meta: Record<string, unknown>;
  files: SourceText[];
}

export function readGameFolder(dir: string): GameFolder {
  const meta = JSON.parse(readFileSync(join(dir, "qv.json"), "utf8")) as Record<string, unknown>;
  if (meta.qv !== 700) throw new LoadError([`${join(dir, "qv.json")}: this engine plays "qv": 700 games`]);
  return { meta, files: readQvFiles(dir) };
}

export function readCore(language = "en"): SourceText[] {
  // Core's own files, then the language library's (core/<tag>/), each in path order.
  const all = readQvFiles(CORE_DIR);
  const isLanguage = (p: string) => /^[a-z]{2}(-[A-Z]{2})?[\\/]/.test(p);
  return [
    ...all.filter((f) => !isLanguage(f.path)),
    ...all.filter((f) => f.path.startsWith(language + "/") || f.path.startsWith(language + "\\")),
  ].map((f) => ({ path: "core/" + f.path, text: f.text }));
}

export function loadGame(meta: Record<string, unknown>, files: SourceText[], options: GameOptions = {}): Game {
  return loadGameWithCore(meta, files, readCore(typeof meta.language === "string" ? meta.language : "en"), options);
}

export function loadGameFolder(dir: string, options: GameOptions = {}): Game {
  const { meta, files } = readGameFolder(dir);
  return loadGame(meta, files, options);
}

/**
 * A game folder as a .qvg package (package.ts has the layout): qv.json
 * first, the game's .qv files, then the engine's current Core, frozen in.
 */
export function packageGame(dir: string): Uint8Array {
  const { meta, files } = readGameFolder(dir);
  const encoder = new TextEncoder();
  const entry = (path: string, text: string): ZipEntry => {
    const data = encoder.encode(text);
    return { path, data, deflated: new Uint8Array(deflateRawSync(data)) };
  };
  const slash = (p: string) => p.split("\\").join("/");
  return buildZip([
    entry("qv.json", readFileSync(join(dir, "qv.json"), "utf8")),
    ...files.map((f) => entry(slash(f.path), f.text)),
    ...readCore(typeof meta.language === "string" ? meta.language : "en")
      .map((f) => entry(CORE_FOLDER + slash(f.path).slice("core/".length), f.text)),
  ]);
}
