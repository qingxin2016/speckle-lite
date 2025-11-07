@echo off
echo 正在压缩所有分片文件...
echo.

for %%f in (*_part*.json) do (
    echo 压缩: %%f
    node compress-json.cjs "%%f"
    echo.
)

echo.
echo ✅ 所有文件压缩完成！
echo 现在可以上传 .gz 文件了
pause

