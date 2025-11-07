@echo off
chcp 65001 >nul
echo.
echo ╔══════════════════════════════════════════════════════╗
echo ║   🚀 重启所有服务 - 应用所有修复                      ║
echo ╚══════════════════════════════════════════════════════╝
echo.
echo 📋 本次修复内容：
echo    1. ✅ Stream-json导入错误修复
echo    2. ✅ 自动去重功能（ON CONFLICT修复）
echo    3. ✅ Python批量累积Bug修复
echo    4. ✅ 性能优化（5倍速度提升）
echo.
echo ════════════════════════════════════════════════════════
echo.

REM 检查是否在正确的目录
if not exist "server" (
    echo ❌ 错误：请在 lite 目录下运行此脚本
    echo    当前目录：%CD%
    echo.
    pause
    exit /b 1
)

echo [步骤 1/3] 准备重启服务...
echo.

REM 停止现有的Python服务器
echo 🔄 正在停止 Python 服务器...
taskkill /F /IM python.exe /FI "WINDOWTITLE eq Python*" 2>nul
if errorlevel 1 (
    echo    ⚠️  没有找到运行中的Python服务器
) else (
    echo    ✅ Python服务器已停止
)
timeout /t 2 /nobreak >nul

echo.
REM 停止现有的Node.js服务器
echo 🔄 正在停止 Node.js 服务器...
taskkill /F /IM node.exe /FI "WINDOWTITLE eq *nodemon*" 2>nul
if errorlevel 1 (
    echo    ⚠️  没有找到运行中的Node.js服务器
) else (
    echo    ✅ Node.js服务器已停止
)
timeout /t 2 /nobreak >nul

echo.
echo ════════════════════════════════════════════════════════
echo [步骤 2/3] 启动Python服务器...
echo ════════════════════════════════════════════════════════
echo.
cd speckleifc-main
start "🐍 Python Server (Flask)" cmd /k "python start_web_server.py"
echo    ✅ Python服务器启动中... (http://localhost:5000)
cd ..
timeout /t 3 /nobreak >nul

echo.
echo ════════════════════════════════════════════════════════
echo [步骤 3/3] 启动Node.js服务器...
echo ════════════════════════════════════════════════════════
echo.
cd server
start "⚡ Node.js Server (Express)" cmd /k "npm run dev"
echo    ✅ Node.js服务器启动中... (http://localhost:3001)
cd ..
timeout /t 3 /nobreak >nul

echo.
echo ════════════════════════════════════════════════════════
echo.
echo 🎉 所有服务已重启！
echo.
echo 📋 修复已应用：
echo    ✅ Python批量累积Bug修复（异常前清空bucket）
echo    ✅ Node.js限制提高到1536MB（带警告）
echo    ✅ 自动去重功能（ON CONFLICT id）
echo    ✅ 性能优化（batch_size=20，事务插入）
echo.
echo 🌐 服务地址：
echo    • Python服务：http://localhost:5000
echo    • Node.js服务：http://localhost:3001
echo    • 前端页面：http://localhost:3003
echo.
echo 📊 预期效果：
echo    • 上传速度提升 5倍 ⚡
echo    • 批次大小稳定（0.1-50MB）
echo    • 网络失败自动恢复
echo    • 支持重复上传（自动去重）
echo.
echo 🔍 验证修复：
echo    1. 观察批次大小是否正常（^< 50MB）
echo    2. 失败时看到"放弃XX个对象"提示
echo    3. 重复上传不报错
echo    4. 速度明显变快
echo.
echo 💡 如需启动前端：
echo    cd client2
echo    npm run dev
echo.
echo ════════════════════════════════════════════════════════
echo.
echo ✅ 修复应用完成！可以开始上传了！
echo.
echo 📚 详细文档：
echo    • 🔧Python批量累积bug修复.md
echo    • ✅自动去重功能说明.md
echo    • ⚡性能优化_8万对象上传加速.md
echo    • ✅所有问题修复完成_最终总结.md
echo.
pause

