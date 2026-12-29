# 代码签名指南（Windows）

未签名的安装包在 Windows 上会弹出「未知发布者 / SmartScreen 已保护你的电脑」提示。
买证书并签名后即可消除（EV 证书可当天消除，OV 证书需要积累声誉）。

## 三种可选方式

| 方式 | 价格参考 | 特点 | 适合 |
|---|---|---|---|
| Azure Trusted Signing | 约 US$9.99/月 | 微软托管签名，不需要买硬件 U 盘；需 Azure 订阅并通过组织/个人身份验证 | 个人开发者、小团队（推荐） |
| OV 代码签名证书（Sectigo / DigiCert / SSL.com 等） | 约 US$200–400/年 | 给 .pfx 文件，签名后 SmartScreen 需几周积累声誉 | 已注册公司/个体户 |
| EV 代码签名证书 | 约 US$300–600/年 | 硬件 U 盘或云 HSM，签名后 SmartScreen 立即信任 | 有预算、要求即刻无提示 |

> 买证书需要实名身份与付款，这部分要账号持有人自己去办。拿到证书后按下面步骤即可。

## 已拿到 .pfx 证书（OV / EV 导出）

1. 把证书放到本机（不要放进仓库）。设置环境变量：

       set CSC_LINK=D:\certs\yinmai-codesign.pfx
       set CSC_KEY_PASSWORD=你的证书密码

2. 双击 `demo\打包带签名.bat`（等价于 `npx electron-builder --win nsis`）。
   electron-builder 会自动用 `signtool` 给 `引脉.exe`、卸载程序与安装包签名并加时间戳。

3. 验证签名：

       signtool verify /pa /v demo\dist\yinmai-0.1.0-setup.exe

   期望看到 `Successfully verified` 和你的证书主体名。

## 用 Azure Trusted Signing

1. 在 Azure 门户创建 Trusted Signing 账户与证书配置文件（Certificate Profile），完成身份验证。
2. 在 `demo\package.json` 的 `build.win` 里加（electron-builder 26+ 原生支持）：

       "azureSignOptions": {
         "publisherName": "你的发布者名称",
         "endpoint": "https://wus2.codesigning.azure.net/",
         "codeSigningAccountName": "你的账户名",
         "certificateProfileName": "你的证书配置名"
       }

3. 用 `az login` 登录（或设置 AZURE_TENANT_ID / AZURE_CLIENT_ID / AZURE_CLIENT_SECRET），
   再跑 `npx electron-builder --win nsis` 即可自动签名。

## 注意

- 证书与密码、`CSC_*`、Azure 凭据永远不要提交进仓库。
- 签完名后才上传 Release 附件；更新包的 SHA-256 仍要重新生成。
- 签名只影响「未知发布者」提示，不影响应用内自动更新的 SHA-256 校验逻辑。
