"""Single pass over the corpus. Prints aggregate counts only (no game names
or titles) to results.json.

Usage: python3 analyse.py CORPUS_DIR [LIMIT]
"""
import json
import os
import pickle
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from multiprocessing import Pool

from common import element_hash, script_hash, COMPARED

B = pickle.load(open(os.path.join(os.path.dirname(__file__), "baseline.pickle"), "rb"))
CORE = B["core"]
LANGS = B["langs"]
GB_ONLY = B["gamebook_only"]
CORE_ONLY = B["core_only"]

SCRIPT_TAGS = {"script"}
LIB_TAGS = {"function", "type", "template", "dynamictemplate", "verb", "command",
            "delegate", "javascript", "turnscript", "timer", "walkthrough"}
STRING_LIT = re.compile(r'"((?:[^"\\]|\\.)*)"')
TP_CMD = re.compile(r"\{(=|[A-Za-z_][\w]*)(?=[:\s}])")
TP_KNOWN = {"object", "command", "page", "exit", "once", "notfirst", "random",
            "rndalt", "img", "if", "either", "eval", "=", "i", "b", "u", "s",
            "colour", "color", "back", "font", "here", "nothere", "popup",
            "select", "counter", "rndalt", "cmd", "command", "left", "right",
            "center", "centre", "code", "big", "small", "sub", "sup", "br",
            "lookup", "show", "hide", "dialogue", "ask", "tell", "random",
            "rndint", "nthere", "mapsize"}
CALLBACK = {
    "get input {": re.compile(r"\bget\s+input\s*\{"),
    "ask (...) {": re.compile(r"\bask\s*\("),
    "show menu (...) {": re.compile(r"\bshow\s+menu\s*\("),
    "ShowMenu(...)": re.compile(r"\bShowMenu\s*\("),
    "wait {": re.compile(r"\bwait\s*\{"),
    "SetTimeout(...)": re.compile(r"\bSetTimeout(ID)?\s*\("),
    "on ready {": re.compile(r"\bon\s+ready\s*\{"),
}
JS_CALL = re.compile(r"\bJS\.\w+")
SLOT = re.compile(r"\(\?<\w+>\.[*+]\??\)")
SIMPLE_GROUP = re.compile(r"\((?:\?:)?[\w '\-|]*\)\??")
SIMPLE_REST = re.compile(r"^\^?[\w '\-|#]*\$?$")


def is_script_el(el, parent_tag):
    return el.get("type") == "script" or el.tag in SCRIPT_TAGS or \
        (parent_tag == "function" and False)


DATA_TYPES = {"string", "int", "double", "boolean", "stringlist", "simplestringlist",
              "objectlist", "stringdictionary", "objectdictionary", "list", "dictionary",
              "object", "simplepattern", "simpleobjectlist", "simplestringdictionary"}


def walk_text(el, in_script, out_script, out_text):
    """Collect script source and plain text from author content."""
    t = el.get("type")
    script = in_script or t == "script" or el.tag in SCRIPT_TAGS or el.tag == "function" \
        or (t is not None and t not in DATA_TYPES and t != "scriptdictionary")
    if el.text and el.text.strip():
        (out_script if script else out_text).append(el.text)
    for c in el:
        child_script = (script and c.tag != "pattern") or \
            (t == "scriptdictionary" and c.tag == "item")
        walk_text(c, child_script, out_script, out_text)
    for k, v in el.attrib.items():
        if k not in ("name", "type", "parameters", "alias", "to", "key") and v.strip():
            out_text.append(v)


def pattern_kind(p):
    p = p.strip()
    if not (p.startswith("^") or "(?<" in p or "\\" in p):
        return "template"
    alts = SLOT.sub("SLOT", p)
    prev = None
    while prev != alts:
        prev = alts
        alts = SIMPLE_GROUP.sub("G", alts)
    if all(SIMPLE_REST.match(a.strip()) for a in alts.split("|")) and \
            not re.search(r"[\\\[\]*+{}]", alts):
        return "regex-simple"
    return "regex-complex"


def analyse(path):
    r = Counter()
    lists = {}
    try:
        data = open(path, "rb").read()
    except OSError:
        r["read_error"] += 1
        return r, lists
    head = data[:200].decode("utf-8", "replace")
    m = re.search(r"Saved by Quest (\d+\.\d+)", head)
    r["saved_by:" + (m.group(1) if m else "none")] += 1
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        r["parse_error"] += 1
        return r, lists
    r["parsed"] += 1
    r["asl:" + str(root.get("version"))] += 1
    if root.find("include") is not None:
        r["has_include"] += 1
        for inc in root.findall("include"):
            ref = inc.get("ref", "")
            r["include_ref:" + (ref if ref.endswith("Core.aslx") or "/" not in ref and ref in
                                ("English.aslx",) else "other")] += 1

    fnames = {f.get("name") for f in root.findall("function")}
    gb = len(fnames & GB_ONLY)
    ta = len(fnames & CORE_ONLY)
    kind = "gamebook" if gb >= 3 and ta < 100 else ("textadventure" if ta >= 100 else "neither")
    r["kind:" + kind] += 1

    # Language, by matching templates against each language library.
    tmpl = set()
    for el in root:
        if el.tag in ("template", "dynamictemplate", "verb") and el.get("name"):
            tmpl.add((el.tag, el.get("name"), element_hash(el)))
    best, score = None, 0
    for lang, s in LANGS.items():
        if lang.startswith("Editor"):
            continue
        n = len(tmpl & s)
        if n > score:
            best, score = lang, n
    r["lang:" + (best or "unknown")] += 1

    # Library vs author elements.
    stock = Counter()
    modified = []
    author_els = []
    lib_fps = []
    for el in root:
        name = el.get("name")
        key = (el.tag, name)
        if name is not None and key in CORE:
            if el.tag not in COMPARED:
                continue
            if script_hash(el) in CORE[key]:
                stock[el.tag] += 1
                r["stock:" + el.tag] += 1
            else:
                r["modified:" + el.tag] += 1
                modified.append(el.tag + ":" + name)
                author_els.append(el)
        else:
            author_els.append(el)
            if el.tag in ("function", "type", "command") and name:
                h = script_hash(el) if el.tag in COMPARED else element_hash(el)
                lib_fps.append(el.tag + ":" + name + ":" + h)
    r["core_stock_elements"] += sum(stock.values())
    r["core_modified_elements"] += len(modified)
    if modified:
        r["games_with_core_modified"] += 1
    lists["modified"] = modified
    lists["lib_fps"] = lib_fps

    # Objects: names, nesting, spaces.
    obj_names = []
    depth_max = 0

    def objs(el, d):
        nonlocal depth_max
        for c in el.findall("object"):
            obj_names.append(c.get("name") or "")
            depth_max = max(depth_max, d)
            objs(c, d + 1)
    objs(root, 1)
    r["objects"] += len(obj_names)
    lists["depth"] = [depth_max]
    lists["nobj"] = [len(obj_names)]
    spaced = [n for n in obj_names if " " in n.strip()]
    if spaced:
        r["games_with_spaced_object_names"] += 1
    r["spaced_object_names"] += len(spaced)

    # Attribute names with spaces (saved as <attr name="...">).
    spaced_attrs = 0
    for a in root.iter("attr"):
        if " " in (a.get("name") or "").strip():
            spaced_attrs += 1
    if spaced_attrs:
        r["games_with_spaced_attr_names"] += 1
    r["spaced_attr_names"] += spaced_attrs

    # Unnamed elements in author content.
    for tag in ("command", "turnscript", "timer", "exit", "walkthrough", "verb"):
        for el in root.iter(tag):
            if tag in ("command", "verb") and el.get("name") and (tag, el.get("name")) in CORE:
                continue
            r[tag + ":total"] += 1
            if not el.get("name"):
                r[tag + ":unnamed"] += 1

    # Text and scripts of author content.
    scripts, texts = [], []
    for el in author_els:
        walk_text(el, False, scripts, texts)
    script_src = "\n".join(scripts)
    literals = [m.group(1) for m in STRING_LIT.finditer(script_src)]
    code_only = STRING_LIT.sub('""', script_src)
    all_text = texts + literals
    r["script_lines"] += script_src.count("\n") + (1 if script_src else 0)
    lists["script_lines"] = [script_src.count("\n")]

    interp = sum(len(re.findall(r"\{[A-Za-z_]\w*(?:\.\w+)+\}", t)) for t in all_text)
    if interp:
        r["games_using_obj_attr_interp"] += 1
    r["obj_attr_interp"] += interp
    if any(re.search(r"\{=", t) for t in all_text):
        r["games_using_eq_expr"] += 1
    plain_brace = 0
    for t in texts:
        for m in re.finditer(r"\{(?![=A-Za-z_][\w]*[.:\s}])", t):
            plain_brace += 1
            lists.setdefault("plain_brace_samples", []).append(t[max(0, m.start() - 40):m.start() + 40])
    if plain_brace:
        r["games_with_plain_text_braces"] += 1
    if any("|" in t and not re.search(r"\{[^}]*\|", t) for t in texts if "<" not in t[:1]):
        r["games_with_pipe_in_text"] += 1
    tp_used = set()
    literal_brace = 0
    for t in all_text:
        for m in TP_CMD.finditer(t):
            tp_used.add(m.group(1))
        stripped = TP_CMD.sub("", t)
        # A { not starting a known command shape.
        for m in re.finditer(r"\{(?![=A-Za-z_][\w]*[:\s}])", t):
            literal_brace += 1
            lists.setdefault("brace_samples", []).append(t[max(0, m.start() - 30):m.start() + 30])
    for c in tp_used:
        r["tp:" + (c if c in TP_KNOWN else "other")] += 1
        if c not in TP_KNOWN:
            lists.setdefault("tp_other", []).append(c)
    if tp_used:
        r["games_using_tp"] += 1
    if literal_brace:
        r["games_with_other_braces"] += 1
    if any("@@@open@@@" in t or "@@@close@@@" in t for t in all_text):
        r["games_with_brace_escape"] += 1

    # Spaced names: where they're referred to.
    if spaced:
        in_code = in_literal = in_text = in_keys = 0
        braces = [b for t in all_text for b in re.findall(r"\{[^{}]*\}", t)]
        keys = {k.text.strip() for k in root.iter("key") if k.text}
        for n in set(spaced):
            if re.search(r"(?<![\w\"])" + re.escape(n) + r"(?![\w\"])", code_only):
                in_code += 1
            if any(l == n for l in literals):
                in_literal += 1
            if any(n in b for b in braces):
                in_text += 1
            if n in keys:
                in_keys += 1
        r["spaced_ref_dict_key"] += in_keys
        if in_literal:
            r["games_spaced_ref_exact_literal"] += 1
        r["spaced_ref_in_code"] += in_code
        r["spaced_ref_exact_literal"] += in_literal
        r["spaced_ref_in_text"] += in_text
        if in_text:
            r["games_spaced_ref_in_text"] += 1

    # Callback forms and JS.
    any_cb = False
    for k, rx in CALLBACK.items():
        if rx.search(code_only):
            r["callback:" + k] += 1
            if k not in ("SetTimeout(...)", "on ready {"):
                any_cb = True
    if any_cb:
        r["games_with_input_callback"] += 1
    if JS_CALL.search(code_only):
        r["games_using_JS_calls"] += 1
    if any(el.tag == "javascript" for el in author_els):
        r["games_with_javascript_element"] += 1

    # Author command patterns.
    for el in author_els:
        for cmd in el.iter("command"):
            p = cmd.find("pattern")
            if p is not None and p.text:
                r["pattern:" + pattern_kind(p.text)] += 1

    # Game element attributes.
    g = root.find("game")
    if g is not None:
        lists["game_attrs"] = sorted({c.tag if c.tag != "attr" else "attr:" + (c.get("name") or "")
                                      for c in g})
    kind_prefixed = Counter({kind + "/" + k: v for k, v in r.items()
                             if not k.startswith(("kind:", "saved_by:", "asl:"))})
    r.update(kind_prefixed)
    lists["brace_samples"] = lists.get("plain_brace_samples", [])[:3]
    return r, lists


def main():
    d = sys.argv[1]
    files = sorted(os.path.join(d, f) for f in os.listdir(d) if f.endswith(".aslx"))
    if len(sys.argv) > 2:
        files = files[:int(sys.argv[2])]
    total = Counter()
    modified = Counter()
    lib_fps = Counter()
    game_attrs = Counter()
    tp_other = Counter()
    depth = Counter()
    braces = []
    nobj, lines = [], []
    with Pool() as pool:
        for i, (r, lists) in enumerate(pool.imap_unordered(analyse, files, chunksize=20)):
            total.update(r)
            modified.update(set(lists.get("modified", [])))
            lib_fps.update(set(lists.get("lib_fps", [])))
            game_attrs.update(lists.get("game_attrs", []))
            tp_other.update(set(lists.get("tp_other", [])))
            for x in lists.get("depth", []):
                depth[x] += 1
            nobj += lists.get("nobj", [])
            if len(braces) < 400:
                braces += lists.get("brace_samples", [])
            lines += lists.get("script_lines", [])
            if i % 2000 == 0:
                print(i, file=sys.stderr)

    def pct(xs, q):
        xs = sorted(xs)
        return xs[int(q * (len(xs) - 1))] if xs else None

    out = {
        "files": len(files),
        "totals": dict(sorted(total.items())),
        "core_modified_top": modified.most_common(60),
        "shared_non_core_top": [(k.rsplit(":", 1)[0], n) for k, n in lib_fps.most_common(80)],
        "game_attrs_top": game_attrs.most_common(150),
        "tp_other_top": tp_other.most_common(40),
        "object_depth": dict(sorted(depth.items())),
        "brace_samples": braces,
        "objects_per_game": {q: pct(nobj, q) for q in (0.5, 0.9, 0.99)},
        "script_lines_per_game": {q: pct(lines, q) for q in (0.5, 0.9, 0.99)},
    }
    json.dump(out, open("results.json", "w"), indent=1)
    print(json.dumps(out["totals"], indent=1))


if __name__ == "__main__":
    main()
