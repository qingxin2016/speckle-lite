@echo off
chcp 65001 >nul
echo ╔════════════════════════════════════════════════════════╗
echo ║     🧹 清理数据库测试数据                               ║
echo ╚════════════════════════════════════════════════════════╝
echo.
echo ⚠️  警告: 这将删除 stream '222' 的所有数据！
echo.
pause
echo.
echo 🔄 正在连接数据库...
psql -U speckle -d speckle_lite -f 🧹清理数据库.sql
echo.
echo ✅ 清理完成！
echo.
pause

