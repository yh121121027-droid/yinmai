# 引脉 · pipeline（数据抓取与构建脚本）

所有脚本用同一个中间目录 `work/`（默认 `pipeline/work`，可用环境变量 `YINMAI_WORK` 改）。
`work/` 里已经带了两份中间结果（oa_demo2.json 32MB、oa_refs_extra.json 16MB），
所以不联网也能从 02 开始重跑；从 01 开始重跑才会去 OpenAlex 拉数。

Python 解释器：D:\MINICONDA\python.exe（有 numpy / sklearn / duckdb）。
本机系统 python3 3.14 缺 sklearn，别拿它跑 02。

## 顺序

    01_fetch_topics.py        OpenAlex 5 个核科学主题 × 被引前 600 → work/oa_demo2.json（约 3551 条）
    02_build_demo_data.py     work/oa_demo2.json → demo/data.js（3400 篇 / 1523 摘要 / 16944 相似边 / 18909 引用边）
    03_fetch_refs_extra.py    集合外高频被引文献（前 2000）元数据 → work/oa_refs_extra.json（1975 篇）
    04_build_server_parquet.py 三份文件 → server/data/*.parquet（works 5375 / refs 100210 / sims 16944）

已核对：02 与 04 用 work/ 里的数据重跑，产物与仓库里的 demo/data.js、server/data/works.parquet 逐字节一致
（md5 cb1efdc143aec20304f4263fdeb017fa / 95b48d4692e2df8ad2f26ed28ed9a223）。

## 量级测试（合成数据，不是真全量）

    10_gen_scale.py     合成 500 万行 works → work/scale/works5m.parquet（48MB）
    11_gen_scale2.py    按 id 哈希分 64 桶 + DuckDB FTS（结论：FTS 查一次 5.8s，不能用，换 Meilisearch）
    12_meili_test.py    灌进 Meilisearch（需先起 127.0.0.1:7701）→ 索引 303s / 搜索 p50 19.2ms / 库 4.3GB

## 数字口径（当前）

- 主题 5 个：T10597 核反应堆物理与工程 1000、T11242 核材料 600、T10346 磁约束聚变 600、
  T12299 辐射屏蔽材料 600、T12560 核工程热工水力学 600（合计 3400）
- 摘要 1523/3400（45%，OpenAlex 有一半论文本来就没摘要）
- 相似边 16944（标题+摘要词级 TF-IDF 余弦，每篇取前 5 且 ≥0.12）
- 引用边 18909（集合内）；服务端另有 1975 篇集合外高频参考文献，在线时能显示
