# 更新日志

## v0.1.0 增补（2026-12-29 晚）

### 安全与依赖
- electron 33.4.11 → 45.8.2；pdfjs-dist 3.11.174 → 6.5.438（修 CVE-2024-4367，legacy 版经 esbuild 打成 IIFE 放 lib/）；overrides tar≥8.0.2 / minimatch≥11.0.8 / semver≥7.8.6。
- Dependabot 开放告警 83 → 0；npm audit 0。
- git 历史中的旧 OAuth Client Secret 已用 filter-repo 全部替换为 ***REMOVED*** 并强推（旧值仍需在 GitHub / ORCID 后台轮换）。

### 功能与修复
- 默认联网（无 key 也能切联网，走共享额度并提示领免费 key）；OpenAlex Key 保存前先调接口验证；401 明确提示且不自动删 key。
- 状态徽章按数据源显示：● 联网（OpenAlex）/ ● 本地查询服务 / ○ 本地（内置包）。
- 修复「我的」下拉菜单被领域视图压住点不到（z-index 700）；toast 提到 900。
- 设置 →「支持引脉（打赏）」：微信赞赏码（demo/assets/donate_wx.png），缺图自动隐藏。

### 文档
- README：宏伟构想、商业模式（课题组团队版 + 翻译/OCR 单位额度）、联系与合作、支持引脉、许可证双许可说明；新增 CLA.md、SECURITY.md、docs/SIGNING.md（签名三方案）。

## v0.1.0 (2026-12-29)

首个公开测试版（Windows x64，AGPL-3.0）。

### 功能
- 联网模式（默认）：OpenAlex 全库，领域球图数字走 group_by，领域/专题/期刊列表与搜索走 API；失败自动回退本地 40 万篇离线包。
- 本地兜底：内置 40 万篇（27 领域 / 252 细分 / 300 期刊），断网可用。
- 关系图谱：相似文献 / 参考文献 / 被引 / 同作者 / 更早更晚，热力上色（时间×被引），节点可拖。
- 我的文库：多文库、PDF/ZIP 导入自动识别题录、按细分领域归类、GB/T 7714 / BibTeX / RIS 导出、全文 JSON 备份与恢复。
- 全文翻译：整篇 PDF 逐段译成中文，生成 A4 中文 PDF 存到原文件旁 `译文\`，并自动进「我的文库 · 译文」；默认绑定免费 AI 接口（Pollinations），可换任意 OpenAI 兼容接口。
- 开放获取全文下载（保存到 `下载\引脉文献\`）+ 左栏 pdf.js 整篇预览。
- 扫描件 OCR：渲染成图后交给视觉模型（需自行填视觉模型，例如 glm-4v-flash）。
- 登录：ORCID / GitHub / 邮箱本地账号（PBKDF2 密码哈希）。
- 主题：浅色/深色 + 5 套色系（默认石墨灰）；界面为 Hermes 风格（Inter + 等宽标签，中性黑白）。
- 自动更新：启动 6 秒静默检查 + 顶栏「更新」，确认后自动下载安装包（SHA-256 校验，有 .sha256 时强制比对）、自动快照本地数据到 userDataackup\ 后再启动安装器，装完自动退出旧进程；账号/文库等数据在 `%APPDATA%\yinmai-demo`，升级与卸载都不会删（nsis deleteAppDataOnUninstall=false）。


### 账号中心（新）
- 多维度绑定：邮箱 / GitHub / ORCID 可绑到同一个 uid，从任一方式登录都进同一份文库（绑定时自动合并旧文库）。
- 首次登录进入 3 步引导：① 姓名/单位/主页 ② 研究方向（多选 27 领域）+ 简介 ③ 登录方式绑定。
- 个人资料对话框：改昵称/单位/研究方向/主页/简介；绑定/解绑各登录方式（至少保留一种）；顶部用户名为入口。
- 轻社交：文库可导出「构筑码」（gzip+base64，类似炉石套牌码），别人粘贴导入即复刻该文库；构筑码里带作者名片快照，导入后可就地「关注 / 私信」（无服务器，消息存本机草稿）。
- 「学术名片」（类似 ORCID 公开页，轻社交）：头像首字母、姓名、单位、方向标签、ORCID/GitHub/邮箱/主页标识、文库论文与被引 Top 8；可复制文本、保存为 HTML 名片。

### 安全
- 从仓库移除 OAuth Client Secret（`oauth.json` 只保留公开的 Client ID；GitHub 用设备码流程无需 secret）。
- 文库落盘加密优先用系统钥匙串 / DPAPI（Electron safeStorage），不可用时退回原生 RC4 流；旧数据可继续读。
- Electron 加固：沙箱、CSP、关闭 devTools、权限全拒、禁 webview、fuses 关闭 runAsNode。
- 弹窗层级统一（防止被底层视图遮挡导致点不到）。

### 已知未完成
- 无代码签名证书（SmartScreen 会提示「未知发布者」）。
- 云存档 / 多设备登录 / 邮箱找回密码（需要服务端，暂未部署）。
- macOS / Linux 构建。
