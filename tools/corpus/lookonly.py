import os, sys, pickle
import xml.etree.ElementTree as ET
from collections import Counter
from multiprocessing import Pool
B = pickle.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "baseline.pickle"), "rb")); TA = B["core_only"]
def flag(e, n):
    c = e.find(n)
    return c is not None and (c.text or "true").strip().lower() != "false"
def one(path):
    r = Counter()
    try: root = ET.fromstring(open(path, "rb").read())
    except Exception: return r
    if len({f.get("name") for f in root.findall("function")} & TA) < 100: return r
    any_lo = False
    for e in root.iter("exit"):
        to = bool(e.get("to")); lo = flag(e, "lookonly"); rs = flag(e, "runscript") or e.find("script") is not None
        r["exits"] += 1
        if lo:
            any_lo = True
            r["lookonly"] += 1; r["lookonly_with_to" if to else "lookonly_no_to"] += 1
            if e.find("look") is not None: r["lookonly_with_look"] += 1
        elif not to:
            r["no_to_not_lookonly"] += 1
            if rs: r["no_to_with_script"] += 1
    r["games_with_lookonly"] += any_lo
    return r
def main():
    d = sys.argv[1]; files = sorted(os.path.join(d, f) for f in os.listdir(d))
    t = Counter()
    with Pool() as p:
        for r in p.imap_unordered(one, files, chunksize=20): t.update(r)
    for k, v in sorted(t.items()): print(f"{k:24}{v:>9}")
if __name__ == "__main__":
    main()
