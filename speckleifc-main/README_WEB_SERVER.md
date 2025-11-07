# IFC 文件转换 Web 服务器

这是一个简化的 IFC 文件转换工具，可以通过浏览器上传 IFC 文件并转换为 JSON 格式，无需 Speckle 服务器或 Token 验证。

## ✨ 功能特点

- 🌐 **Web 界面**：通过浏览器即可使用，无需命令行
- 📤 **文件上传**：支持拖拽上传或点击选择
- 🔄 **自动转换**：自动将 IFC 文件转换为 JSON 格式
- 📊 **统计信息**：显示转换详情（几何体数量、转换时间等）
- ⬇️ **直接下载**：转换完成后直接下载 JSON 文件
- 🚫 **无需认证**：不需要 Speckle Token 或服务器配置

## 📋 系统要求

- Python 3.12
- 依赖包：
  - ifcopenshell >= 0.8.2
  - specklepy >= 3.0.1
  - flask >= 3.0.0

## 🚀 快速开始

### 1. 安装依赖

使用 uv（推荐）：
```bash
uv sync
```

或使用 pip：
```bash
pip install -e .
```

### 2. 启动服务器

```bash
python -m speckleifc.web_server
```

或使用启动脚本：
```bash
python start_web_server.py
```

### 3. 打开浏览器

访问：`http://127.0.0.1:5000`

### 4. 上传文件

1. 点击或拖拽 IFC 文件到上传区域
2. 点击"开始转换"按钮
3. 等待转换完成
4. 下载生成的 JSON 文件

## 📁 输出格式

转换后的 JSON 文件包含完整的 BIM 数据结构：

```json
{
  "_type": "Objects.Models.Collections.Collection",
  "name": "项目名称",
  "ifcType": "IfcProject",
  "elements": [
    {
      "_type": "Objects.Models.Collections.Collection",
      "name": "建筑名称",
      "ifcType": "IfcBuilding",
      "elements": [...]
    }
  ],
  "renderMaterialProxies": [...]
}
```

### 数据结构说明

- **Collection**：空间结构元素（项目、建筑、楼层等）
- **DataObject**：BIM 元素（墙、门、窗等）
- **Mesh**：几何数据（顶点、面、法线）
- **RenderMaterial**：材质信息（颜色、透明度等）
- **Properties**：元素属性和属性集

## 🔧 配置

### 修改端口

编辑 `src/speckleifc/web_server.py`：

```python
app.run(debug=True, host='0.0.0.0', port=5000)  # 修改 port 参数
```

### 修改文件大小限制

编辑 `src/speckleifc/web_server.py`：

```python
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 默认 500MB
```

### 修改上传/输出目录

```python
app.config['UPLOAD_FOLDER'] = 'uploads'  # 上传文件临时存储
app.config['OUTPUT_FOLDER'] = 'outputs'  # 转换后的 JSON 文件
```

## 📊 转换统计

转换完成后会显示以下统计信息：

- **创建的几何体数量**：从 IFC 文件中提取的网格总数
- **使用的几何体数量**：实际使用的网格数量
- **转换耗时**：IFC 到 Speckle 对象的转换时间
- **总耗时**：包括 JSON 序列化的总时间

## 🛠️ 技术架构

```
浏览器上传 IFC 文件
    ↓
Flask Web 服务器接收
    ↓
IfcOpenShell 解析 IFC 文件
    ↓
ImportJob 转换为 Speckle 对象
    ↓
standalone_converter 转换为 JSON
    ↓
保存 JSON 文件并提供下载
```

## 🔍 文件结构

```
src/speckleifc/
├── web_server.py              # Flask Web 服务器
├── standalone_converter.py     # JSON 转换器
├── templates/
│   └── upload.html            # Web 上传界面
├── importer.py                # IFC 导入转换核心
├── ifc_geometry_processing.py # 几何处理
└── converter/                 # 各类转换器
    ├── geometry_converter.py
    ├── project_converter.py
    ├── spatial_element_converter.py
    └── data_object_converter.py
```

## 🆚 与原版的区别

| 特性 | 原版 | Web 服务器版 |
|------|------|-------------|
| 界面 | 命令行 | Web 浏览器 |
| 认证 | 需要 Speckle Token | 无需认证 |
| 输出 | 上传到 Speckle 服务器 | 本地 JSON 文件 |
| 使用 | 技术用户 | 所有用户 |
| 配置 | 环境变量 | 无需配置 |

## ⚠️ 注意事项

1. **大文件处理**：大型 IFC 文件可能需要较长转换时间，请耐心等待
2. **内存使用**：转换过程会占用较多内存，建议至少 8GB RAM
3. **临时文件**：上传的文件转换后会自动删除，但输出的 JSON 文件会保留
4. **安全性**：此服务器仅用于本地开发，不建议直接暴露到公网

## 🐛 故障排除

### 问题：无法启动服务器

```bash
# 检查端口是否被占用
netstat -ano | findstr :5000

# 或修改为其他端口
```

### 问题：转换失败

- 确认 IFC 文件格式正确
- 检查文件是否损坏
- 查看控制台错误信息

### 问题：内存不足

- 尝试处理较小的 IFC 文件
- 增加系统可用内存
- 关闭其他占用内存的应用

## 📞 支持

如有问题，请查看：
- 原项目仓库：https://github.com/specklesystems/specklepy
- Speckle 文档：https://speckle.guide/

## 📄 许可证

Apache-2.0 License

