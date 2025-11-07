@echo off
setlocal enabledelayedexpansion

echo ╔══════════════════════════════════════════════╗
echo ║     大文件处理助手                            ║
echo ╚══════════════════════════════════════════════╝
echo.

if "%~1"=="" (
    echo ❌ 请将 JSON 文件拖拽到此批处理文件上
    echo.
    echo 或者使用命令:
    echo process-large-file.bat "D:\path\to\your\file.json"
    pause
    exit /b 1
)

set "INPUT_FILE=%~1"
echo 📄 输入文件: %INPUT_FILE%
echo.

if not exist "%INPUT_FILE%" (
    echo ❌ 文件不存在！
    pause
    exit /b 1
)

echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo 步骤 1/3: 分割文件
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.
node split-large-json.js "%INPUT_FILE%" 100
if errorlevel 1 (
    echo ❌ 分割失败！
    pause
    exit /b 1
)

echo.
echo.
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo 步骤 2/3: 压缩所有分片
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.

for %%f in (*_part*.json) do (
    echo.
    echo 📦 压缩: %%f
    node compress-json.js "%%f"
)

echo.
echo.
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo 步骤 3/3: 清理临时文件
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.

choice /C YN /M "是否删除未压缩的分片文件（保留 .gz）"
if errorlevel 2 goto :skip_cleanup
if errorlevel 1 (
    echo 🧹 清理中...
    del *_part*.json
    echo ✅ 已删除未压缩文件
)
:skip_cleanup

echo.
echo.
echo ╔══════════════════════════════════════════════╗
echo ║     ✅ 处理完成！                             ║
echo ╚══════════════════════════════════════════════╝
echo.
echo 📁 压缩文件列表:
dir /B *_part*.gz
echo.
echo 🚀 下一步操作:
echo    1. 打开浏览器上传页面
echo    2. 依次上传所有 .gz 文件到同一个 Stream ID
echo    3. 所有文件上传完成后查看 Viewer
echo.
pause

