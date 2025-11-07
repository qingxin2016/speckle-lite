@echo off
chcp 65001 >nul
echo.
echo ╔══════════════════════════════════════════════╗
echo ║     🔄 重启 Node.js 服务                      ║
echo ╚══════════════════════════════════════════════╝
echo.
echo 💡 提示：重启后新的请求体限制(500MB)将生效
echo.
echo ⏳ 正在停止现有服务...
echo    请在其他终端按 Ctrl+C 停止Node.js服务
echo    然后再运行此脚本
echo.
pause
echo.
echo 🚀 启动 Node.js 服务...
echo.
npm start

