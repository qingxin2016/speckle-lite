# 🚀 快速开始指南

## 一、安装依赖

```bash
# 使用 uv（推荐）
uv sync

# 或使用 pip
pip install flask ifcopenshell specklepy
```

## 二、启动服务器

**方式 1：使用启动脚本**
```bash
python start_web_server.py
```

**方式 2：直接运行模块**
```bash
python -m speckleifc.web_server
```

## 三、使用步骤

1. **打开浏览器**
   - 访问：`http://127.0.0.1:5000`

2. **上传 IFC 文件**
   - 点击上传区域或拖拽文件
   - 支持的格式：`.ifc`
   - 最大文件：500MB

3. **开始转换**
   - 点击"开始转换"按钮
   - 等待转换完成

4. **下载结果**
   - 转换成功后点击"下载 JSON 文件"
   - 文件保存在 `outputs/` 目录

## 四、输出说明

转换后的 JSON 文件包含：
- ✅ 完整的 BIM 层级结构
- ✅ 所有几何数据（网格、顶点、法线）
- ✅ 元素属性和属性集
- ✅ 材质和颜色信息

## 五、常见问题

**Q: 端口被占用怎么办？**
A: 编辑 `src/speckleifc/web_server.py`，修改 `port=5000` 为其他端口

**Q: 转换很慢？**
A: 大型 IFC 文件（>100MB）可能需要几分钟，请耐心等待

**Q: 内存不足？**
A: 建议至少 8GB RAM，处理超大文件可能需要 16GB+

## 🎉 完成！

现在您可以轻松转换 IFC 文件了！

