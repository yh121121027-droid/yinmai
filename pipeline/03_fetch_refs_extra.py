# -*- coding: utf-8 -*-
"""补齐「被引但在 3400 篇集合之外」的高频参考文献元数据 → oa_refs_extra.json"""
import json
import subprocess
import time
from collections import Counter

import os
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path(os.environ.get("YINMAI_WORK", str(HERE / "work")))
WORK.mkdir(parents=True, exist_ok=True)
YINMAI = HERE.parent

CURL = r"C:\Windows\System32\curl.exe"
raw = json.load(open((WORK / "oa_demo2.json").as_posix(), encoding="utf-8"))
KEEP = {"T10597", "T12560", "T11242", "T12299", "T10346"}
raw = [w for w in raw if ((w.get("primary_topic") or {}).get("id") or "").split("/")[-1] in KEEP]
inside = {w["id"].split("/")[-1] for w in raw}
cnt = Counter()
for w in raw:
    for r in (w.get("referenced_works") or []):
        rid = r.split("/")[-1]
        if rid not in inside:
            cnt[rid] += 1
cand = [x for x, _ in cnt.most_common(2000)]
print("out refs unique", len(cnt), "top2000 min freq", cnt[cand[-1]])

SELECT = ("id,doi,title,publication_year,cited_by_count,referenced_works,"
          "authorships,primary_topic,abstract_inverted_index,primary_location")
out = []
for i in range(0, len(cand), 50):
    batch = cand[i:i + 50]
    flt = "|".join("https://openalex.org/" + x for x in batch)
    url = ("https://api.openalex.org/works?filter=openalex_id:" + flt +
           "&per-page=50&select=" + SELECT)
    for k in range(4):
        p = subprocess.run([CURL, "-s", "-H", "Accept: application/json", url], capture_output=True)
        try:
            d = json.loads(p.stdout.decode("utf-8", "ignore"))
            if "results" in d:
                out.extend(d["results"])
                break
        except Exception:
            pass
        time.sleep(5)
    print("batch", i // 50 + 1, "got", len(out), flush=True)
    time.sleep(1.2)

json.dump(out, open((WORK / "oa_refs_extra.json").as_posix(), "w", encoding="utf-8"), ensure_ascii=False)
print("saved", len(out))
