# 引脉（Yinmai）· 文献关系图谱 · 致力于共产主义

把论文之间的关系（引用、相似、同作者）画成一张图。本地优先：桌面端离线可用；
可选接本地查询服务（DuckDB + Parquet + HTTP）做在线补充。个人版免费开源（AGPL-3.0）。

> 如果引脉帮到了你：点右上角 **Sponsor**（[微信赞赏码](demo/assets/donate_wx.png) / [支持引脉](#%E6%94%AF%E6%8C%81%E5%BC%95%E8%84%89)），或去 Release 点个 Star。打赏自愿，不影响任何功能。

## 下载

- GitHub Releases（最新版，含安装版 / 免安装版 / .sha256）：
  https://github.com/yh121121027-droid/yinmai/releases/latest
- 国内镜像（GitHub 直连慢/下不动时用）：
  蓝奏云：https://——（待填）
  夸克网盘：https://——（待填）
- 安装版 `yinmai-<版本>-setup.exe`（可自定义安装目录、可卸载，不用卸载重装）；
  免安装版 `yinmai-<版本>-portable.exe`（双击即用，不写注册表，不需要管理员权限）。
- 没签名，Windows 首次运行可能提示「未知发布者」：点「更多信息 → 仍要运行」。
- 跟新版：应用内顶栏「更新」，或启动 6 秒后自动检查 GitHub Releases。

## 目录

- demo/      Electron 桌面端（40 万篇 · 27 个领域 / 300 种期刊 / 个人文库）— 见 demo/说明.txt
- server/    查询层原型（DuckDB + Parquet + HTTP API）— 见 server/README.md
- pipeline/  数据抓取与构建脚本 — 见 pipeline/README.md
- 说明.txt   文件夹说明

## 现在能做什么

- 登录页：真登录 —— 邮箱注册/登录（密码走原生 C 核心 PBKDF2-HMAC-SHA256 加盐哈希）、ORCID 一键跳官方授权页（任何人用自己 ORCID 登录，自动取姓名/ORCID iD）、GitHub 一键跳授权页（自动取 @login 与昵称）；会话记住，可退出；我的文库按账号分开存，未登录点我的文库会先跳登录
- 领域球图：27 个领域球（大小=篇数）＋ 交叉领域小球（红色）；球可拖动；悬停放大 5%；配色跟图标（蓝 + 红）
- 第一种分类：领域 → 细分领域（如 医学 → Surgery / Cardiology…）→ 文献
- 第二种分类：按期刊名（索引 300 种，可搜名称；如 Cancer Research 388 篇）
- 文献图谱：相似文献 / 参考文献 / 被引 / 同作者 / 更早 / 更晚，摘要点开时才加载
- 个人文库（可建多个、自定义名称）：从大图谱「＋加入文库」，或导入 PDF / ZIP（自动识别标题、作者、年份、DOI、摘要、参考文献）
- 个人知识图谱：打开任一文库即看它自己的关系图（文库内按标题+摘要算相似，球图里直接画相似连线）
- 热力图：文献球颜色=热力（发表时间×被引，0 蓝 → 1 红），节点下标注「热 0.xx」，图例带 0→1 渐变条
- 文库落盘用 Fortran 写的 RC4 流加密（native/ym_rc4.f90 + native/ym_auth.c，见 demo/native/）

## 联网模式（默认，可选本地兜底）

两档数据源：顶栏「联网 / 本地」按钮切换（默认联网），OpenAlex API Key 在「我的 → 设置 → OpenAlex API Key」里配（不填也能用共享额度）：

- 联网：领域球图数字走 `group_by=primary_topic.field.id`（全库 4.6 千万/领域）；进领域/专题走 `filter=primary_topic.field.id:<id>[,primary_topic.subfield.id:<id>]&sort=cited_by_count:desc&per-page=200`；搜索走 `search=`；摘要点开才取（单篇实体查询免费）；参考文献/相似用 API 自带的 referenced_works / related_works
- Key：填邮箱一键领（POST https://api.openalex.org/api-keys，去邮箱点确认链接后生效），或粘贴已有 key；免费额度 $1/天
- 本地：原来那 40 万篇、27 领域分片照常可用（断网/额度用完时自动回退到它）
- 联网失败（无网 / 429 / key 未激活）会自动回退本地分片并 toast 提示
- 联网期刊在线化：按期刊模式下球图走 `group_by=primary_location.source.id`（全库前 200 种），点期刊 `filter=primary_location.source.id:S…` 拉文献；离线仍用本地 300 种索引
- 联网细分领域全量：按领域后 `group_by=primary_topic.subfield.id` 返回该领域全部 subfield（253 个），中文名从本地 252 细分表映射（缺的留英文名），点球用 subfield id 直接筛
- 扫描件 PDF 识别：全文翻译发现没有文字层时，把每页渲成 JPEG 交给「视觉模型」（AI 框里可选填，如 glm-4v-flash / Qwen2.5-VL，走同一个 OpenAI 兼容接口）转文本再翻译（最多 30 页）
- 检查更新：顶栏「更新」+ 启动 6 秒后静默检查 GitHub Releases latest（API 挂了走网页 redirect 兜底），有新版本弹窗去下载页
- 性能：进领域先用本地缓存立刻画出来再后台联网刷新（`oaCachedFor` 秒显）
- 官网落地页：`site/index.html`（免费下载 / 功能介绍 / 三步开始）
- 代码签名：未买证书（安装时 Windows 显示「未知发布者」，不影响使用）。拿到证书后的操作见 `docs/SIGNING.md`：设 `CSC_LINK`（.pfx 路径）+ `CSC_KEY_PASSWORD`，双击 `demo/打包带签名.bat`（或 `npx electron-builder --win nsis`）会自动签名；Azure Trusted Signing 约 US$9.99/月，EV 证书可立即消除 SmartScreen 提示
- 自动更新：顶栏「更新」或启动 6 秒后后台查 GitHub Releases；有新版本 → 确认后主进程下载安装包到 `下载\引脉更新\` 并 `shell.openPath` 直接启动安装程序（取消则打开下载页）
- 联网下载自动存本地：领域拉取、搜索命中、补取的摘要都写进 `userData/oa_cache.json`（上限 4000 篇，最旧淘汰）；下次进同一领域先合并本地缓存（之前下过的也留着），断网/额度用完时用缓存兜底；「Key」对话框里显示已缓存篇数，可一键清缓存
- 免费全文下载：详情页有开放获取 PDF 时出现「全文 PDF（开放获取）」和「⬇ 免费下载到本地」按钮，存到 `下载\引脉文献\年份 - 作者 - 标题.pdf`，下完可直接「打开文件夹」；返回网页/非 PDF 会被识破并提示
- 左侧 PDF 预览：选中论文（OpenAlex 论文，且本地已下载或有开放获取链接）时，左栏展开「PDF 预览」，用 pdf.js 逐页渲染整个文件、可滚动；非论文（如文库导入的其他文档）不触发预览
- AI 翻译：默认自动绑定免费接口 Pollinations（https://text.pollinations.ai/openai，模型 openai，免 Key，开箱即用）；顶栏「AI」里可换任意 OpenAI 兼容接口（预设：硅基流动免费模型 / 智谱 GLM-4-Flash / OpenRouter :free，Key 可留空），带「测试」按钮；摘要区「AI 翻译」按钮把标题+摘要译成中文，译文盒中文宋体、英文数字 Times New Roman；译文随缓存保存
- 阅读 / 对照（批注）：详情页或「我的文库」每篇的「读」按钮打开全屏阅读器 —— 原文 PDF 与中文译文 PDF 并排对照（可开关）、按比例同步滚动、缩放 50%–300%（按钮或 Ctrl+滚轮、还能「适应」）；高亮用拖框圈区域（黄/绿/蓝/粉四色，自动摘录所圈文字），批注用点页面插笔记，点已有标记可改备注/删；右侧批注列表按页跳转，一键导出 Markdown 存盘；批注按论文存在本地。
- 左侧 PDF 预览也支持放大/缩小/适应（Ctrl+滚轮）。
- 浅色/深色两套开场动画（intro.mp4 / intro_dark.mp4），按主题自动切换。
- 文章图谱在本地数据缺边时按题录相近（标题词、同专题、同作者）自动补相似连线。
- 字号可调：阅读器里译文可切「译文文本」视图，A−/A+ 改字号（11–28px）；设置 → 界面与显示 → 界面字号 可整体缩放 90%–140%。
- 全文翻译（免费，主入口）：详情页「🌐 全文翻译成中文 PDF（免费）」把整篇 PDF 的文字按页、1800 字一段逐段译成中文，生成 `原PDF同目录\译文\原名译文.pdf`（宋体 + Times New Roman，A4 打印排版），并自动进「我的文库 · 译文」库。
- 两条来源都能翻：① 联网的开放获取论文（有开放获取链接即可，不用先下载）② 用户自己的 PDF（文库导入时记住原路径，拿不到原路径就存一份到 userData/pdfstore），文库行有「译」按钮直接整篇翻译。摘要区「AI 译摘要」只是快速预览。
- PDF 自动识别题录：论文有 PDF（已下载或开放获取链接）时自动用 pdf.js 提前 10 页文本 + guessPaper 识别标题 / DOI / 作者 / 年份 / 摘要，缺的字段自动补上，详情里显示「PDF 自动识别 → 标题 … DOI … 作者 N 位」；详情页新增「导出参考文献」三条按钮（GB/T 7714 / BibTeX / RIS）

## 健壮性 & 安全加固

- 健壮性：全局 error / unhandledrejection 兜底（只记日志+轻提示不打断界面）；所有 fetch/net.fetch 都带超时（OpenAlex 20s、下载 60s、AI 180s），超时给中文提示；全文翻译逐段重试 3 次、连续 4 段失败才停，防重入（_trBusy/_zhBusy），超 50 万字拒翻，去重文件名循环有上限，左侧预览最多画 120 页
- 加固：Electron fuses（runAsNode=false、禁 NODE_OPTIONS、禁 CLI inspect、asar 完整性校验、只从 asar 加载、Cookie 加密）；contextIsolation + sandbox + nodeIntegration=false；生产态关 devTools 并拦 F12/Ctrl+Shift+I/J/C/Ctrl+U；权限请求一律拒绝；禁 webview；外链只走系统浏览器、页面不能被导航走；CSP 白名单（只许 self + api.openalex.org + 各家 AI 接口 + 127.0.0.1）

## 快速开始（Demo）

    cd demo
    npm install --registry=https://registry.npmmirror.com
    双击 启动.bat
    或直接装打好的包：dist/yinmai-1.0.2-setup.exe

（可选）查询服务：

    cd server
    D:\MINICONDA\python.exe server.py 8791      # 或双击 启动服务端.bat

状态徽章按当前数据源显示：联网模式「● 联网（OpenAlex）」；本地模式且本机查询服务（127.0.0.1:8791）在跑「● 本地查询服务」；否则「○ 本地（内置包）」。

## 数据

- OpenAlex（CC0）快照 2026-10-01 / 2026-08-01 两个分片 → 40 万篇，覆盖 27 个 field
- 摘要 254,951 篇有（63.7%）；其余 OpenAlex 源头就没有（界面会注明）
- 相似边 1,900,408 条（同领域内 标题+摘要 TF-IDF，每篇前 5）
- 领域球图索引：demo/data/fields_index.js（含中文名、细分领域、交叉领域）
- 期刊索引：demo/data/journals_index.js（前 300 种）
- 按领域分片：demo/data/f_<fid>.js（lite，不含摘要）；摘要桶：demo/data/abs/ab_<fid>_<k>.js（16 桶，点开某篇时才加载那一桶）
- 原有 3400 篇核科学核心数据仍在 demo/data.js
- 服务端 parquet：works 405,375 行（works_p1/p2.parquet），refs 109,027，sims 1,917,352

## 内存

- 切换领域时卸载上一个领域的分片（只留当前领域）
- 摘要按 1/16 桶懒加载，列表/搜索不再复制一份索引数组
- 载入「医学」53,181 篇后 JS 堆 ~130MB，进程总计约 0.6GB；登录页基线约 0.4GB

## 自检

    cd demo
    set YM_EVAL_FILE=tests\verify_all.js
    node_modules\electron\dist\electron.exe .
    # 还有 tests\verify_lib_edge.js（文库边界）、tests\fieldmap_v2.js（领域/细分/期刊）、tests\mem_low_check.js

## 宏伟构想

引脉的目标，是让任何一位没有机构数据库订阅的使用者，都能免费完成完整的文献调研流程：检索文献、梳理关系、阅读全文、译成中文、导出引文。个人版永久免费；协作与机构服务面向课题组和科研单位提供，商业收入来自机构，不来自个人用户。

### 四阶段路线

1. **个人科研工作站（当前版本已实现）**
   检索文献、关系图谱、全文阅读、中文翻译、个人文库与引文导出（GB/T 7714、BibTeX、RIS）。个人版全部功能永久免费，无付费墙、无试用期，不以用户数据变现。
2. **学术身份层**
   支持以 ORCID、GitHub、邮箱等多种方式绑定同一学术身份；文库与学术名片随身份迁移。公开名片可展示研究方向、代表性文献与引用关系，使文献图谱呈现研究者之间的知识结构。
3. **协作图谱**
   面向课题组与机构的共享文库、领域专题、同行关注与文献追踪。不设信息流和推荐算法，只保留科研工作真正需要的功能：判断相关性、发现同行、补全遗漏文献。
4. **机构可持续模式**
   个人版持续免费开源；团队版与批量翻译、OCR 额度面向课题组和科研机构收费；不设功能锁，不将个人数据商用，不提供付费排序。

### 商业模式

**课题组团队版（年费）**
- 内容：课题组共享文库、组内文献图谱、新生入门清单、组会文献追踪、成员与席位管理、单位邮箱域名绑定、Zotero / EndNote / NoteExpress 批量导入。
- 定价：按课题组年费，拟定 10 席以内 1200～2400 元/年，超出部分按席位计费。
- 结算：支持对公合同与发票，可由课题组科研经费列支。

**翻译与 OCR 单位额度**
- 个人免费翻译永久保留；机构批量翻译与扫描件 OCR 按年提供额度包（例如 500 篇/年），用以覆盖模型调用成本。

### 原则

1. **个人免费**：个人版全部功能永久免费，不设付费墙。
2. **开源开放**：以 AGPL-3.0 发布，数据格式开放，可随时导出迁移。
3. **本地优先**：离线可用，联网可选，数据存储于用户本地设备。
4. **开放数据**：基于 OpenAlex 等公共数据源，不将科学计量数据私有化。
5. **不滥用用户**：不向第三方出售用户数据，不强制登录，不将学术身份用于商业变现。

## 联系与合作

- 邮箱：yh121121027@163.com
- GitHub：[@yh121121027-droid](https://github.com/yh121121027-droid)
- 项目主页：https://yh121121027-droid.github.io/yinmai/

欢迎反馈问题、提交建议，以及课题组团队版、机构合作洽谈，请通过以上邮箱联系。

## 支持引脉

引脉是个人版永久免费的开源项目，不接受付费墙，也不靠卖数据。如果它帮到了你，可以选择：

- 打赏：App 内「我的 → 设置 → 支持引脉（打赏）」有微信赞赏码与支付宝收款码，也可直接扫码；打赏完全自愿，换不换都不影响任何功能。
- 微信赞赏码（直接扫码）：

  ![微信赞赏码](demo/assets/donate_wx.png)

- GitHub 点 Star，或把项目转发给同学、课题组。
- 单位合作、课题组团队版请发邮件到 yh121121027@163.com（可签对公合同、开发票），单位业务不走打赏。

## 安装与校验

下载 Release 里的 `yinmai-1.0.2-setup.exe`（Windows 10/11 x64）双击安装。

- 未购买代码签名证书，Windows 首次运行会提示「未知发布者 / SmartScreen 已保护你的电脑」→ 点「更多信息 → 仍要运行」。这是未签名程序的正常提示。
- 校验安装包（下载后建议比对）：

      certutil -hashfile yinmai-1.0.2-setup.exe SHA256
      # 期望：2f2d8d25d6f0e7fd90d358778ec7734688788d17f9df79e1df996e31f476d7cb

  也可以直接比对 Release 附件里的 `yinmai-1.0.2-setup.exe.sha256`（同名同值）。

## 许可证

以 **AGPL-3.0** 发布（全文见 LICENSE）。

**双许可说明**：个人版与社区版采用 AGPL-3.0；如需机构商业授权或闭源团队版，可另行签署商业许可（如课题组团队版授权）。向本项目提交贡献即视为同意 `CLA.md` 中的贡献者许可条款，以便项目维护者能够以 AGPL-3.0 与商业许可两种方式授权同一份代码。第三方贡献者保留其贡献的著作权。

## 安全说明（必读）

- 本仓库不再包含任何 OAuth Client Secret：`demo/oauth.json` 只保留公开的 GitHub / ORCID **Client ID**。
  - GitHub 登录默认走设备码流程（只看 Client ID，不需要 secret）。
  - ORCID 需要 Client Secret：把带 secret 的 `oauth.json` 放在 `%APPDATA%\yinmai-demo\oauth.json`（与账号数据同目录；也可放程序所在目录），重启生效；也可在登录框里直接填。该文件不要提交进仓库。
- ⚠️ 历史版本曾误提交真实 secret：已用 `git filter-repo --replace-text` 把旧提交里的 secret 全部替换为 `***REMOVED***`（全历史扫描 0 命中）；旧值已先后在 GitHub（Settings → Developer settings → OAuth Apps → Reset client secret）与 ORCID 开发者后台轮换并实测有效（ORCID client_credentials 通过；GitHub 新 secret 通过）。新值只放本机 `%APPDATA%\yinmai-demo\oauth.json`，不进仓库。
- 文库落盘加密优先用系统 DPAPI / 钥匙串（Electron safeStorage，前缀 `S2`），不可用时回退原生 RC4 流。
- CI 会检查 `demo/oauth.json` 里没有 secret。

## 自动更新与校验

- 顶栏「更新」或启动 6 秒后静默检查；发现新版本 → 下载安装包到 `下载\引脉更新\` → 启动安装器。
- Release 附件附带同名 `.sha256`；下载完成后应用会拉取并比对，不一致直接丢包报错。
- 本地生成校验：`certutil -hashfile yinmai-1.0.2-setup.exe SHA256`
- 更新不丢账号：数据在 `%APPDATA%\yinmai-demo`（localStorage / 文库 / oa_cache）。⚠️ 不要给 package.json 加顶层 `productName`——那会把数据目录改成 `%APPDATA%\引脉`，等于丢掉老用户的账号。更新前应用会自动把 `ym_*` 本地数据快照到 `%APPDATA%\yinmai-demoackup\preupdate-*.json`（保留最近 5 份）。

## CI

- 工作流模板在 `ci/ci.yml`（因当前 token 无 workflow 权限，未放进 .github）：仓库 Settings → Actions 启用后，把 `ci/ci.yml` 复制到 `.github/workflows/ci.yml` 提交即可。
- 内容：`node --check` 语法检查、禁止 `demo/oauth.json` 含 secret、Windows 下跑 `tests/verify_all.js`。
