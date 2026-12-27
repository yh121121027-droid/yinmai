# -*- coding: utf-8 -*-
"""OpenAlex 3551 篇（5 个核科学主题）→ 引脉 demo 的 data.js"""
import json
import os
from collections import defaultdict

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

import os
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path(os.environ.get("YINMAI_WORK", str(HERE / "work")))
WORK.mkdir(parents=True, exist_ok=True)
YINMAI = HERE.parent

raw = json.load(open((WORK / "oa_demo2.json").as_posix(), encoding="utf-8"))
print("raw", len(raw))
KEEP = {"T10597", "T12560", "T11242", "T12299", "T10346"}
raw = [w for w in raw if ((w.get("primary_topic") or {}).get("id") or "").split("/")[-1] in KEEP]
print("kept", len(raw))


def abs_of(w):
    inv = w.get("abstract_inverted_index")
    if not inv:
        return ""
    pos = []
    for word, idxs in inv.items():
        for i in idxs:
            pos.append((i, word))
    pos.sort()
    return " ".join(wd for _, wd in pos)


works = []
topic_count = defaultdict(int)
topic_name = {}
for w in raw:
    wid = w["id"].split("/")[-1]
    au = []
    for a in (w.get("authorships") or [])[:6]:
        aobj = a.get("author") or {}
        au.append([(aobj.get("id") or "").split("/")[-1], aobj.get("display_name", "")])
    venue = ((w.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
    refs = [r.split("/")[-1] for r in (w.get("referenced_works") or [])]
    tpo = w.get("primary_topic") or {}
    tpid = (tpo.get("id") or "").split("/")[-1]
    tpname = tpo.get("display_name") or ""
    if tpid:
        topic_count[tpid] += 1
        topic_name[tpid] = tpname
    works.append({
        "i": wid, "t": (w.get("title") or "")[:200], "y": w.get("publication_year"),
        "c": w.get("cited_by_count") or 0, "v": venue[:60], "au": au,
        "tpid": tpid, "tp": tpname, "doi": (w.get("doi") or "").replace("https://doi.org/", ""),
        "a": abs_of(w)[:700], "r": refs,
    })

ids = {w["i"] for w in works}
cited_by = defaultdict(list)
for w in works:
    for r in w["r"]:
        if r in ids:
            cited_by[r].append(w["i"])
for w in works:
    w["ce"] = cited_by.get(w["i"], [])
    w["r"] = [r for r in w["r"] if r in ids]

vec = TfidfVectorizer(stop_words="english", min_df=2, max_features=80000,
                      sublinear_tf=True, token_pattern=r"(?u)\b[a-zA-Z][a-zA-Z\-]{2,}\b")
texts = [(w["t"] + " " + w["a"]).lower() for w in works]
X = vec.fit_transform(texts)
X = normalize(X)
print("X", X.shape)
S = (X @ X.T).toarray().astype(np.float32)
np.fill_diagonal(S, 0)
K = 5
for i, w in enumerate(works):
    row = S[i]
    idx = np.argpartition(-row, K)[:K + 1]
    idx = idx[np.argsort(-row[idx])]
    sim = []
    for j in idx:
        if j == i:
            continue
        if row[j] >= 0.12:
            sim.append([works[j]["i"], round(float(row[j]), 3)])
        if len(sim) >= K:
            break
    w["s"] = sim

authors = defaultdict(int)
for w in works:
    for aid, nm in w["au"]:
        if aid:
            authors[(aid, nm)] += 1
top_authors = sorted(authors.items(), key=lambda kv: -kv[1])[:80]

topics = sorted([{"id": k, "name": topic_name.get(k, k), "n": v} for k, v in topic_count.items() if v >= 100],
                key=lambda x: -x["n"])
print("topics", topics)

out = {
    "meta": {"n": len(works), "topics": len(topics),
             "source": "OpenAlex · CC0 · 5 个核科学主题 · 每主题被引前 600",
             "generated": "2026-12-28"},
    "works": works,
    "authors": [{"id": a, "name": n, "n": c} for (a, n), c in top_authors],
    "topics": topics,
}

out_path = (YINMAI / "demo" / "data.js").as_posix()
js = "window.KB = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n"
open(out_path, "w", encoding="utf-8").write(js)
print("written", out_path, round(os.path.getsize(out_path) / 1e6, 2), "MB")
print("with abstract", sum(1 for w in works if w["a"]), "sim edges", sum(len(w["s"]) for w in works),
      "cit edges", sum(len(w["r"]) for w in works))
