import json, os, re, sys, pickle
import xml.etree.ElementTree as ET
from collections import Counter
from multiprocessing import Pool
from common import script_hash, COMPARED
B = pickle.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "baseline.pickle"), "rb")); CORE = B["core"]
JS = re.compile(r"\bJS\.(\w+)"); REQ = re.compile(r"\brequest\s*\(\s*(\w+)")
EVAL = re.compile(r'\bJS\.eval\s*\(\s*"([^"]{0,60})')
def one(path):
    r = Counter()
    try: root = ET.fromstring(open(path, "rb").read())
    except Exception: return r
    texts = []
    for el in root:
        k = (el.tag, el.get("name"))
        if el.get("name") is not None and k in CORE:
            if el.tag in COMPARED and script_hash(el) not in CORE[k]: texts.append("".join(el.itertext()))
            continue
        texts.append("".join(el.itertext()))
    code = "\n".join(texts)
    for n in set(JS.findall(code)): r["js:" + n] += 1
    for n in set(REQ.findall(code)): r["req:" + n] += 1
    for m in set(EVAL.findall(code)):
        w = re.match(r"\s*\$?\(?['\"]?([#.\w-]*)", m)
        key = re.sub(r"[^A-Za-z$.#(]", "", m)[:14]
        r["evalstart:" + key] += 1
    return r
def main():
    files = sorted(os.path.join(sys.argv[1], f) for f in os.listdir(sys.argv[1]))
    tot = Counter()
    with Pool() as p:
        for r in p.imap_unordered(one, files, chunksize=20): tot.update(r)
    for pre in ("js:", "req:", "evalstart:"):
        print(pre, [(k[len(pre):], v) for k, v in tot.most_common() if k.startswith(pre)][:30])


if __name__ == "__main__":
    main()
