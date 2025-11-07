@echo off
echo ╔══════════════════════════════════════════════════════════╗
echo ║     重启 Python 转换服务器 - 应用 PayloadTooLarge 修复     ║
echo ╚══════════════════════════════════════════════════════════╝
echo.
echo 📝 修复内容:
echo    - 批量大小: 20 → 5
echo    - 单次请求: ~1.6GB → ~400MB
echo    - 状态: ✅ 已修复
echo.
echo 🔄 正在启动服务器...
echo.

python start_web_server.py

pause

