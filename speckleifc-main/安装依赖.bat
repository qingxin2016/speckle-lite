@echo off
chcp 65001 >nul
echo ========================================
echo    安装 IFC 转换器依赖
echo ========================================
echo.
echo 正在安装依赖包...
echo.

pip install flask ifcopenshell specklepy

echo.
echo ========================================
echo    安装完成！
echo ========================================
echo.
echo 现在可以双击"启动服务器.bat"来启动服务器
echo.

pause

