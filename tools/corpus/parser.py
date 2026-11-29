import os, re, sys, pickle, json
import xml.etree.ElementTree as ET
from collections import Counter
from multiprocessing import Pool
from common import script_hash, COMPARED
B = pickle.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "baseline.pickle"), "rb")); CORE = B["core"]; TA = B["core_only"]
PARSER_FNS = {"HandleCommand","HandleNextCommandQueueItem","HandleSingleCommand","HandleSingleCommandPattern","ResolveNextName",
  "AddToResolvedNames","ResolveName","ResolveNameInternal","ResolveNameFromList","ResolveNameList","ResolveNextNameListItem",
  "ResolveNameListItem","ResolveNameListItemFinished","UnresolvedCommand","HandleMultiVerb","GetScope","GetScoping","CompareNames",
  "GenerateMenuChoices","ProcessScopeCommand"}
def one(path):
    r = Counter(); lists = {}
    try: root = ET.fromstring(open(path, "rb").read())
    except Exception: return r, lists
    fn = {f.get("name") for f in root.findall("function")}
    if len(fn & TA) < 100: return r, lists
    r["games"] = 1
    author = []
    for el in root:
        k = (el.tag, el.get("name"))
        if el.get("name") is not None and k in CORE:
            if el.tag in COMPARED and script_hash(el) not in CORE[k]:
                author.append(el)
                if el.tag == "function" and el.get("name") in PARSER_FNS:
                    lists.setdefault("override", []).append(el.get("name"))
            continue
        author.append(el)
    if lists.get("override"): r["games_override_parser_fn"] = 1
    g = root.find("game")
    if g is not None:
        for a in ("unresolvedcommandhandler", "scopebackdrop", "changecommandscope", "parserignoreprefixes", "multiplecommands"):
            if g.find(a) is not None: r["game." + a] = 1
    seen = set()
    aliases = Counter(); alts = 0; objs = 0
    for el in author:
        for o in el.iter("object"):
            objs += 1
            if o.find("alt") is not None: alts += 1
            a = (o.findtext("alias") or o.get("name") or "").strip().lower()
            if a: aliases[a] += 1
            for c in o:
                if c.tag == "changecommandscope": seen.add("obj.changecommandscope")
                if c.tag == "scopebackdrop": seen.add("obj.scopebackdrop")
        for cmd in el.iter("command"):
            sc = cmd.findtext("scope")
            if sc: lists.setdefault("scope", []).extend(s.split("=")[-1].strip() for s in sc.split("|"))
            if cmd.find("allow_all") is not None or cmd.find("multiple") is not None: seen.add("cmd.allow_all")
            if cmd.find("changecommandscope") is not None: seen.add("cmd.changecommandscope")
            if cmd.find("unresolved") is not None: seen.add("cmd.unresolved")
            if cmd.find("isoops") is not None: seen.add("cmd.isoops")
    for s in seen: r[s] = 1
    if objs: r["objects"] += objs; r["objects_with_alt"] += alts
    if any(n > 1 for n in aliases.values()): r["games_with_duplicate_alias"] = 1
    r["duplicate_alias_groups"] += sum(1 for n in aliases.values() if n > 1)
    return r, lists
def main():
    d = sys.argv[1]; files = sorted(os.path.join(d, f) for f in os.listdir(d))
    t = Counter(); ov = Counter(); sc = Counter()
    with Pool() as p:
        for r, l in p.imap_unordered(one, files, chunksize=20):
            t.update(r); ov.update(set(l.get("override", []))); sc.update(l.get("scope", []))
    for k, v in sorted(t.items()): print(f"{k:32}{v:>9}")
    print("overrides", ov.most_common(20)); print("scopes", sc.most_common(15))
if __name__ == "__main__":
    main()
