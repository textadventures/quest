// The tutorial game, checked against the 6.x engine, and what it needed from
// the engine and Core: timers, turn timeouts, menus, pages, containers, verbs
// and libraries.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LoadError } from "../src/game.ts";
import type { Game, SourceText } from "../src/game.ts";
import { loadGame, loadGameFolder, readGameFolder } from "../src/node.ts";
import { formatWalkthrough, runWalkthrough } from "../src/cli.ts";
import { loadSave, makeSave } from "../src/state.ts";

const FOLDER = fileURLToPath(new URL("../examples/tutorial-game/", import.meta.url));
const TRANSCRIPTS = fileURLToPath(new URL("./transcripts/", import.meta.url));
const META = { qv: 700, id: "c0ffee00-0000-4000-8000-000000000002", title: "Test", version: "1.0" };

const text = (game: Game) => game.takeOutput().map((l) => l.text);

function play(game: Game, command: string): string[] {
  game.input(command);
  return text(game);
}

function tick(game: Game, seconds: number): string[] {
  game.tick(seconds);
  return text(game);
}

function fresh(source: string, version = "1.0", libraries: SourceText[] = []): Game {
  return loadGame({ ...META, version }, [{ path: "game.qv", text: `game\nroom hall\nobject player in hall\n${source}` }, ...libraries]);
}

function start(source: string, libraries: SourceText[] = []): Game {
  const game = fresh(source, "1.0", libraries);
  game.start();
  game.takeOutput();
  return game;
}

/** Save a game, and load the save into a new copy of it. */
function reload(game: Game, source: string): Game {
  const copy = fresh(source);
  assert.deepEqual(loadSave(copy, makeSave(game, "")), { ok: true, output: "" });
  return copy;
}

function tutorial(): Game {
  const game = loadGameFolder(FOLDER);
  game.start();
  game.takeOutput();
  return game;
}

test("the tutorial game plays as the 6.x engine plays the original", () => {
  // tutorial.6x.txt is `qv walkthrough` on the C# engine, for test/original/tutorial-game.aslx
  // with the steps in tutorial.commands added to it as a walkthrough called `walkthrough`. The
  // QV7 version adds a recipe card to the cupboard, so the game is played without it here.
  // Nothing else differs.
  const { meta, files } = readGameFolder(FOLDER);
  const steps = readFileSync(TRANSCRIPTS + "tutorial.commands", "utf8").split("\n").filter(Boolean);
  const played = files.map((f) => ({ ...f, text: f.text.replace(/^object recipe_card .*\n(?: .*\n)+/m, "") }));
  assert.notDeepEqual(played, files);
  played.push({ path: "walkthrough.qv", text: `walkthrough walkthrough\n  steps: [${steps.map((s) => JSON.stringify(s)).join(", ")}]\n` });
  const result = runWalkthrough(loadGame(meta, played));
  assert.equal(formatWalkthrough(result), readFileSync(TRANSCRIPTS + "tutorial.6x.txt", "utf8"));
});

test("the baking library: a recipe, its ingredients and the oven", () => {
  const game = tutorial();
  for (const c of ["s", "open cupboard"]) game.input(c);
  game.takeOutput();
  assert.deepEqual(play(game, "bake"), ["You don't have a recipe."]);
  assert.deepEqual(play(game, "x recipe card"), ["A recipe for a cake. It needs some flour, some eggs and some sugar."]);
  for (const c of ["take recipe card", "take flour", "take eggs"]) game.input(c);
  game.takeOutput();
  assert.deepEqual(play(game, "bake"), ["You still need some sugar."]);
  game.input("take sugar");
  game.takeOutput();
  assert.deepEqual(play(game, "bake recipe card"), ["You mix 1750 grams of ingredients, and some time later you take a cake out of the oven."]);
  assert.deepEqual(play(game, "i"), ["You are carrying a recipe card and a cake."]);
});

test("the score and turns are status lines, and show what the game ended with", () => {
  const game = tutorial();
  const status = (command: string) => {
    game.input(command);
    return game.takeOutput(true).filter((l) => l.kind === "status").pop()?.data;
  };
  assert.deepEqual(status("s"), ["Score: 0", "Turns: 1"]);
  for (const c of ["open cupboard", "take brass key", "unlock back door"]) game.input(c);
  assert.deepEqual(status("s"), ["Score: 8", "Turns: 4"]);
  assert.ok(game.finished);
});

const TIMER = `
timer bell
  interval: 10
  script {
    msg("Ding.")
    player.dings = (player.dings ?? 0) + 1
  }
command
  pattern: p"start"
  script {
    EnableTimer(bell)
  }
command
  pattern: p"stop"
  script {
    DisableTimer(bell)
  }
command
  pattern: p"ask"
  script {
    answer = GetInput()
    msg("You said {answer}.")
  }
`;

test("a timer runs each interval, catches up once, and stops", () => {
  const game = start(TIMER);
  assert.deepEqual(tick(game, 50), []);
  assert.equal(game.nextTick(), 0);
  game.input("start");
  assert.equal(game.nextTick(), 10);
  assert.deepEqual(tick(game, 9), []);
  assert.equal(game.nextTick(), 1);
  assert.deepEqual(tick(game, 1), ["Ding."]);
  // 25 seconds at once is two intervals and a half: one ding, and the next in 5 seconds.
  assert.deepEqual(tick(game, 25), ["Ding."]);
  assert.equal(game.nextTick(), 5);
  game.input("stop");
  assert.equal(game.nextTick(), 0);
  assert.deepEqual(tick(game, 100), []);
});

const WAITING = `
timer bell
  interval: 10
  script {
    msg("Ding.")
    player.dings = (player.dings ?? 0) + 1
  }
timer bomb
  interval: 10
  script {
    msg("Too late!")
    player.toolate: true
    DisableTimer(bomb)
  }
timer guard
  interval: 10
  script {
    player.guards = (player.guards ?? 0) + 1
    msg("A guard looks in.")
    answer = GetInput()
    msg("You tell the guard {answer}.")
  }
timer last
  interval: 10
  script {
    msg("You nod off.")
    finish
  }
timer broken
  interval: 10
  script {
    error("Broken.")
  }
timer rewind
  interval: 10
  script {
    Undo()
  }
command
  pattern: p"start {name: text}"
  script {
    EnableTimer(GetObject(name))
  }
command
  pattern: p"ask"
  script {
    answer = GetInput()
    if (player.toolate) {
      msg("The bomb has gone off.")
    }
    else {
      msg("You said {answer}.")
    }
  }
`.replace("player.toolate: true", "player.toolate = true");

function waiting(...timers: string[]): Game {
  const game = start(WAITING);
  for (const t of timers) game.input(`start ${t}`);
  game.input("ask");
  game.takeOutput();
  assert.ok(game.waiting);
  return game;
}

test("a timer runs while a script waits for input, so a question can be timed", () => {
  const game = waiting("bomb");
  assert.equal(game.nextTick(), 10);
  assert.deepEqual(tick(game, 9), []);
  const loaded = reload(game, WAITING);
  for (const g of [game, loaded]) {
    assert.deepEqual(tick(g, 1), ["Too late!"]);
    assert.ok(g.waiting);
    assert.deepEqual(play(g, "red wire"), ["The bomb has gone off."]);
    // It was all part of the turn that asked.
    assert.deepEqual(play(g, "undo"), ["Undo: ask"]);
    assert.equal(g.evaluate("player.toolate == null"), true);
  }
});

test("a timer keeps running for as long as a question is open", () => {
  const game = waiting("bell");
  for (let i = 0; i < 3; i++) assert.deepEqual(tick(game, 10), ["Ding."]);
  assert.deepEqual(play(game, "yes"), ["You said yes."]);
  assert.equal(game.evaluate("player.dings"), 3);
});

test("a timer that asks something while a question is open has its turn when that's answered", () => {
  const game = waiting("guard", "bell");
  // The guard's question, and what comes before it, are held. The other timer still runs.
  assert.deepEqual(tick(game, 10), ["Ding."]);
  // It doesn't ask again while its first question is unanswered.
  assert.deepEqual(tick(game, 10), ["Ding."]);
  assert.equal(game.evaluate("player.guards"), 1);
  const loaded = reload(game, WAITING);
  for (const g of [game, loaded]) {
    assert.deepEqual(play(g, "yes"), ["You said yes.", "A guard looks in."]);
    assert.ok(g.waiting);
    // Now that it's the open question, it still doesn't run again.
    assert.deepEqual(tick(g, 10), ["Ding."]);
    assert.deepEqual(play(g, "nothing"), ["You tell the guard nothing."]);
    assert.equal(g.waiting, false);
    assert.deepEqual(tick(g, 10), ["Ding.", "A guard looks in."]);
  }
});

test("a line that cancels a menu waits for a timer's question, and then runs", () => {
  const game = start(`${WAITING}object cake in hall\ncommand\n  pattern: p"choose"\n  script {\n    ShowMenu("Which?", [cake], true)\n  }\n`);
  game.input("start guard");
  game.input("choose");
  tick(game, 10);
  assert.deepEqual(play(game, "start bell"), ["A guard looks in."]);
  assert.equal(game.evaluate("bell.enabled"), false);
  assert.deepEqual(play(game, "nothing"), ["You tell the guard nothing."]);
  assert.equal(game.evaluate("bell.enabled"), true);
});

test("a timer can end the game, fail or try to undo while a script waits", () => {
  const over = waiting("guard", "last");
  assert.deepEqual(tick(over, 10), ["You nod off."]);
  assert.ok(over.finished);
  assert.equal(over.waiting, false);
  assert.equal(over.nextTick(), 0);
  assert.deepEqual(play(over, "yes"), []);

  for (const [timer, message] of [["broken", /Broken\./], ["rewind", /Undo isn't allowed/]] as const) {
    const game = waiting(timer);
    const out = tick(game, 10);
    assert.equal(out.length, 1);
    assert.match(out[0], message);
    assert.deepEqual(play(game, "yes"), ["You said yes."]);
  }
});

test("a timer is saved, and what it did is undone with the turn before it", () => {
  const game = start(TIMER);
  game.input("start");
  tick(game, 4);
  const loaded = reload(game, TIMER);
  assert.equal(loaded.nextTick(), 6);
  assert.deepEqual(tick(loaded, 6), ["Ding."]);
  assert.equal(loaded.evaluate("player.dings ?? 0"), 1);
  assert.deepEqual(play(loaded, "undo"), ["Undo: start"]);
  assert.equal(loaded.evaluate("player.dings ?? 0"), 0);
  assert.equal(loaded.nextTick(), 0);

  // A timer that runs after an UNDO belongs to the turn before that.
  game.input("look");
  game.input("undo");
  tick(game, 6);
  assert.equal(game.evaluate("player.dings ?? 0"), 1);
  game.takeOutput();
  assert.deepEqual(play(game, "undo"), ["Undo: start"]);
  assert.equal(game.evaluate("player.dings ?? 0"), 0);
  assert.equal(game.nextTick(), 0);
});

const TIMEOUT = `
command
  pattern: p"light {word: text}"
  script {
    SetTurnTimeout(3) {
      msg("The {word} goes bang.")
    }
  }
command
  pattern: p"smoke"
  script {
    SetTurnTimeout(2) {
      msg("It clears.")
    }
  }
`;

test("a turn timeout counts the turn it's set in, and keeps its captured values when saved and undone", () => {
  const game = start(TIMEOUT);
  assert.deepEqual(play(game, "light FUSE"), []);
  const loaded = reload(game, TIMEOUT);
  for (const g of [game, loaded]) {
    assert.equal(play(g, "look").includes("The FUSE goes bang."), false);
    assert.equal(play(g, "look").pop(), "The FUSE goes bang.");
    // Undone, it's waiting again, and goes off again.
    play(g, "undo");
    assert.equal(play(g, "look").pop(), "The FUSE goes bang.");
    assert.equal(play(g, "look").includes("The FUSE goes bang."), false);
  }
});

test("a turn timeout whose script a newer version lacks is dropped, and the others kept", () => {
  const game = start(TIMEOUT);
  game.input("light fuse");
  game.input("smoke");
  const bytes = makeSave(game, "");
  // The fuse's script is gone.
  const without = fresh(TIMEOUT.replace(/SetTurnTimeout\(3\) \{[^}]*\}[^}]*\}/, 'msg("It is damp.")'), "1.1");
  assert.equal(loadSave(without, bytes).ok, true);
  assert.equal(play(without, "look").pop(), "It clears.");
  // And one that needs a value the save doesn't have.
  const renamed = fresh(TIMEOUT.replaceAll("word", "thing"), "1.1");
  assert.equal(loadSave(renamed, bytes).ok, true);
  assert.equal(play(renamed, "look").pop(), "It clears.");
});

const MENU = `
object cake in hall
object pie in hall
command
  pattern: p"choose"
  script {
    choice = ShowMenu("Which?", [cake, pie], true)
    if (choice == null) {
      msg("Never mind.")
    }
    else {
      msg("You choose {choice.name}.")
    }
  }
command
  pattern: p"insist"
  script {
    msg("Key {ShowMenu("Which?", {a: "Apple", b: "Banana"}, false)}.")
  }
`;

test("ShowMenu returns the choice, by number or by text", () => {
  for (const [answer, chosen] of [["2", "pie"], ["Cake", "cake"]]) {
    const game = start(MENU);
    assert.deepEqual(play(game, "choose"), ["Which?", "1: cake", "2: pie"]);
    assert.ok(game.waiting);
    const loaded = reload(game, MENU);
    for (const g of [game, loaded]) assert.deepEqual(play(g, answer), [`You choose ${chosen}.`]);
  }
});

test("another command cancels a menu that can be cancelled, and then runs as a turn of its own", () => {
  const game = start(MENU);
  play(game, "choose");
  const out = play(game, "look");
  assert.equal(out[0], "Never mind.");
  assert.equal(out[1], "You are in a hall.");
  assert.deepEqual(play(game, "undo"), ["Undo: look"]);
  assert.deepEqual(play(game, "undo"), ["Undo: choose"]);
  // UNDO typed at the menu takes back the turn that asked.
  play(game, "choose");
  assert.deepEqual(play(game, "undo"), ["Never mind.", "Undo: choose"]);

  game.input("insist");
  game.takeOutput();
  assert.deepEqual(play(game, "look"), ["Please choose one of the options above."]);
  assert.deepEqual(play(game, "banana"), ["Key b."]);
});

test("menu:, answer:, tick: and delay: steps in a walkthrough", () => {
  const run = (steps: string) => runWalkthrough(start(`${MENU}${TIMER}walkthrough w\n  steps: [${steps}]\n`));
  assert.equal(run(`"choose", "menu:cake", "ask", "answer:no", "assert:true"`).failure, undefined);
  assert.equal(run(`"menu:cake"`).failure, "Nothing is waiting for an answer, but the step is menu:.");
  assert.equal(run(`"tick:soon"`).failure, "A tick must be a whole number of seconds.");
  const dings = (steps: string) => run(steps).transcript.filter((l) => l === "Ding.").length;
  assert.equal(dings(`"start", "tick:10", "tick:10"`), 2);
  // Half a second after every step from the delay: on.
  assert.equal(dings(`"start", "delay:5000", "stop"`), 0);
  assert.equal(dings(`"start", "delay:5000", "label:x"`), 1);
});

const PAGES = `
turnscript
  enabled
  script {
    player.turns = (player.turns ?? 0) + 1
  }
object first in hall is dialoguepage
  description: "First page."
  options: {second: "Go on", third: "Stop"}
object second in hall is dialoguepage
  description {
    msg("Second page.")
  }
  options: {first: "Go back"}
object third in hall is dialoguepage
  description: "The end."
command
  pattern: p"talk"
  script {
    ShowPage(first, allowcancel: true, runturnscripts: false)
  }
command
  pattern: p"interview"
  script {
    ShowPage(first, allowcancel: false, runturnscripts: true)
  }
`;

test("dialogue pages: options, the end, cancelling, and turn scripts", () => {
  const game = start(PAGES);
  const turns = () => game.evaluate("player.turns ?? 0");
  assert.deepEqual(play(game, "talk"), ["First page.", "", "1: Go on", "2: Stop"]);
  assert.deepEqual(play(game, "1"), ["", "Go on", "", "Second page.", "", "1: Go back"]);
  assert.equal(game.evaluate("HasSeenPage(second)"), true);
  assert.equal(game.evaluate("HasSeenPage(third)"), false);
  const loaded = reload(game, PAGES);
  assert.deepEqual(play(loaded, "go back"), ["", "Go back", "", "First page.", "", "1: Go on", "2: Stop"]);
  assert.equal(turns(), 0);
  assert.equal(play(game, "look")[0], "You are in a hall.");
  assert.equal(turns(), 1);
  assert.deepEqual(play(game, "1"), ["I don't understand your command."]);

  game.input("interview");
  assert.equal(turns(), 2);
  game.takeOutput();
  assert.deepEqual(play(game, "look"), ["Please choose one of the options above."]);
  assert.deepEqual(play(game, "2"), ["", "Stop", "", "The end.", ""]);
  assert.equal(turns(), 3);
  assert.equal(game.evaluate("game.currentpage == null"), true);
});

const BOXES = `
object box in hall is container_closed
object coin in box
  take
object jar in hall is container_closed
  transparent
object fly in jar
  take
object shelf in hall is surface
  lookin: "Nothing but dust."
object hat in hall
  take
object book in hall
  take
`;

test("containers: what's seen, what's reached, and what's listed", () => {
  const game = start(BOXES);
  assert.ok(play(game, "look").includes("You can see a box, a jar (containing a fly), a shelf, a hat and a book."));
  assert.deepEqual(play(game, "take coin"), ["I can't see that."]);
  assert.deepEqual(play(game, "take fly"), ["The jar is not open."]);
  assert.deepEqual(play(game, "open jar"), ["You open it."]);
  assert.deepEqual(play(game, "take fly"), ["You pick it up."]);
  assert.deepEqual(play(game, "look in jar"), ["It is empty."]);
  assert.deepEqual(play(game, "look in shelf"), ["Nothing but dust."]);
  assert.deepEqual(play(game, "put fly in box"), ["The box is not open."]);
  assert.deepEqual(play(game, "put fly on shelf"), ["Done."]);
  assert.deepEqual(play(game, "put fly on shelf"), ["It is already there."]);
  assert.deepEqual(play(game, "put hat in book"), ["You are not carrying it."]);
  game.input("take hat");
  game.input("open box");
  game.input("drop hat");
  game.takeOutput();
  // What has moved goes to the end of the list.
  const listed = "You can see a box (containing a coin), a jar, a shelf (on which there is a fly), a book and a hat.";
  assert.ok(play(game, "look").includes(listed));
  assert.ok(play(reload(game, BOXES), "look").includes(listed));
  game.input("undo");
  game.input("undo");
  game.takeOutput();
  assert.deepEqual(play(game, "i"), ["You are carrying a hat."]);
});

test("+= in a type extends the list the object has without that type", () => {
  const game = start(`
type readable
  displayverbs += ["Read"]
type still
  displayverbs -= ["Take"]
object door in hall is openable
object diary in hall is readable, openable, still
object rock in hall is openable
  displayverbs += ["Kick"]
object sign in hall is openable
  displayverbs: ["Look at"]
`);
  const verbs = (o: string) => game.evaluate(`${o}.displayverbs.join(", ")`);
  assert.equal(verbs("player"), "Look at, Take");
  assert.equal(verbs("door"), "Look at, Take, Open, Close");
  assert.equal(verbs("diary"), "Look at, Open, Close, Read");
  assert.equal(verbs("rock"), "Look at, Take, Open, Close, Kick");
  assert.equal(verbs("sign"), "Look at");
});

test("verbs: an object's script or text, or the verb's own message", () => {
  const game = start(`
object bell in hall
  ring: "Ding dong."
  pick_up: "No."
object gong in hall
  ring {
    msg("The {this.name} booms.")
  }
object cat in hall
verb ring
  default(object): "{CapFirst(object.name)} doesn't ring."
verb polish
  pattern: p"polish {object} | shine {object}"
verb stroke
  property: "ring"
  defaulttemplate: gametext.CantUse
object smell in hall
`);
  assert.deepEqual(play(game, "ring bell"), ["Ding dong."]);
  assert.deepEqual(play(game, "ring gong"), ["The gong booms."]);
  assert.deepEqual(play(game, "ring cat"), ["Cat doesn't ring."]);
  assert.deepEqual(play(game, "shine cat"), ["You can't do that."]);
  assert.deepEqual(play(game, "stroke bell"), ["Ding dong."]);
  assert.deepEqual(play(game, "stroke cat"), ["You can't use it."]);
  assert.deepEqual(play(game, "smell smell"), ["You sniff, but it doesn't smell of much."]);
  assert.throws(
    () => fresh('verb hit\n  pattern: p"hit {target}"\n'),
    (e: unknown) => e instanceof LoadError && /A verb's pattern needs \{object\} and no other slot/.test(e.message),
  );
});

test("a command or verb of Core's only clashes with a game's command or verb", () => {
  const source = `
object look in hall
  alias: "knowing look"
object smell in hall
object note in hall
  look: "It says hello."
exit_holder: "x"
command
  pattern: p"which"
  script {
    msg("{TypeOf(look)} {look.alias} {GetObject("smell").alias ?? "none"} {look.parent == hall}")
  }
`.replace('exit_holder: "x"\n', "");
  const game = start(source);
  assert.deepEqual(play(game, "which"), ["object knowing look none true"]);
  assert.equal(game.evaluate("look.alias"), "knowing look");
  // Core's own are still there, and mean Core's in Core's scripts.
  assert.equal(play(game, "look")[0], "You are in a hall.");
  assert.deepEqual(play(game, "smell note"), ["You sniff, but it doesn't smell of much."]);
  assert.equal(game.world.get("look", "core")?.kind, "command");
  assert.equal(game.world.get("smell", "core")?.kind, "verb");

  for (const [own, message] of [
    ['command look\n  pattern: p"gaze"\n  script {\n  }\n', /'look' is already defined by Core\. To replace it, write 'override command look'/],
    ['command smell\n  pattern: p"sniff"\n  script {\n  }\n', /'smell' is already defined by Core/],
    ["override object look in hall\n", /'override' isn't needed: 'look' is a command in Core, and object look doesn't replace it/],
    ['object pong in hall\nverb pong\n', /'pong' is defined twice/],
    ['object look in hall\noverride command look\n  pattern: p"look"\n  script {\n  }\n', /'look' is defined twice/],
    ["object CapFirst in hall\n", /'CapFirst' is already defined by Core/],
  ] as const) {
    assert.throws(() => fresh(own), (e: unknown) => e instanceof LoadError && message.test(e.message), own);
  }
  const gaze = start('override command look\n  pattern: p"look"\n  script {\n    msg("You gaze.")\n  }\n');
  assert.deepEqual(play(gaze, "look"), ["You gaze."]);
});

test("a library's command shares its name as Core's does", () => {
  const library = {
    path: "libraries/tools/tools.qv",
    text: 'command whistle\n  pattern: p"whistle"\n  blown: 0\n  script {\n    whistle.blown += 1\n    msg("{TypeOf(whistle)} {whistle.blown}")\n  }\n',
  };
  const game = start('object whistle in hall\n  blown: "never"\n', [library]);
  assert.deepEqual(play(game, "whistle"), ["object 1"]);
  assert.equal(game.evaluate("whistle.blown"), "never");
});

test("a save keeps a command apart from an object with its name, even one a newer version adds", () => {
  const command = 'command count\n  pattern: p"count"\n  n: 0\n  script {\n    this.n += 1\n    msg("{this.n}")\n  }\n';
  const library = { path: "libraries/counting/count.qv", text: command };
  const old = start("", [library]);
  assert.deepEqual(play(old, "count"), ["1"]);
  const bytes = makeSave(old, "");
  const newer = fresh("object count in hall\n  n: 50\n", "1.1", [library]);
  assert.equal(loadSave(newer, bytes).ok, true);
  assert.deepEqual(play(newer, "count"), ["2"]);
  assert.equal(newer.evaluate("count.n"), 50);
  // And with both changed.
  newer.input("undo");
  const again = fresh("object count in hall\n  n: 50\n", "1.1", [library]);
  assert.equal(loadSave(again, makeSave(newer, "")).ok, true);
  assert.deepEqual(play(again, "count"), ["2"]);
  assert.equal(again.evaluate("count.n"), 50);
});

test("libraries load before the game, which needs override to replace what they define", () => {
  const library = { path: "libraries/tools/tools.qv", text: 'type tool\n  take\nfunction Name(): string {\n  return "library"\n}\n' };
  const own = (override: string) => `object saw in hall is tool\n${override}function Name(): string {\n  return "game"\n}\n`;
  assert.equal(start(own("override "), [library]).evaluate("Name()"), "game");
  assert.throws(
    () => fresh(own(""), "1.0", [library]),
    (e: unknown) => e instanceof LoadError && /'Name' is already defined by a library \(libraries\/tools\/tools\.qv:3:1\)/.test(e.message),
  );
});

test("a value put in an attribute's list is a copy that belongs to it", () => {
  const source = `
record Entry
  n: 0
object box in hall
  things: []
command
  pattern: p"add"
  script {
    e = Entry(n: 1)
    box.things.add(e)
    e.n = 99
  }
command
  pattern: p"bump"
  script {
    box.things[0].n += 1
  }
`;
  const game = start(source);
  game.input("add");
  assert.equal(game.evaluate("box.things[0].n"), 1);
  game.input("bump");
  assert.equal(game.evaluate("box.things[0].n"), 2);
  game.input("undo");
  assert.equal(game.evaluate("box.things[0].n"), 1);
});
