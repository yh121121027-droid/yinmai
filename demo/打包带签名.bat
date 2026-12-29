@echo off
chcp 65001 >nul
cd /d "%~dp0"
if "%CSC_LINK%"=="" (
  echo 需要先买代码签名证书（.pfx/.p12），并设置环境变量：
  echo     set CSC_LINK=D:\path\to\cert.pfx
  echo     set CSC_KEY_PASSWORD=证书密码
  echo 然后再运行本脚本，electron-builder 会自动签名安装包。
  pause
  exit /b 1
)
echo 使用证书: %CSC_LINK%
call npx electron-builder --win nsis
if errorlevel 1 (
  echo 打包或签名失败，检查 CSC_LINK / CSC_KEY_PASSWORD 是否正确。
  pause
  exit /b 1
)
echo 打包完成。验证签名: signtool verify /pa /v dist\yinmai-0.2.1-setup.exe
pause
