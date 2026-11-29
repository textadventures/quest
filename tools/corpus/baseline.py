"""Build a baseline of every element ever shipped in Core and the language
libraries, from the repo's git history, so inlined library code in published
games can be told apart from the author's own.

Output: baseline.pickle with
  core[(tag, name)] = set of content hashes
  langs[language] = set of (tag, name, hash)
  gamebook_only = set of function names only in GamebookCore files
  core_only = set of function names only in non-gamebook Core files
"""
import os
import pickle
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

from common import element_hash, script_hash, COMPARED

REPO = sys.argv[1]
blobs = [l.split() for l in open(sys.argv[2]) if l.strip()]
blobs = [(sha, path) for sha, path in blobs
         if re.search(r"(^|/)Core/", path) and "tests" not in path.lower()]
print(len(blobs), "library blobs", file=sys.stderr)

proc = subprocess.Popen(["git", "-C", REPO, "cat-file", "--batch"],
                        stdin=subprocess.PIPE, stdout=subprocess.PIPE)

core = {}
langs = {}
gb_names = set()
ta_names = set()
failed = 0
seen = set()
for sha, path in blobs:
    if sha in seen:
        continue
    seen.add(sha)
    proc.stdin.write((sha + "\n").encode())
    proc.stdin.flush()
    header = proc.stdout.readline().split()
    size = int(header[2])
    data = proc.stdout.read(size)
    proc.stdout.read(1)
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        failed += 1
        continue
    fname = path.rsplit("/", 1)[-1]
    is_lang = "/Languages/" in path
    lang = fname[:-5]
    for el in root:
        name = el.get("name")
        if name is None:
            continue
        h = script_hash(el) if el.tag in COMPARED else element_hash(el)
        core.setdefault((el.tag, name), set()).add(h)
        if is_lang and el.tag in ("template", "dynamictemplate", "verb"):
            langs.setdefault(lang, set()).add((el.tag, name, h))
        if el.tag == "function":
            if fname.startswith("Gamebook"):
                gb_names.add(name)
            elif not is_lang:
                ta_names.add(name)

proc.stdin.close()
print(len(seen), "unique blobs,", failed, "failed to parse,",
      len(core), "element names", file=sys.stderr)
pickle.dump({"core": core, "langs": langs,
             "gamebook_only": gb_names - ta_names,
             "core_only": ta_names - gb_names},
            open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "baseline.pickle"), "wb"))
print("gamebook-only functions:", len(gb_names - ta_names),
      "core-only:", len(ta_names - gb_names), file=sys.stderr)
