@echo off
echo ╔══════════════════════════════════════════════════════════╗
echo ║          测试 Busboy 流式处理 - 大文件上传测试            ║
echo ╚══════════════════════════════════════════════════════════╝
echo.
echo 📝 测试说明:
echo    本脚本将测试 Busboy 流式处理的各种场景
echo.
echo ✅ 前提条件:
echo    1. Node.js 服务器正在运行（http://localhost:3001）
echo    2. 已安装 curl（用于测试）
echo    3. 有测试文件可用
echo.

pause
echo.
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo 测试 1: 检查服务器健康状态
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.

curl -s http://localhost:3001/health

echo.
echo.
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo 测试 2: 上传小型 JSON 文件
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.
echo 提示: 需要准备一个 test-small.json 文件
echo.

if exist test-small.json (
    echo 找到测试文件: test-small.json
    curl -X POST ^
      -F "batch=@test-small.json" ^
      http://localhost:3001/objects/test-busboy
    echo.
) else (
    echo ⚠️  未找到 test-small.json 文件，跳过此测试
    echo    请创建一个小型 JSON 文件用于测试
)

echo.
echo.
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo 测试 3: 上传 GZIP 压缩文件
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.
echo 提示: 需要准备一个 .json.gz 文件
echo.

if exist test-compressed.json.gz (
    echo 找到压缩文件: test-compressed.json.gz
    curl -X POST ^
      -F "batch=@test-compressed.json.gz" ^
      http://localhost:3001/objects/test-busboy-gzip
    echo.
) else (
    echo ⚠️  未找到 test-compressed.json.gz 文件，跳过此测试
    echo    使用以下命令创建:
    echo    gzip -9 -k test-small.json
)

echo.
echo.
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo 测试 4: 检查上传的数据
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.

curl -s http://localhost:3001/streams/test-busboy

echo.
echo.
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo ✅ 测试完成！
echo ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
echo.
echo 📊 测试总结:
echo    1. 服务器健康检查
echo    2. 小型 JSON 文件上传
echo    3. GZIP 压缩文件上传
echo    4. 数据验证
echo.
echo 💡 提示:
echo    - 查看服务器控制台日志了解详细信息
echo    - 所有测试数据上传到 stream: test-busboy
echo    - 可以在 Viewer 中查看上传的模型
echo.

pause

