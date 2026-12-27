# 引脉 服务端查询层（本地原型 v0.1）

一句话：把「服务端全量索引」这条路的第一段跑通——用 DuckDB 直接查 Parquet，
把「点查 / 被引 / 参考文献 / 相似 / 标题搜索 / 一次展开」这 6 个接口做出来并压了延迟。

## 目录

    build_parquet.py   oa_demo2.json → data/*.parquet（works/refs/authors/topics/sims）
    api.py             DuckDB 查询函数（work / refs_of / cites_of / sims_of / search / expand）
    server.py          stdlib HTTP 服务，默认 127.0.0.1:8765
    bench.py           延迟基准
    data/              3400 篇（5 个核科学主题）Parquet，共 ~1.4 MB

## 跑

    cd D:\Users\ALIENWARE\Desktop\引脉\server
    D:\MINICONDA\python.exe build_parquet.py     # 重新生成 parquet
    D:\MINICONDA\python.exe bench.py             # 延迟基准
    D:\MINICONDA\python.exe server.py 8765       # 起 HTTP 服务

接口（GET，返回 JSON）：

    /health
    /work?id=W...
    /refs?id=W...&limit=50
    /cites?id=W...&limit=50
    /sims?id=W...&limit=10
    /expand?id=W...
    /rels?id=W...&limit=30     三种关系一次取（refs / cites / sims）
    /search?q=fusion&limit=20

数据：works 5375 = 3400 篇主题集 + 1975 篇「被引但在集合外」的高频参考文献（fetch_refs_extra.py 拉的）。
所有响应带 Access-Control-Allow-Origin: * ，Electron 的 file:// 页面可以直接 fetch。

## Demo 接入（已完成）

index.html 里加了 SRV 客户端：

- 顶栏右上角有状态徽章：● 查询服务在线 / ○ 离线（内置包）。
- select(id) 时调 /rels?id=，把服务端返回的参考文献/被引/相似合并进本地 byId，远程多出来的
  论文（remote:true）可以点、可以加进图谱。
- 服务端不在（没起、端口不对）就自动回退到内置 data.js，不报错、不影响离线使用。
- 实测：ARC 那篇（W2155185941）本地 r=16 → 在线后 r=22，WORKS 3400 → 3406；断服务端后 r 回 16、徽章变灰。

启动：双击 server/启动服务端.bat（监听 8791），再开 demo/启动.bat。

注意：本机 8765 端口被别的程序占着（返回 426），本地测试改用 8791 端口。

## 3400 篇上的实测延迟（8 线程，单机）

    work     p50 4.45 ms   p95 10.39 ms
    search   p50 8.69 ms   p95 16.86 ms
    refs     p50 8.09 ms   p95 14.50 ms
    cites    p50 8.23 ms   p95 13.92 ms
    sims     p50 5.46 ms   p95  9.55 ms
    expand   p50 15.0 ms   p95 31.79 ms

## Meilisearch 量级测试（5M 合成标题，v1.60.2，本机 24 线程 / 15.5GB 内存）

- 数据：D:/temp/gen_scale/works5m.parquet → 50 个 ndjson 批次（各 10 万篇，5 字段：id/title/year/cited/tpid）
- 索引设置：searchableAttributes=[title]，sortable=[cited,year]，filterable=[tpid]
- 灌入：50 批 × 10 万，单批 ~5~7 秒，总计 303 s（≈1.65 万篇/秒）
- 查询：p50 19.2 ms，p95 34.4 ms，max 40.3 ms（10 条查询 × 6 轮）
- 过滤+排序（tpid=T1 按被引降序）：51.5 ms
- 磁盘：meili_data 4.3 GB（≈860 B/篇；含文档存储 + 倒排索引）
- 进程内存：索引完成后 WorkingSet ≈ 2.9 GB（mmap 计入）

对照 DuckDB（同一批 5M 行）：ILIKE 117 ms、topic 排序 50 ms → Meilisearch 约 6 倍且相关性更好。

外推 3 亿（×60）：磁盘 ~260 GB；内存若单实例线性外推 ~170 GB → 不能单实例。
结论：3 亿条要分片（每片 2000~3000 万篇，6~10 片），按 hash(id) 或主题路由；单片内存 ~10~20 GB，消费级 32GB 机器跑 1~2 片没问题。

复现：/d/temp/meili_test.py（导出+灌入+测延迟一条龙）；Meilisearch 二进制 /d/temp/meilisearch.exe、库 /d/temp/meili_data（4.3GB，测试完可删）。

## 量级外推（合成 500 万行，DuckDB 单机）

    point id（未分区）        22 ms
    search ILIKE 全表扫描    118 ms
    topic top20 排序          50 ms

外推 3 亿（×60）→ 点查 ~1.3 s、ILIKE ~7 s，说明「3 亿条秒查」必须做两件事：

1. 按 id 哈希分区（64~1024 个桶），点查只读 1 个文件；
2. 标题搜索走倒排索引（Meilisearch / Elasticsearch）或 DuckDB FTS，别用 ILIKE 全表扫。
