# -*- coding: utf-8 -*-
"""引脉 查询层 · 延迟基准（3400 篇小集，单机）"""
import random
import time

import api

ids = [r[0] for r in api.con.execute("SELECT id FROM works").fetchall()]
random.seed(42)
words = []
for (t,) in api.con.execute("SELECT title FROM works WHERE length(title) > 30 LIMIT 400").fetchall():
    ws = [x.strip(".,:;()[]").lower() for x in t.split() if len(x) >= 6]
    if ws:
        words.append(random.choice(ws))


def bench(name, fn, n):
    ts = []
    for i in range(n):
        t0 = time.perf_counter()
        fn()
        ts.append((time.perf_counter() - t0) * 1000)
    ts.sort()
    print("%-10s n=%3d  p50=%6.2f ms  p95=%6.2f ms  max=%6.2f ms" %
          (name, n, ts[n // 2], ts[int(n * 0.95)], ts[-1]))


bench("work", lambda: api.work(random.choice(ids)), 200)
bench("search", lambda: api.search(random.choice(words)), 100)
bench("refs", lambda: api.refs_of(random.choice(ids)), 100)
bench("cites", lambda: api.cites_of(random.choice(ids)), 100)
bench("sims", lambda: api.sims_of(random.choice(ids)), 100)
bench("expand", lambda: api.expand(random.choice(ids)), 50)
