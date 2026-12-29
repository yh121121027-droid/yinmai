# 更新日志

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

### 安全
- 从仓库移除 OAuth Client Secret（`oauth.json` 只保留公开的 Client ID；GitHub 用设备码流程无需 secret）。
- 文库落盘加密优先用系统钥匙串 / DPAPI（Electron safeStorage），不可用时退回原生 RC4 流；旧数据可继续读。
- Electron 加固：沙箱、CSP、关闭 devTools、权限全拒、禁 webview、fuses 关闭 runAsNode。
- 弹窗层级统一（防止被底层视图遮挡导致点不到）。

### 已知未完成
- 无代码签名证书（SmartScreen 会提示「未知发布者」）。
- 云存档 / 多设备登录 / 邮箱找回密码（需要服务端，暂未部署）。
- macOS / Linux 构建。
