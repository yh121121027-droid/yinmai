# -*- coding: utf-8 -*-
"""Meilisearch 量级测试：把 500 万合成论文灌进 Meilisearch，量索引时间 / 体积 / 查询延迟"""
import json
import os
import sys
import time
import urllib.request

import duckdb

import os
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path(os.environ.get("YINMAI_WORK", str(HERE / "work")))
WORK.mkdir(parents=True, exist_ok=True)
YINMAI = HERE.parent

BASE = "http://127.0.0.1:7701"
PQ = (WORK / "scale" / "works5m.parquet").as_posix()
OUT = (WORK / "meili_in").as_posix()
os.makedirs(OUT, exist_ok=True)
BATCH = 100000


def api(method, path, data=None, ctype="application/json"):
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", ctype)
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode("utf-8"))


def wait_task(uid, label=""):
    t0 = time.time()
    while True:
        t = api("GET", "/tasks/" + str(uid))
        if t["status"] in ("succeeded", "failed"):
            if t["status"] == "failed":
                print("TASK FAILED", t.get("error"))
            return t, time.time() - t0
        time.sleep(0.5)


# 1) 导出 ndjson 批次
if not os.path.exists(os.path.join(OUT, "batch_49.ndjson")):
    con = duckdb.connect()
    con.execute("PRAGMA threads=4")
    cur = con.execute("SELECT id, title, year, cited, tpid FROM read_parquet('%s')" % PQ)
    i = 0
    n = 0
    t0 = time.time()
    while True:
        rows = cur.fetchmany(BATCH)
        if not rows:
            break
        with open(os.path.join(OUT, "batch_%d.ndjson" % i), "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps({"id": r[0], "title": r[1], "year": r[2], "cited": r[3], "tpid": r[4]},
                                   ensure_ascii=False) + "\n")
        n += len(rows)
        i += 1
        print("export", i, n, round(time.time() - t0, 1), "s", flush=True)
    print("exported", n, "files", i, flush=True)

# 2) 建索引 + 设置
try:
    api("POST", "/indexes", json.dumps({"uid": "works", "primaryKey": "id"}).encode())
except Exception as e:
    print("index create:", e)
# 设置：只搜 title；可排序 cited/year；可过滤 tpid
res = api("PATCH", "/indexes/works/settings", json.dumps({
    "searchableAttributes": ["title"],
    "sortableAttributes": ["cited", "year"],
    "filterableAttributes": ["tpid"],
    "displayedAttributes": ["id", "title", "year", "cited", "tpid"],
}).encode())
print("settings task", res.get("taskUid"), flush=True)
wait_task(res["taskUid"])

# 3) 灌数据
files = sorted(os.listdir(OUT))
t0 = time.time()
for k, fn in enumerate(files):
    data = open(os.path.join(OUT, fn), "rb").read()
    r = api("POST", "/indexes/works/documents?primaryKey=id", data, "application/x-ndjson")
    wait_task(r["taskUid"])
    print("indexed batch", k + 1, "/", len(files), round(time.time() - t0, 1), "s", flush=True)

st = api("GET", "/indexes/works/stats")
print("STATS", json.dumps(st.get("numberOfDocuments")), "indexing", st.get("isIndexing"), flush=True)
print("TOTAL INDEX TIME", round(time.time() - t0, 1), "s", flush=True)

# 4) 查询延迟
qs = ["fusion", "fusion transport", "plasma confinement", "reactor systems", "burnup",
      "neutron transport", "thermal hydraulic", "shielding", "critical heat flux", "tritium breeding"]
ts = []
for rep in range(6):
    for q in qs:
        t1 = time.perf_counter()
        r = api("POST", "/indexes/works/search", json.dumps({"q": q, "limit": 20}).encode())
        ts.append((time.perf_counter() - t1) * 1000)
ts.sort()
print("SEARCH p50=%.1f ms p95=%.1f ms max=%.1f ms" % (ts[len(ts) // 2], ts[int(len(ts) * 0.95)], ts[-1]), flush=True)

t1 = time.perf_counter()
r = api("POST", "/indexes/works/search", json.dumps({"q": "", "filter": "tpid = 'T1'", "sort": ["cited:desc"], "limit": 20}).encode())
print("FILTER+SORT %.1f ms hits=%d" % ((time.perf_counter() - t1) * 1000, len(r.get("hits", []))), flush=True)
