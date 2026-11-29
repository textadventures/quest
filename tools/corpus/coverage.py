"""Count which element kinds, attribute types and script statements authors
use, in games counted once each. Aggregates only, to coverage.json."""
import json
import os
import pickle
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from multiprocessing import Pool

from common import script_hash, COMPARED

B = pickle.load(open(os.path.join(os.path.dirname(__file__), "baseline.pickle"), "rb"))
CORE = B["core"]
GB_ONLY = B["gamebook_only"]
CORE_ONLY = B["core_only"]

STATEMENTS = {
    "ask": r"\bask\s*\(", "create exit": r"\bcreate\s+exit\b", "create timer": r"\bcreate\s+timer\b",
    "create turnscript": r"\bcreate\s+turnscript\b", "create": r"\bcreate\s*\(",
    "destroy": r"\bdestroy\s*\(", "dictionary add": r"\bdictionary\s+add\b",
    "dictionary remove": r"\bdictionary\s+remove\b", "do": r"\bdo\s*\(", "error": r"\berror\s*\(",
    "finish": r"^\s*finish\b", "firsttime": r"\bfirsttime\b", "otherwise": r"\botherwise\b",
    "for": r"\bfor\s*\(", "foreach": r"\bforeach\s*\(", "get input": r"\bget\s+input\b",
    "if": r"\bif\s*\(", "insert": r"\binsert\s*\(", "invoke": r"\binvoke\s*\(",
    "list add": r"\blist\s+add\b", "list remove": r"\blist\s+remove\b", "msg": r"\bmsg\s*\(",
    "on ready": r"\bon\s+ready\b", "picture": r"\bpicture\s*\(", "play sound": r"\bplay\s+sound\b",
    "request": r"\brequest\s*\(", "return": r"^\s*return\b", "rundelegate": r"\brundelegate\s*\(",
    "set": r"\bset\s*\(", "show menu": r"\bshow\s+menu\b", "start transaction": r"\bstart\s+transaction\b",
    "stop sound": r"\bstop\s+sound\b", "switch": r"\bswitch\s*\(", "undo": r"^\s*undo\b",
    "wait": r"\bwait\s*\{", "while": r"\bwhile\s*\(", "JS.": r"\bJS\.\w+",
    "Eval(": r"\bEval\s*\(", "GetObject(": r"\bGetObject\s*\(", "Template(": r"\bTemplate\s*\(",
    "DynamicTemplate(": r"\bDynamicTemplate\s*\(", "SetTimeout(": r"\bSetTimeout\s*\(",
    "SetTurnTimeout(": r"\bSetTurnTimeout\s*\(", "game.pov =": r"\bgame\.pov\s*=(?!=)",
    "ChangePOV(": r"\bChangePOV\s*\(", "CloneObject": r"\bCloneObject\w*\s*\(",
    "GetAttribute/set by name": r"\b(GetAttribute|HasAttribute)\s*\(\s*\w+\s*,\s*[^\"\s]",
    "do by name": r"\bdo\s*\(\s*\w+\s*,\s*[^\"\s]", "AddToResources/GetFileURL": r"\b(GetFileURL|AddToResources)\b",
    "DoesInherit": r"\bDoesInherit\s*\(", "SetObjectFlagOn": r"\bSetObjectFlag(On|Off)\s*\(",
    "RunDelegate fn": r"\bRunDelegateFunction\s*\(", "IsDefined": r"\bIsDefined\s*\(",
    "ToString/ToInt": r"\b(ToInt|ToDouble|ToString)\s*\(", "Ask(": r"\bAsk\s*\(",
    "ShowMenu(": r"\bShowMenu\s*\(", "GetInput(": r"\bGetInput\s*\(", "lambda-ish ScriptDictionary": r"\bNewScriptDictionary\b",
    "turn script enable": r"\bEnableTurnScript\s*\(", "timer enable": r"\bEnableTimer\s*\(",
    "javascript eval": r"\bJS\.eval\s*\(", "request(RunScript": r"request\s*\(\s*RunScript",
}
STATEMENTS = {k: re.compile(v, re.M) for k, v in STATEMENTS.items()}


def analyse(path):
    r = Counter()
    try:
        root = ET.fromstring(open(path, "rb").read())
    except (OSError, ET.ParseError):
        return r
    fnames = {f.get("name") for f in root.findall("function")}
    gb = len(fnames & GB_ONLY)
    ta = len(fnames & CORE_ONLY)
    kind = "gamebook" if gb >= 3 and ta < 100 else ("textadventure" if ta >= 100 else "neither")
    r["kind:" + kind] = 1

    author = []
    for el in root:
        name = el.get("name")
        key = (el.tag, name)
        if name is not None and key in CORE:
            if el.tag in COMPARED and script_hash(el) not in CORE[key]:
                author.append(el)
            continue
        author.append(el)

    tags = set()
    nested = set()
    types = set()
    scripts = []

    def walk(el, path, in_script):
        t = el.get("type")
        if t:
            types.add(t)
        s = in_script or t == "script" or el.tag in ("script", "function") or \
            (t is not None and t not in DATA and t != "scriptdictionary")
        if s and el.text:
            scripts.append(el.text)
        for c in el:
            if c.tag in ("object", "command", "exit", "turnscript", "verb", "timer", "type"):
                nested.add(el.tag + ">" + c.tag)
            walk(c, path + [c.tag], (s and c.tag != "pattern") or (t == "scriptdictionary" and c.tag == "item"))

    for el in author:
        tags.add(el.tag)
        walk(el, [el.tag], False)
    for el in root.iter():
        if el.tag in ("implied", "delegate", "resource", "output", "editor", "tab", "control",
                      "javascript", "walkthrough", "include", "verbtemplate", "listextend"):
            tags.add("anywhere:" + el.tag)
        if el.get("type") == "listextend":
            types.add("listextend")
    code = "\n".join(scripts)
    for t in tags:
        r["tag:" + t] = 1
    for n in nested:
        r["nested:" + n] = 1
    for t in types:
        r["type:" + t] = 1
    for k, rx in STATEMENTS.items():
        if rx.search(code):
            r["stmt:" + k] = 1
    return Counter({kind + "/" + k: v for k, v in r.items()}) + r


DATA = {"string", "int", "double", "boolean", "stringlist", "simplestringlist", "objectlist",
        "stringdictionary", "objectdictionary", "list", "dictionary", "object", "simplepattern",
        "simpleobjectlist", "simplestringdictionary", "simpleobjectdictionary", "listextend"}


def main():
    d = sys.argv[1]
    files = sorted(os.path.join(d, f) for f in os.listdir(d) if f.endswith(".aslx"))
    total = Counter()
    with Pool() as pool:
        for r in pool.imap_unordered(analyse, files, chunksize=20):
            total.update(r)
    json.dump(dict(sorted(total.items())), open("coverage.json", "w"), indent=1)


if __name__ == "__main__":
    main()
