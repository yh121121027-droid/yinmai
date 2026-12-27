# -*- coding: utf-8 -*-
"""扩数据：核科学 5 个主题各取被引前 600 篇，合并已有 1158 篇"""
import json
import subprocess
import time

import os
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path(os.environ.get("YINMAI_WORK", str(HERE / "work")))
WORK.mkdir(parents=True, exist_ok=True)
YINMAI = HERE.parent

CURL = r"C:\Windows\System32\curl.exe"
BASE = "https://api.openalex.org/works"
SELECT = ("id,doi,title,publication_year,cited_by_count,referenced_works,"
          "authorships,primary_topic,abstract_inverted_index,primary_location")

TOPICS = ["T10597", "T12560", "T11242", "T12299", "T10346"]


def get(url, tries=4):
    for k in range(tries):
        p = subprocess.run([CURL, "-s", "-H", "Accept: application/json",
                            "-H", "User-Agent: curl/8.4.0", url], capture_output=True)
        txt = p.stdout.decode("utf-8", "ignore")
        try:
            d = json.loads(txt)
        except Exception:
            time.sleep(6)
            continue
        if "results" in d:
            return d
        print("retry", k, str(d)[:160])
        time.sleep(8)
    raise RuntimeError("fail " + url[:120])


works = {}
try:
    for w in json.load(open((WORK / "oa_demo.json").as_posix(), encoding="utf-8")):
        works[w["id"].split("/")[-1]] = w
    print("existing", len(works))
except Exception as e:
    print("no existing", e)

for t in TOPICS:
    for page in (1, 2, 3):
        url = (BASE + "?filter=primary_topic.id:https://openalex.org/" + t +
               "&per-page=200&page=%d&sort=cited_by_count:desc&select=%s" % (page, SELECT))
        d = get(url)
        rs = d.get("results", [])
        for w in rs:
            works.setdefault(w["id"].split("/")[-1], w)
        print(t, "page", page, "got", len(rs), "total", len(works), flush=True)
        time.sleep(1.5)

json.dump(list(works.values()), open((WORK / "oa_demo2.json").as_posix(), "w", encoding="utf-8"),
          ensure_ascii=False)
print("saved", len(works))
