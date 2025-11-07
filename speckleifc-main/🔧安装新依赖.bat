@echo off
chcp 65001 >nul
echo ╔════════════════════════════════════════════════════════╗
echo ║     🔧 安装新依赖 (flask-cors + requests)             ║
echo ╚════════════════════════════════════════════════════════╝
echo.
echo 📦 正在安装新的Python依赖...
echo.

:: 检查是否有uv
where uv >nul 2>nul
if %errorlevel% == 0 (
    echo ✅ 使用 uv 安装依赖...
    uv sync
) else (
    echo ⚠️  未找到 uv，使用 pip 安装...
    pip install flask-cors requests
)

echo.
echo ✅ 依赖安装完成！
echo.
echo 📝 已安装:
echo    - flask-cors>=4.0.0  (CORS跨域支持)
echo    - requests>=2.31.0    (HTTP请求)
echo.
echo 🚀 现在可以启动服务了：
echo    python start_web_server.py
echo.
pause

