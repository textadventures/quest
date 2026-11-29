import os, sys, pickle
import xml.etree.ElementTree as ET
from collections import Counter
from multiprocessing import Pool
B = pickle.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "baseline.pickle"), "rb"))
GB, TA = B["gamebook_only"], B["core_only"]
OPP = {"north":"south","south":"north","east":"west","west":"east","northeast":"southwest","southwest":"northeast",
       "northwest":"southeast","southeast":"northwest","up":"down","down":"up","in":"out","out":"in"}
IGNORE = {"alias", "to", "name"}
def sig(e):
    return tuple(sorted((c.tag, (c.text or "").strip()) for c in e if c.tag != "inherit" or "direction" not in (c.get("name") or "")))
def one(path):
    r = Counter()
    try: root = ET.fromstring(open(path, "rb").read())
    except Exception: return r
    fn = {f.get("name") for f in root.findall("function")}
    if not (len(fn & TA) >= 100): return r
    r["games"] = 1
    exits = {}
    def walk(o):
        for c in o:
            if c.tag == "exit":
                frm = o.get("name"); to = c.get("to"); a = (c.get("alias") or "").lower()
                exits.setdefault(frm, []).append((a, to, c))
            elif c.tag == "object":
                walk(c)
    walk(root)
    any_oneway = any_bent = any_asym = False
    for frm, lst in exits.items():
        for a, to, e in lst:
            r["exits"] += 1
            if not to: r["no_to"] += 1; continue
            if a not in OPP: r["nonstd_dir"] += 1
            back = [x for x in exits.get(to, []) if x[1] == frm]
            if not back:
                r["oneway"] += 1; any_oneway = True; continue
            straight = [x for x in back if OPP.get(a) == x[0]]
            if straight:
                r["reciprocal"] += 1
                if sig(e) != sig(straight[0][2]):
                    r["reciprocal_differs"] += 1; any_asym = True
                    d1 = dict(sig(e)); d2 = dict(sig(straight[0][2]))
                    for k in set(d1) | set(d2):
                        if d1.get(k) != d2.get(k):
                            side = "both" if k in d1 and k in d2 else "one"
                            r["diff:" + k + ":" + side] += 1
                if e.find("locked") is not None and (e.find("locked").text or "").strip() == "true":
                    r["locked_exit"] += 1
                    other = straight[0][2].find("locked")
                    if other is None or (other.text or "").strip() != "true": r["locked_one_side"] += 1
            else:
                r["bent"] += 1; any_bent = True
    r["games_with_oneway"] += any_oneway; r["games_with_bent"] += any_bent; r["games_with_asym_pair"] += any_asym
    return r
def main():
    d = sys.argv[1]; files = sorted(os.path.join(d, f) for f in os.listdir(d))
    t = Counter()
    with Pool() as p:
        for r in p.imap_unordered(one, files, chunksize=20): t.update(r)
    for k, v in sorted(t.items(), key=lambda kv: -kv[1])[:45]: print(f"{k:40}{v:>9}")
if __name__ == "__main__":
    main()
