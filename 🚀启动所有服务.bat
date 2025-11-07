@echo off
chcp 65001 >nul
echo ╔════════════════════════════════════════════════════════╗
echo ║     🚀 Speckle Lite - 方案A 一键启动脚本              ║
echo ╚════════════════════════════════════════════════════════╝
echo.
echo 📋 将启动以下服务：
echo    1. Node.js 服务器 (http://localhost:3001)
echo    2. Python 转换服务 (http://localhost:5000)
echo    3. 前端界面 (http://localhost:3003)
echo.
echo ⏳ 正在启动服务...
echo.

:: 创建日志目录
if not exist "logs" mkdir logs

:: 启动Node.js服务器
echo [1/3] 启动 Node.js 服务器...
cd server
start "Node.js Server" cmd /k "npm start > ..\logs\nodejs-server.log 2>&1"
cd ..
timeout /t 3 /nobreak >nul

:: 启动Python转换服务
echo [2/3] 启动 Python 转换服务...
cd speckleifc-main
start "Python IFC Service" cmd /k "python start_web_server.py > ..\logs\python-service.log 2>&1"
cd ..
timeout /t 3 /nobreak >nul

:: 启动前端
echo [3/3] 启动前端界面...
cd client2
start "Frontend" cmd /k "npm run dev > ..\logs\frontend.log 2>&1"
cd ..
timeout /t 5 /nobreak >nul

echo.
echo ✅ 所有服务已启动！
echo.
echo 📊 服务状态：
echo    Node.js 服务器:    http://localhost:3001
echo    Python 转换服务:   http://localhost:5000
echo    前端界面:          http://localhost:3003
echo.
echo 📝 日志文件位置：
echo    Node.js:   logs\nodejs-server.log
echo    Python:    logs\python-service.log
echo    Frontend:  logs\frontend.log
echo.
echo 🌐 正在打开浏览器...
timeout /t 3 /nobreak >nul
start http://localhost:3003
echo.
echo ╔════════════════════════════════════════════════════════╗
echo ║  ✅ 所有服务已就绪！                                   ║
echo ║  📖 使用说明: lite\🎯方案A_使用指南.md                 ║
echo ║  🛑 关闭所有窗口以停止服务                            ║
echo ╚════════════════════════════════════════════════════════╝
echo.
pause

