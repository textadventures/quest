// The engine in the browser: what WasmPlayer's host (src/WasmPlayer/wwwroot/
// wasm-player.js) loads for an ASL 700 game, instead of the .NET runtime
// (asl-700.md, Engine in TypeScript). Bundled by WasmPlayer's build into
// wwwroot/v7/qv-engine.js.
//
// The host gives it the game's .qvg package and the player UI's adapter
// (the v2 UI's, src/WasmPlayer/ui-v2/src/adapter.ts), and sends it each
// command. The engine's output is semantic (asl-700.md, Semantic output), so
// turning it into the HTML the adapter takes happens here, in the host's
// layer, not in Core.

import { loadPackage } from "./package.ts";
import type { Game, OutputLine } from "./game.ts";
import { loadSave, makeSave } from "./state.ts";
import type { LoadSaveResult } from "./state.ts";

/** The part of the player UI adapter the engine uses. */
export interface QvUi {
  addTextAndScroll(html: string): void;
  gameFinished(): void;
}

const STYLE_TAGS: Record<string, string> = { i: "i", b: "b", u: "u" };

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** One line of semantic output as the HTML the v2 UI's addTextAndScroll takes. */
export function lineToHtml(line: OutputLine): string {
  // As 6.x's Core echoes a command: a blank line, then "> command".
  if (line.kind === "command") return `<br/>&gt; ${escapeHtml(line.text)}<br/>`;
  if (line.kind === "error") return `<span class="qv-error" style="color: #c00">${escapeHtml(line.text)}</span><br/>`;
  const segments = line.segments ?? [{ text: line.text, styles: [] }];
  const html = segments.map((s) => {
    let h = escapeHtml(s.text);
    for (const style of [...s.styles].reverse()) {
      const tag = STYLE_TAGS[style];
      if (tag) h = `<${tag}>${h}</${tag}>`;
    }
    return h;
  }).join("");
  return html + "<br/>";
}

export class QvSession {
  game: Game;
  private ui: QvUi;

  private seedUsed: number;

  private constructor(game: Game, ui: QvUi, seed: number) {
    this.game = game;
    this.ui = ui;
    this.seedUsed = seed;
  }

  /**
   * Load a game from a .qvg package. Throws a LoadError listing what's wrong.
   * With no seed, it's random, as a player expects.
   */
  static async load(bytes: Uint8Array, ui: QvUi, seed?: number): Promise<QvSession> {
    const s = seed ?? Math.floor(Math.random() * 2 ** 31);
    return new QvSession(await loadPackage(bytes, { seed: s }), ui, s);
  }

  get title(): string {
    const title = this.game.world.get("game")?.attrs.get("title");
    return title?.kind === "value" && typeof title.value === "string" ? title.value : "";
  }

  get finished(): boolean {
    return this.game.finished;
  }

  /** qv.json's id, for matching a save to its game. */
  get gameId(): string {
    return typeof this.game.meta.id === "string" ? this.game.meta.id : "";
  }

  get seed(): number {
    return this.seedUsed;
  }

  /** The game as it is now, as a .qvsave file. output is the transcript the UI shows. */
  save(output: string): Uint8Array {
    return makeSave(this.game, output);
  }

  /**
   * Load a .qvsave into this session, which must be freshly loaded and not
   * started. On success, the host shows the save's transcript again.
   */
  loadSave(bytes: Uint8Array): LoadSaveResult {
    const result = loadSave(this.game, bytes);
    if (result.ok && this.game.finished) this.ui.gameFinished();
    return result;
  }

  private flush(): void {
    const html = this.game.takeOutput(true).map(lineToHtml).join("");
    if (html) this.ui.addTextAndScroll(html);
    if (this.game.finished) this.ui.gameFinished();
  }

  start(): void {
    this.game.start();
    this.flush();
  }

  input(command: string): void {
    this.game.input(command);
    this.flush();
  }
}
