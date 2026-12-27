# -*- coding: utf-8 -*-
"""量级测试：合成 500 万行 works，看 DuckDB 点查 / 标题检索 / 排序的耗时（用于外推 3 亿）"""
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
os.makedirs(OUT, exist_ok=True)
N = 5_000_000
p = OUT.replace("\\", "/") + "/works5m.parquet"

con = duckdb.connect()
con.execute("PRAGMA threads=8")
t0 = time.perf_counter()
con.execute(f"""
CREATE TABLE w AS
SELECT 'W' || range::VARCHAR AS id,
       'Study of ' || (hash(range) % 50000)::VARCHAR || ' plasma fusion transport in '
         || (hash(range + 7) % 2000)::VARCHAR || ' reactor systems' AS title,
       1970 + (hash(range * 3) % 55) AS year,
       (hash(range * 5) % 5000) AS cited,
       'T' || (range % 5)::VARCHAR AS tpid
FROM range({N})
""")
print("gen", round(time.perf_counter() - t0, 1), "s")
t0 = time.perf_counter()
con.execute(f"COPY w TO '{p}' (FORMAT PARQUET, COMPRESSION ZSTD)")
print("write parquet", round(time.perf_counter() - t0, 1), "s", round(os.path.getsize(p) / 1e6, 1), "MB")

con2 = duckdb.connect()
con2.execute("PRAGMA threads=8")
con2.execute(f"CREATE VIEW ww AS SELECT * FROM read_parquet('{p}')")


def timed(label, sql, params, n=5):
    ts = []
    for i in range(n):
        t0 = time.perf_counter()
        r = con2.execute(sql, params).fetchall()
        ts.append((time.perf_counter() - t0) * 1000)
    ts.sort()
    print("%-22s n=%d  p50=%8.1f ms  min=%8.1f ms  rows=%d" % (label, n, ts[n // 2], ts[0], len(r)))


timed("point id", "SELECT * FROM ww WHERE id = ?", ["W" + str(N // 2)])
timed("point id (miss)", "SELECT * FROM ww WHERE id = ?", ["W999999999"])
timed("search ilike", "SELECT id,title,year FROM ww WHERE title ILIKE '%fusion%' ORDER BY cited DESC LIMIT 20", [])
timed("topic top20", "SELECT id,title,cited FROM ww WHERE tpid = 'T1' ORDER BY cited DESC LIMIT 20", [])
timed("count topic", "SELECT count(*) FROM ww WHERE tpid = 'T1'", [])
