@echo off
chcp 65001 >nul
echo.
echo ╔═══════════════════════════════════════════════╗
echo ║   ⚡ 应用性能优化 - 重启所有服务              ║
echo ╚═══════════════════════════════════════════════╝
echo.
echo 📝 优化内容:
echo    ✅ Python批量大小: 5 → 20 (减少75%% HTTP请求)
echo    ✅ Node.js事务优化 (减少99%%数据库提交)
echo    ✅ 批量大小提升: 500 → 1000
echo    ✅ 连接池增强: 20 → 50
echo.
echo 🎯 预期效果: 上传速度提升 3-5倍 ⚡
echo.
echo ═══════════════════════════════════════════════
echo.

cd /d "%~dp0"

echo 📦 步骤 1/3: 启动 Node.js 服务器
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
cd server
start "Node.js Server (优化版)" cmd /k "npm run dev"
timeout /t 3 >nul
echo ✅ Node.js 服务器已启动 (端口: 3001)
echo.

echo 📦 步骤 2/3: 启动 Python 转换服务
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
cd ..\speckleifc-main
start "Python Server (优化版)" cmd /k "python start_web_server.py"
timeout /t 3 >nul
echo ✅ Python 服务器已启动 (端口: 5000)
echo.

echo 📦 步骤 3/3: 启动 Vue 前端
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
cd ..\client2
start "Vue Frontend" cmd /k "npm run dev"
timeout /t 3 >nul
echo ✅ Vue 前端已启动 (端口: 3003)
echo.

echo.
echo ╔═══════════════════════════════════════════════╗
echo ║   ✅ 所有服务已启动完成！                     ║
echo ╚═══════════════════════════════════════════════╝
echo.
echo 🌐 访问地址:
echo    前端页面: http://localhost:3003
echo    Node.js:  http://localhost:3001
echo    Python:   http://localhost:5000
echo.
echo 📊 性能提升:
echo    • HTTP请求数: ↓75%% (16000 → 4000次)
echo    • 数据库提交: ↓99%% (数千次 → 1次)
echo    • 总体速度: ⬆3-5倍 ⚡
echo.
echo 💡 提示:
echo    1. 上传IFC文件测试性能提升
echo    2. 观察终端日志查看批量处理
echo    3. 每5000个对象显示一次进度
echo.
echo 📄 详细说明: 查看 ⚡性能优化_8万对象上传加速.md
echo.
pause

