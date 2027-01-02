// The engine in the browser: what the QV7 side of WasmPlayer's host (src/WasmPlayer/
// qv7/player.js) uses for a QV7 game, instead of the .NET runtime
// (docs/qv7/README.md, Engine in TypeScript). Bundled by WasmPlayer's build into
// wwwroot/qv7/qv7-player.js.
//
// The host gives it the game's .qvg package and the player UI's adapter
// (the v2 UI's, src/WasmPlayer/ui-v2/src/adapter.ts), and sends it each
// command. The engine's output is semantic (docs/qv7/README.md, Semantic output), so
// turning it into the HTML the adapter takes happens here, in the host's
// layer, not in Core.

import { loadPackage } from "./package.ts";
import type { Game, OutputLine } from "./game.ts";
import { loadSave, makeSave } from "./state.ts";

/** A pane item as Core's UpdateInterface sends it (its PaneItem record). */
interface PaneItem {
  text: string;
  name: string;
  element: string;
  verbs: string[];
}

interface PanesData {
  inventory: PaneItem[];
  objects: PaneItem[];
  exits: string[];
  links: PaneItem[];
}
import type { LoadSaveResult } from "./state.ts";

/** The part of the player UI adapter (ui-v2/src/adapter.ts) the engine uses. */
export interface QvUi {
  addTextAndScroll(html: string): void;
  gameFinished(): void;
  /** "inventory" or "placesobjects": items keyed k1, k2..., each a PaneItem as JSON, as WasmPlayerBridge sends them. */
  updateList(listName: string, items: Record<string, string>): void;
  /** The exits' directions, joined with "/". */
  updateCompass(data: string): void;
  /** Each object's verbs joined with "/", by element name, for links in the text. */
  updateObjectLinks(verbs: Record<string, string>): void;
  updateLocation(text: string): void;
  /** Status lines, one to a line. */
  updateStatus(text: string): void;
  /** The game's interface settings, as data: the UI maps them to its own styles. */
  applyInterface(settings: Record<string, unknown>): void;
  /**
   * Called after every turn and tick: count seconds from now, and call
   * QvSession.tick after this many, or only give the count to the next input if it's 0.
   */
  requestNextTimerTick(seconds: number): void;
}

const STYLE_TAGS: Record<string, string> = { i: "i", b: "b", u: "u" };

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** One line of semantic output as the HTML the v2 UI's addTextAndScroll takes. */
export function lineToHtml(line: OutputLine, settings: Record<string, unknown> = {}): string {
  // As 6.x's Core echoes a command: a blank line, then "> command".
  if (line.kind === "command") return `<br/>&gt; ${escapeHtml(line.text)}<br/>`;
  if (line.kind === "error") return `<span class="qv-error" style="color: #c00">${escapeHtml(line.text)}</span><br/>`;
  // Links follow the game's enablehyperlinks, as in 6.x: without it, the text is shown plain.
  const links = settings.enablehyperlinks !== false;
  const segments = line.segments ?? [{ text: line.text, styles: [] }];
  const html = segments.map((s) => {
    let h = escapeHtml(s.text);
    for (const style of [...s.styles].reverse()) {
      const tag = STYLE_TAGS[style];
      if (tag) h = `<${tag}>${h}</${tag}>`;
    }
    // The v2 UI's own link markup: an object's opens its verbs, a command's sends the command.
    if (s.link && links) {
      h = s.link.kind === "object"
        ? `<a class="cmdlink elementmenu" data-elementid="${escapeHtml(s.link.target)}">${h}</a>`
        : `<a class="cmdlink commandlink" data-command="${escapeHtml(s.link.target)}">${h}</a>`;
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

  /** What each pane was last sent, so only those that changed are sent again, as 6.x's ListHandler does. */
  private sent: Record<string, string> = {};
  /** The game's interface settings, as last sent. */
  settings: Record<string, unknown> = {};

  /** Send the engine's output to the UI, in order: text to the transcript, the rest to the interface. */
  private flush(): void {
    let html = "";
    const text = () => {
      if (html) this.ui.addTextAndScroll(html);
      html = "";
    };
    for (const line of this.game.takeOutput(true)) {
      switch (line.kind) {
        case "interface":
          text();
          this.settings = line.data as Record<string, unknown>;
          this.ui.applyInterface(this.settings);
          break;
        case "location":
          this.send("location", line.data, () => this.ui.updateLocation(String(line.data)));
          break;
        case "status":
          this.send("status", line.data, () => this.ui.updateStatus((line.data as string[]).join("\n")));
          break;
        case "panes":
          text();
          this.showPanes(line.data as PanesData);
          break;
        default:
          html += lineToHtml(line, this.settings);
      }
    }
    text();
    if (this.game.finished) this.ui.gameFinished();
    this.ui.requestNextTimerTick(this.game.nextTick());
  }

  private send(key: string, value: unknown, f: () => void): void {
    const json = JSON.stringify(value);
    if (this.sent[key] === json) return;
    this.sent[key] = json;
    f();
  }

  /** The panes, as the .NET engine's bridge sends them: its ListData items, keyed k1, k2... */
  private showPanes(panes: PanesData): void {
    const items = (list: PaneItem[]) => Object.fromEntries(list.map((item, i) => [`k${i + 1}`, JSON.stringify({
      Text: item.text, Verbs: item.verbs, ElementId: item.element, ElementName: item.name,
    })]));
    this.send("inventory", panes.inventory, () => this.ui.updateList("inventory", items(panes.inventory)));
    this.send("objects", panes.objects, () => this.ui.updateList("placesobjects", items(panes.objects)));
    this.send("exits", panes.exits, () => this.ui.updateCompass(panes.exits.join("/")));
    // Always sent, as 6.x does: new links can have appeared in the text even if the verbs haven't changed.
    this.ui.updateObjectLinks(Object.fromEntries(panes.links.map((item) => [item.element, item.verbs.join("/")])));
  }

  /**
   * For a fresh copy of the UI, as after loading a save: forget what it was
   * sent, and send the settings, panes, location and status again.
   */
  refreshInterface(): void {
    this.sent = {};
    this.game.refreshInterface();
    this.flush();
  }

  start(): void {
    this.game.start();
    this.flush();
  }

  /** A line of input, and the seconds since the last one or the last tick, which pass first. */
  input(command: string, seconds = 0): void {
    if (seconds > 0) this.game.tick(seconds);
    this.game.input(command);
    this.flush();
  }

  /** Some seconds have passed: run the timers that are due. */
  tick(seconds: number): void {
    this.game.tick(seconds);
    this.flush();
  }
}
