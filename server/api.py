# -*- coding: utf-8 -*-
"""引脉 查询层 · DuckDB over Parquet（本地原型）"""
import os

import duckdb

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data").replace("\\", "/")
con = duckdb.connect()
con.execute("PRAGMA threads=8")
con.execute(f"CREATE VIEW works AS SELECT * FROM read_parquet(['{BASE}/works_p1.parquet', '{BASE}/works_p2.parquet'])")
con.execute(f"CREATE VIEW refs AS SELECT * FROM read_parquet('{BASE}/refs.parquet')")
con.execute(f"CREATE VIEW sims AS SELECT * FROM read_parquet('{BASE}/sims.parquet')")
con.execute(f"CREATE VIEW authors AS SELECT * FROM read_parquet('{BASE}/authors.parquet')")
con.execute(f"CREATE VIEW topics AS SELECT * FROM read_parquet('{BASE}/topics.parquet')")

COLS = "w.id, w.title, w.year, w.cited, w.venue, w.tpid, w.doi"
COLS_A = "w.id, w.title, w.year, w.cited, w.venue, w.tpid, w.doi, w.abstract"


def _rows(sql, params):
    cur = con.execute(sql, params)
    names = [d[0] for d in cur.description]
    return [dict(zip(names, r)) for r in cur.fetchall()]


def work(wid):
    r = _rows(f"SELECT {COLS_A} FROM works w WHERE w.id = ?", [wid])
    return r[0] if r else None


def refs_of(wid, limit=100):
    return _rows(f"SELECT {COLS} FROM refs r JOIN works w ON w.id = r.cited WHERE r.citing = ? ORDER BY w.cited DESC LIMIT ?", [wid, limit])


def cites_of(wid, limit=100):
    return _rows(f"SELECT {COLS} FROM refs r JOIN works w ON w.id = r.citing WHERE r.cited = ? ORDER BY w.cited DESC LIMIT ?", [wid, limit])


def sims_of(wid, limit=10):
    return _rows(f"SELECT {COLS}, s.w AS sim FROM sims s JOIN works w ON w.id = s.dst WHERE s.src = ? ORDER BY s.w DESC LIMIT ?", [wid, limit])


def search(q, limit=20):
    return _rows(f"SELECT {COLS} FROM works w WHERE w.title ILIKE '%' || ? || '%' ORDER BY w.cited DESC LIMIT ?", [q, limit])


def expand(wid):
    """一次网络展开：参考文献 + 被引 + 相似，去重后返回"""
    sql = (f"WITH n AS ("
           f" SELECT cited AS id, 'ref' AS k FROM refs WHERE citing = ?"
           f" UNION ALL SELECT citing AS id, 'cit' AS k FROM refs WHERE cited = ?"
           f" UNION ALL SELECT dst AS id, 'sim' AS k FROM sims WHERE src = ?"
           f") SELECT {COLS} FROM works w JOIN n ON w.id = n.id ORDER BY w.cited DESC LIMIT 300")
    return _rows(sql, [wid, wid, wid])


def find_many(ids, limit=200):
    """按 id 列表批量取（最多 limit 条）"""
    if not ids:
        return []
    ph = ",".join(["?"] * min(len(ids), limit))
    return _rows(f"SELECT {COLS} FROM works w WHERE w.id IN ({ph})", list(ids)[:limit])


def rels(wid, limit=30):
    """一次取三种关系：参考文献 / 被引 / 相似"""
    return {"refs": refs_of(wid, limit), "cites": cites_of(wid, limit), "sims": sims_of(wid, 10)}


if __name__ == "__main__":
    w = con.execute("SELECT id, title FROM works ORDER BY cited DESC LIMIT 1").fetchone()
    print(w, work(w[0])["cited"], len(refs_of(w[0])), len(cites_of(w[0])), len(sims_of(w[0])), len(search("fusion")))
