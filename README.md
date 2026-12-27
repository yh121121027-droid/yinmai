# 引脉（Yinmai）· 文献关系图谱

把论文之间的关系（引用、相似、同作者）画成一张图。本地优先：桌面端离线可用；
可选接本地查询服务（DuckDB + Parquet + HTTP）做在线补充。个人版免费开源（AGPL-3.0）。

## 目录

- demo/       Electron 桌面 Demo（3400 篇 · 5 个核科学主题）— 见 demo/说明.txt
- server/     查询层原型（DuckDB + Parquet + HTTP API；量级测试见 server/README.md）
- pipeline/   数据抓取与构建脚本（带中间数据）— 见 pipeline/README.md
- 说明.txt    文件夹说明

## 快速开始（Demo）

    cd demo
    npm install --registry=https://registry.npmmirror.com
    双击 启动.bat

（可选）查询服务：

    cd server
    D:\MINICONDA\python.exe server.py 8791      # 或双击 启动服务端.bat

服务端起来后，Demo 顶栏右上角会显示「● 查询服务在线」；没起就显示「○ 离线（内置包）」。

## 数据

OpenAlex（CC0）· 5 个核科学主题 × 被引前 600（T10597 为 1000）→ 3400 篇；
1523 篇有摘要；集合内引用边 18909；文本相似边 16944。
服务端另有 1975 篇「被引但不在集合内」的高频参考文献（works 共 5375）。
抓数与构建脚本在 pipeline/，可重跑（重跑结果与仓库内 data.js / parquet 逐字节一致）。

## 自检

    cd demo
    set YM_EVAL_FILE=tests\smoke.js
    node_modules\electron\dist\electron.exe .

## 许可证

AGPL-3.0，见 LICENSE。
