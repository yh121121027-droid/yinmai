# -*- coding: utf-8 -*-
"""引脉 服务端查询层 · 第一步：把 demo 数据落成 Parquet（works / refs / sims / topics / authors）"""
import json
import os

import duckdb

import os
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path(os.environ.get("YINMAI_WORK", str(HERE / "work")))
WORK.mkdir(parents=True, exist_ok=True)
YINMAI = HERE.parent

OUT = (YINMAI / "server" / "data").as_posix()
os.makedirs(OUT, exist_ok=True)

raw = json.load(open((WORK / "oa_demo2.json").as_posix(), encoding="utf-8"))
KEEP = {"T10597", "T12560", "T11242", "T12299", "T10346"}
raw = [w for w in raw if ((w.get("primary_topic") or {}).get("id") or "").split("/")[-1] in KEEP]

def abs_of(w):
    inv = w.get("abstract_inverted_index")
    if not inv:
        return ""
    pos = []
    for word, idxs in inv.items():
        for i in idxs:
            pos.append((i, word))
    pos.sort()
    return " ".join(x for _, x in pos)[:1200]

works, refs, auth_rows, topic_rows = [], [], [], {}
for w in raw:
    wid = w["id"].split("/")[-1]
    tpo = w.get("primary_topic") or {}
    tpid = (tpo.get("id") or "").split("/")[-1]
    venue = ((w.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
    works.append((wid, (w.get("title") or "")[:300], w.get("publication_year") or 0,
                  w.get("cited_by_count") or 0, venue[:120], tpid,
                  (w.get("doi") or "").replace("https://doi.org/", ""), abs_of(w)))
    topic_rows[tpid] = tpo.get("display_name") or tpid
    for i, a in enumerate((w.get("authorships") or [])[:30]):
        ao = a.get("author") or {}
        auth_rows.append((wid, (ao.get("id") or "").split("/")[-1], ao.get("display_name") or "", i))
    for r in (w.get("referenced_works") or []):
        refs.append((wid, r.split("/")[-1]))

# 追加：被引但在 3400 篇集合之外的高频参考文献（fetch_refs_extra.py 拉的 ~2000 篇）
extra = json.load(open((WORK / "oa_refs_extra.json").as_posix(), encoding="utf-8"))
_have = {w[0] for w in works}
_n = 0
for w in extra:
    wid = w["id"].split("/")[-1]
    if wid in _have:
        continue
    tpo = w.get("primary_topic") or {}
    tpid = (tpo.get("id") or "").split("/")[-1]
    venue = ((w.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
    works.append((wid, (w.get("title") or "")[:300], w.get("publication_year") or 0,
                  w.get("cited_by_count") or 0, venue[:120], tpid,
                  (w.get("doi") or "").replace("https://doi.org/", ""), abs_of(w)))
    topic_rows[tpid] = tpo.get("display_name") or tpid
    for i, a in enumerate((w.get("authorships") or [])[:30]):
        ao = a.get("author") or {}
        auth_rows.append((wid, (ao.get("id") or "").split("/")[-1], ao.get("display_name") or "", i))
    _n += 1
print("extra works appended", _n)

con = duckdb.connect()
con.execute("CREATE TABLE works(id VARCHAR, title VARCHAR, year INT, cited INT, venue VARCHAR, tpid VARCHAR, doi VARCHAR, abstract VARCHAR)")
con.executemany("INSERT INTO works VALUES (?,?,?,?,?,?,?,?)", works)
con.execute("CREATE TABLE refs(citing VARCHAR, cited VARCHAR)")
con.executemany("INSERT INTO refs VALUES (?,?)", refs)
con.execute("CREATE TABLE authors(work_id VARCHAR, author_id VARCHAR, name VARCHAR, pos INT)")
con.executemany("INSERT INTO authors VALUES (?,?,?,?)", auth_rows)
con.execute("CREATE TABLE topics(id VARCHAR, name VARCHAR)")
con.executemany("INSERT INTO topics VALUES (?,?)", [(k, v) for k, v in topic_rows.items()])
# 相似对（来自 demo 计算：只保留库内）
import numpy as np  # noqa
con.execute("CREATE TABLE sims(src VARCHAR, dst VARCHAR, w DOUBLE)")
sim_rows = []
data_js = open((YINMAI / "demo" / "data.js").as_posix(), encoding="utf-8").read()
js = data_js[data_js.index("{"):data_js.rindex("}") + 1]
kb = json.loads(js)
for w in kb["works"]:
    for s in w.get("s", []):
        sim_rows.append((w["i"], s[0], float(s[1])))
con.executemany("INSERT INTO sims VALUES (?,?,?)", sim_rows)

con.execute("COPY works TO '%s/works.parquet' (FORMAT PARQUET, COMPRESSION ZSTD)" % OUT.replace("\\", "/"))
con.execute("COPY refs TO '%s/refs.parquet' (FORMAT PARQUET, COMPRESSION ZSTD)" % OUT.replace("\\", "/"))
con.execute("COPY authors TO '%s/authors.parquet' (FORMAT PARQUET, COMPRESSION ZSTD)" % OUT.replace("\\", "/"))
con.execute("COPY topics TO '%s/topics.parquet' (FORMAT PARQUET, COMPRESSION ZSTD)" % OUT.replace("\\", "/"))
con.execute("COPY sims TO '%s/sims.parquet' (FORMAT PARQUET, COMPRESSION ZSTD)" % OUT.replace("\\", "/"))
print("works", len(works), "refs", len(refs), "authors", len(auth_rows), "sims", len(sim_rows))
for f in os.listdir(OUT):
    print(" ", f, round(os.path.getsize(os.path.join(OUT, f)) / 1024, 1), "KB")
