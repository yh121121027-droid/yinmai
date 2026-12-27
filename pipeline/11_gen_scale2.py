# -*- coding: utf-8 -*-
"""量级测试 2：按 id 哈希分区做点查 + DuckDB FTS 全文本（500 万行）"""
import os
import time

import duckdb

import os
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path(os.environ.get("YINMAI_WORK", str(HERE / "work")))
WORK.mkdir(parents=True, exist_ok=True)
YINMAI = HERE.parent

OUT = (WORK / "scale").as_posix()
p = OUT + "/works5m.parquet"
part = OUT + "/part"

con = duckdb.connect()
con.execute("PRAGMA threads=8")
con.execute(f"CREATE TABLE w AS SELECT *, (hash(id) % 64) AS bucket FROM read_parquet('{p}')")
t0 = time.perf_counter()
con.execute(f"COPY w TO '{part}' (FORMAT PARQUET, PARTITION_BY bucket, OVERWRITE_OR_IGNORE)")
print("partitioned", round(time.perf_counter() - t0, 1), "s",
      len(os.listdir(part)), "dirs")

con2 = duckdb.connect()
con2.execute("PRAGMA threads=8")
con2.execute(f"CREATE VIEW pw AS SELECT * FROM read_parquet('{part}/*/*.parquet', hive_partitioning=true)")

t0 = time.perf_counter()
r = con2.execute("SELECT * FROM pw WHERE bucket = 31 AND id = 'W2500000'").fetchall()
print("point pruned", round((time.perf_counter() - t0) * 1000, 1), "ms rows", len(r))

ts = []
for i in range(20):
    t0 = time.perf_counter()
    con2.execute("SELECT * FROM pw WHERE bucket = ? AND id = ?", [i % 64, "W" + str(1000000 + i * 7919)]).fetchall()
    ts.append((time.perf_counter() - t0) * 1000)
ts.sort()
print("point pruned x20 p50", round(ts[10], 1), "ms")

# FTS
try:
    con2.execute("INSTALL fts; LOAD fts;")
    t0 = time.perf_counter()
    con2.execute("PRAGMA create_fts_index('w', 'id', 'title', overwrite=1)")
    print("fts build", round(time.perf_counter() - t0, 1), "s")
    t0 = time.perf_counter()
    r = con2.execute("SELECT id, title, score FROM (SELECT *, fts_main_w.match_bm25(id, 'fusion transport') AS score FROM w) WHERE score IS NOT NULL ORDER BY score DESC LIMIT 20").fetchall()
    print("fts query", round((time.perf_counter() - t0) * 1000, 1), "ms rows", len(r))
except Exception as e:
    print("fts fail", str(e)[:200])
