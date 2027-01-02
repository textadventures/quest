// The standard library: functions written in TypeScript, and the methods of
// lists, dictionaries and strings (docs/qv7/syntax.md, Scripts: values have
// methods, the game world has functions). Everything else Core needs is
// written in QV7 in core/.
//
// This is only what the slice uses. The full list comes with the spec.

import {
  Closure, Dictionary, List, Native, RichText, deepCopy, equals, isCallable, isText, plainText, toPlain, typeName,
} from "./values.ts";
import type { Value } from "./values.ts";
import { SUSPEND, TailCall, describe } from "./vm.ts";
import type { NativeFunction, VM } from "./vm.ts";
import { Element } from "./world.ts";

function arg(vm: VM, args: Value[], i: number, fn: string): Value {
  if (i >= args.length) vm.fail(`${fn} needs at least ${i + 1} argument${i === 0 ? "" : "s"}`);
  return args[i];
}

function element(vm: VM, v: Value, fn: string): Element {
  if (!(v instanceof Element)) vm.fail(`${fn} needs an object, not ${describe(v)}`);
  return v;
}

function text(vm: VM, v: Value, fn: string): string {
  if (!isText(v)) vm.fail(`${fn} needs a string, not ${describe(v)}`);
  return plainText(v);
}

function int(vm: VM, v: Value, fn: string): number {
  if (typeof v !== "number") vm.fail(`${fn} needs an int, not ${describe(v)}`);
  return v;
}

function script(vm: VM, v: Value, fn: string): Closure | Native {
  if (!isCallable(v)) vm.fail(`${fn} needs a script, not ${describe(v)}`);
  return v;
}

export function natives(): Map<string, NativeFunction> {
  const f = new Map<string, NativeFunction>();

  f.set("msg", (vm, args) => {
    vm.guardWrite("Printing");
    const v = arg(vm, args, 0, "msg");
    vm.output.paragraph(v instanceof RichText ? v : (vm.toText(v) as string | RichText));
    return null;
  });
  // EchoCommand(text) shows the command the player typed, as 6.x's Core does when game.echocommand is set.
  f.set("EchoCommand", (vm, args) => {
    vm.guardWrite("Printing");
    vm.output.command(text(vm, arg(vm, args, 0, "EchoCommand"), "EchoCommand"));
    return null;
  });
  // What the interface shows, as data the host maps to its own UI (docs/qv7/README.md, Semantic output).
  // Core's UpdateInterface sends them after every turn.
  f.set("ShowPanes", (vm, args) => {
    vm.guardWrite("Updating the panes");
    const [inventory, objects, exits, links] = [0, 1, 2, 3].map((i) => toPlain(arg(vm, args, i, "ShowPanes")));
    vm.output.ui("panes", { inventory, objects, exits, links });
    return null;
  });
  f.set("ShowLocation", (vm, args) => {
    vm.guardWrite("Updating the location");
    vm.output.ui("location", text(vm, arg(vm, args, 0, "ShowLocation"), "ShowLocation"));
    return null;
  });
  f.set("ShowStatus", (vm, args) => {
    vm.guardWrite("Updating the status");
    vm.output.ui("status", toPlain(arg(vm, args, 0, "ShowStatus")));
    return null;
  });
  f.set("error", (vm, args) => vm.fail(text(vm, arg(vm, args, 0, "error"), "error")));
  f.set("TypeOf", (vm, args) => typeName(arg(vm, args, 0, "TypeOf")));
  f.set("GetObject", (vm, args) => vm.world.get(text(vm, arg(vm, args, 0, "GetObject"), "GetObject")) ?? null);

  // 6.x's attribute tests. HasAttribute(o, "x") becomes o.x != null in QV7; these
  // three also check the type, which a null test can't.
  const slotOf = (vm: VM, args: Value[], fn: string) => {
    const o = element(vm, arg(vm, args, 0, fn), fn);
    return o.lookup(text(vm, arg(vm, args, 1, fn), fn))?.slot ?? null;
  };
  f.set("HasBoolean", (vm, args) => {
    const slot = slotOf(vm, args, "HasBoolean");
    return slot?.kind === "value" && typeof slot.value === "boolean";
  });
  f.set("HasString", (vm, args) => {
    const slot = slotOf(vm, args, "HasString");
    return (slot?.kind === "value" && isText(slot.value)) || (slot?.kind === "code" && slot.mode === "eval") || slot?.kind === "alias";
  });
  f.set("HasScript", (vm, args) => {
    const slot = slotOf(vm, args, "HasScript");
    return (slot?.kind === "code" && slot.mode === "callable") || (slot?.kind === "value" && isCallable(slot.value));
  });

  // The world's structure.
  f.set("GetDirectChildren", (vm, args) => new List(vm.world.children(element(vm, arg(vm, args, 0, "GetDirectChildren"), "GetDirectChildren"))));
  f.set("GetAllChildObjects", (vm, args) => {
    const out: Value[] = [];
    const walk = (o: Element) => {
      for (const c of vm.world.children(o)) {
        out.push(c);
        walk(c);
      }
    };
    walk(element(vm, arg(vm, args, 0, "GetAllChildObjects"), "GetAllChildObjects"));
    return new List(out);
  });
  f.set("GetExits", (vm, args) => new List(vm.world.children(element(vm, arg(vm, args, 0, "GetExits"), "GetExits"), "exit")));
  f.set("AllTurnScripts", (vm) => new List(vm.world.ofKind("turnscript")));
  f.set("AllTimers", (vm) => new List(vm.world.ofKind("timer")));
  // Verbs are commands too, as in 6.x.
  f.set("AllCommands", (vm) => new List(vm.world.ofKind("command", "verb")));

  // The parser's support from the engine (docs/qv7/parser.md).
  // ReadOnly(script) runs a script in which changing the world or printing is an error, and returns its result.
  f.set("ReadOnly", (vm, args) => {
    const fn = script(vm, arg(vm, args, 0, "ReadOnly"), "ReadOnly");
    vm.readOnly++;
    try {
      return vm.callSync(fn, []);
    } finally {
      vm.readOnly--;
    }
  });
  // Run(script, arguments) calls a script with a dictionary of named arguments, as an ordinary frame.
  f.set("Run", (vm, args) => {
    const fn = script(vm, arg(vm, args, 0, "Run"), "Run");
    const named = args[1] ?? new Dictionary();
    if (!(named instanceof Dictionary)) vm.fail(`Run needs a dictionary of arguments, not ${describe(named)}`);
    return new TailCall(fn, [], new Map((named as Dictionary).map), true);
  });
  // Undo() undoes the last turn and returns what the player typed for it, or null if there's nothing to undo.
  f.set("Undo", (vm) => vm.undo());

  f.set("RandomInt", (vm, args) => {
    vm.guardWrite("Choosing at random");
    const min = int(vm, arg(vm, args, 0, "RandomInt"), "RandomInt");
    const max = int(vm, arg(vm, args, 1, "RandomInt"), "RandomInt");
    return min + vm.random.int(max - min + 1);
  });

  // Blocking input: the script suspends here, and its frames are the saved state.
  f.set("GetInput", (vm, args) => {
    vm.waiting = { kind: "input", prompt: args[0] ?? null };
    return SUSPEND;
  });

  return f;
}

export function methods(): Map<string, Map<string, NativeFunction>> {
  const list = new Map<string, NativeFunction>();
  const asList = (r: Value) => r as List;
  list.set("add", (vm, args, _n, r) => {
    const x = arg(vm, args, 0, "add");
    vm.mutating(asList(r));
    asList(r).items.push(vm.stored(asList(r), x));
    return null;
  });
  list.set("remove", (vm, args, _n, r) => {
    const x = arg(vm, args, 0, "remove");
    const items = asList(r).items;
    const i = items.findIndex((v) => equals(v, x));
    if (i >= 0) {
      vm.mutating(asList(r));
      items.splice(i, 1);
    }
    return null;
  });
  list.set("slice", (vm, args, _n, r) => {
    const items = asList(r).items;
    const start = int(vm, arg(vm, args, 0, "slice"), "slice");
    const end = args.length > 1 ? int(vm, args[1], "slice") : items.length;
    return new List(items.slice(start, end));
  });
  list.set("copy", (_vm, _a, _n, r) => deepCopy(r));
  list.set("contains", (vm, args, _n, r) => asList(r).items.some((v) => equals(v, arg(vm, args, 0, "contains"))));
  list.set("indexOf", (vm, args, _n, r) => asList(r).items.findIndex((v) => equals(v, arg(vm, args, 0, "indexOf"))));
  list.set("filter", (vm, args, _n, r) => {
    const fn = script(vm, arg(vm, args, 0, "filter"), "filter");
    return new List(asList(r).items.filter((v) => vm.condition(vm.callSync(fn, [v]))));
  });
  list.set("map", (vm, args, _n, r) => {
    const fn = script(vm, arg(vm, args, 0, "map"), "map");
    return new List(asList(r).items.map((v) => vm.callSync(fn, [v])));
  });
  list.set("join", (vm, args, _n, r) => {
    const sep = text(vm, arg(vm, args, 0, "join"), "join");
    return asList(r).items.map((v) => plainText(vm.toText(v))).join(sep);
  });

  const dictionary = new Map<string, NativeFunction>();
  const asDict = (r: Value) => r as Dictionary;
  dictionary.set("contains", (vm, args, _n, r) => asDict(r).map.has(text(vm, arg(vm, args, 0, "contains"), "contains")));
  dictionary.set("remove", (vm, args, _n, r) => {
    const key = text(vm, arg(vm, args, 0, "remove"), "remove");
    vm.mutating(asDict(r));
    asDict(r).map.delete(key);
    return null;
  });
  dictionary.set("copy", (_vm, _a, _n, r) => deepCopy(r));
  dictionary.set("keys", (_vm, _a, _n, r) => new List([...asDict(r).map.keys()]));
  dictionary.set("values", (_vm, _a, _n, r) => new List([...asDict(r).map.values()]));

  // Strings count code points, not UTF-16 units (decision 8).
  const string = new Map<string, NativeFunction>();
  const chars = (r: Value) => [...plainText(r as string | RichText)];
  string.set("upper", (_vm, _a, _n, r) => plainText(r as string).toUpperCase());
  string.set("lower", (_vm, _a, _n, r) => plainText(r as string).toLowerCase());
  string.set("trim", (_vm, _a, _n, r) => plainText(r as string).trim());
  string.set("substring", (vm, args, _n, r) => {
    const start = int(vm, arg(vm, args, 0, "substring"), "substring");
    const c = chars(r);
    const length = args.length > 1 ? int(vm, args[1], "substring") : c.length - start;
    return c.slice(start, start + length).join("");
  });
  string.set("startsWith", (vm, args, _n, r) => plainText(r as string).startsWith(text(vm, arg(vm, args, 0, "startsWith"), "startsWith")));
  string.set("endsWith", (vm, args, _n, r) => plainText(r as string).endsWith(text(vm, arg(vm, args, 0, "endsWith"), "endsWith")));
  string.set("contains", (vm, args, _n, r) => plainText(r as string).includes(text(vm, arg(vm, args, 0, "contains"), "contains")));
  string.set("replace", (vm, args, _n, r) =>
    plainText(r as string).split(text(vm, arg(vm, args, 0, "replace"), "replace")).join(text(vm, arg(vm, args, 1, "replace"), "replace")));
  string.set("split", (vm, args, _n, r) => new List(plainText(r as string).split(text(vm, arg(vm, args, 0, "split"), "split"))));

  const record = new Map<string, NativeFunction>();
  record.set("copy", (_vm, _a, _n, r) => deepCopy(r));

  return new Map([["list", list], ["dictionary", dictionary], ["string", string], ["record", record]]);
}
