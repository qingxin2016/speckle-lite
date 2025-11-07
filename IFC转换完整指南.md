# 🏗️ IFC 到 Speckle Viewer 完整转换指南

## 📋 目录

1. [问题分析](#问题分析)
2. [解决方案](#解决方案)
3. [完整工作流程](#完整工作流程)
4. [格式对比](#格式对比)
5. [故障排除](#故障排除)

---

## 🔍 问题分析

### IFC 转换器输出格式存在的问题

从 `speckleifc-main` 转换出来的 JSON 格式**不符合 Speckle 官方规范**，主要问题：

| 问题 | IFC 格式 | Speckle 标准格式 | 影响 |
|------|----------|------------------|------|
| **字段名称** | `_type` | `speckle_type` | ❌ Viewer 无法识别对象类型 |
| **对象 ID** | `applicationId` | `id` (32位MD5) | ❌ 无法唯一标识对象 |
| **子对象映射** | ❌ 缺少 `__closure` | ✅ 必需 `__closure` | ❌ **无法流式加载** |
| **嵌套方式** | 直接嵌套 `elements: [...]` | 引用 `[{referencedId: "..."}]` | ❌ 无法共享子对象 |
| **ID 生成** | GUID 字符串 | MD5 哈希 | ❌ 不符合 Speckle 规范 |

### ❌ IFC 格式示例

```json
{
  "_type": "Speckle.Core.Models.Collection",
  "applicationId": "1IxJTpSrr1wwp8GXp00C1k",
  "name": "项目编号",
  "elements": [
    {
      "_type": "IfcBuilding",
      "applicationId": "xxx",
      "elements": [...]  // ❌ 直接嵌套
    }
  ]
  // ❌ 缺少 __closure，无法流式加载！
}
```

### ✅ Speckle 标准格式示例

```json
[
  {
    "id": "root123abc456def789012345678901",
    "speckle_type": "Objects.BuiltElements.Revit.RevitInstance",
    "__closure": {
      "wall1abc456def789012345678901a": 1,
      "wall2abc456def789012345678901b": 1,
      "mesh1abc456def789012345678901c": 2
    },
    "totalChildrenCount": 3,
    "elements": [
      {"referencedId": "wall1abc456def789012345678901a"},
      {"referencedId": "wall2abc456def789012345678901b"}
    ]
  },
  {
    "id": "wall1abc456def789012345678901a",
    "speckle_type": "Objects.BuiltElements.Wall",
    "__closure": {
      "mesh1abc456def789012345678901c": 1
    },
    "displayValue": [
      {"referencedId": "mesh1abc456def789012345678901c"}
    ]
  },
  {
    "id": "mesh1abc456def789012345678901c",
    "speckle_type": "Objects.Geometry.Mesh",
    "__closure": null,
    "vertices": [0, 0, 0, 1, 0, 0, ...],
    "faces": [3, 0, 1, 2, ...]
  }
]
```

---

## ✅ 解决方案

我们提供了**两种方案**：

### 方案 1: 服务端自动转换（推荐）⭐

服务端已集成自动格式检测和转换功能，**无需手动处理**。

**优点：**
- ✅ 完全自动化
- ✅ 上传时自动转换
- ✅ 支持混合格式
- ✅ 无需额外步骤

**使用方法：**

```bash
# 直接上传 IFC 输出的 JSON，服务端会自动转换
curl -X POST \
  -F "batch=@ifc_export.json" \
  http://localhost:3001/objects/your-stream-id
```

### 方案 2: 使用转换工具（可选）

如果需要预处理或离线转换，可以使用独立的转换工具。

**优点：**
- ✅ 可以预览转换结果
- ✅ 可以验证格式
- ✅ 减少服务端负载
- ✅ 支持批量转换

**使用方法：**

```bash
# 转换单个文件
cd lite/server
node tools/convert-ifc-json.js /path/to/ifc_export.json

# 指定输出文件名
node tools/convert-ifc-json.js ifc_export.json speckle_format.json

# 批量转换
for f in *.json; do 
  node tools/convert-ifc-json.js "$f"
done
```

---

## 🚀 完整工作流程

### 步骤 1: IFC 文件转换为 JSON

```bash
# 启动 speckleifc Web 服务器
cd lite/speckleifc-main
python start_web_server.py

# 访问 http://localhost:5000
# 上传 IFC 文件，下载 JSON
```

输出文件：`outputs/1762321112_export_20251105_132325.json`

### 步骤 2: 上传到 Speckle Server（自动转换）

```bash
# 启动 Speckle Server
cd lite/server
npm start

# 上传 JSON（自动转换格式）
curl -X POST \
  -F "batch=@../speckleifc-main/outputs/1762321112_export_20251105_132325.json" \
  http://localhost:3001/objects/ifc-building-project

# 服务端会输出：
# 🔄 检测到 IFC 格式，开始转换...
# ✅ 转换完成: 1 → 15847 个对象
# 🔄 格式转换完成: 1 → 15847 个对象
```

### 步骤 3: 创建 Commit

```bash
# 自动获取第一个对象的 ID 作为根对象
curl -X POST http://localhost:3001/api/commits/ifc-building-project \
  -H "Content-Type: application/json" \
  -d '{
    "message": "IFC Building Import",
    "author": "IFC Converter",
    "sourceApplication": "speckleifc",
    "branchName": "main"
  }'

# 返回：
# {
#   "commitId": "abc123...",
#   "objectId": "root123abc456def789012345678901"
# }
```

### 步骤 4: 在 Viewer 中加载

修改 `lite/client/public/static/index.ts`：

```typescript
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/streams/ifc-building-project"
);

for (const url of urls) {
  const loader = new SpeckleLoader(viewer.getWorldTree(), url, "");
  await viewer.loadObject(loader, true);
}
```

启动 Viewer：

```bash
cd lite/client
npm run viewer

# 访问 http://localhost:3002/viewer.html
```

---

## 📊 格式对比详解

### __closure 字段的重要性

`__closure` 是 Speckle 流式加载的**核心字段**，定义了对象的层级关系。

**格式：**

```json
{
  "__closure": {
    "子对象ID1": 深度,
    "子对象ID2": 深度,
    "孙对象ID1": 深度
  }
}
```

**示例：**

```json
{
  "id": "root123",
  "__closure": {
    "wall1": 1,      // 子对象，深度 1
    "wall2": 1,
    "mesh1": 2,      // 孙对象，深度 2
    "mesh2": 2,
    "material1": 3   // 曾孙对象，深度 3
  },
  "totalChildrenCount": 5
}
```

**作用：**

1. **流式加载**：Viewer 知道需要加载哪些子对象
2. **批量请求**：可以按深度批量获取对象
3. **进度显示**：可以显示加载进度（已加载 X / 总共 Y）
4. **缓存优化**：可以预判需要的对象

### 引用 vs 直接嵌套

#### ❌ 直接嵌套（IFC 格式）

```json
{
  "elements": [
    {
      "id": "wall1",
      "speckle_type": "Wall",
      "displayValue": [
        {
          "id": "mesh1",
          "vertices": [...]
        }
      ]
    }
  ]
}
```

**问题：**
- 无法共享对象（同一个 mesh 被多次重复）
- 文件体积巨大
- 无法流式加载

#### ✅ 引用方式（Speckle 格式）

```json
// 根对象
{
  "id": "root",
  "elements": [
    {"referencedId": "wall1"}
  ]
}

// 独立的 wall 对象
{
  "id": "wall1",
  "displayValue": [
    {"referencedId": "mesh1"}
  ]
}

// 独立的 mesh 对象
{
  "id": "mesh1",
  "vertices": [...]
}
```

**优点：**
- 对象可以共享（去重）
- 文件体积小
- 支持流式加载
- 符合数据库设计原则

---

## 🔧 转换工具详解

### 自动转换器功能

位置：`lite/server/src/utils/ifcFormatConverter.js`

**核心功能：**

1. **字段转换**
   - `_type` → `speckle_type`
   - `applicationId` → `id`

2. **扁平化**
   - 递归遍历对象树
   - 将嵌套对象提取为独立对象
   - 建立引用关系

3. **构建 __closure**
   - 记录所有子对象 ID
   - 计算深度
   - 包含递归子对象

4. **生成 MD5 ID**
   - 对象内容哈希
   - 确保唯一性
   - 符合 Speckle 规范

5. **验证**
   - 检查必需字段
   - 验证引用完整性
   - 输出警告和错误

### 转换工具使用示例

```bash
cd lite/server

# 转换文件
node tools/convert-ifc-json.js \
  ../speckleifc-main/outputs/1762321112_export_20251105_132325.json

# 输出：
# 🔄 IFC JSON 格式转换工具
# ============================================================
# 📥 输入文件: ../speckleifc-main/outputs/1762321112_export_20251105_132325.json
# 📤 输出文件: ../speckleifc-main/outputs/1762321112_export_20251105_132325_converted.json
# 
# 📖 读取文件...
#    文件大小: 2268.24 MB
#    读取耗时: 15234 ms
# 
# 🔍 解析 JSON...
#    解析耗时: 8765 ms
# 
# 🔄 转换格式...
# 🔄 检测到 IFC 格式，开始转换...
# ✅ 转换完成: 15847 个对象
#    - 根对象 ID: a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4
#    - 总子对象数: 15846
#    转换耗时: 45678 ms
# 
# ✅ 验证格式...
#    ✅ 格式验证通过，无警告
# 
# 📊 统计信息:
#    总对象数: 15847
#    包含子对象的对象数: 4523
#    平均每个对象的子对象数: 3.50
# 
#    对象类型分布:
#      DataObject                               8234 ( 51.9%)
#      Mesh                                     3456 ( 21.8%)
#      Collection                               2134 ( 13.5%)
#      RenderMaterial                           1023 (  6.5%)
#      ... 还有 15 种类型
# 
# 💾 写入文件...
#    输出大小: 2456.78 MB
#    写入耗时: 12345 ms
# 
# ============================================================
# ✅ 转换完成！总耗时: 82022 ms
# 📄 输出文件: /absolute/path/to/output_converted.json
```

---

## 🐛 故障排除

### 问题 1: Viewer 无法加载对象

**症状：**
- Viewer 显示空白
- 控制台没有错误
- 网络请求正常

**原因：** 缺少 `__closure` 字段

**解决：**

```bash
# 检查数据库中的对象
psql speckle_lite -c "
  SELECT 
    id, 
    speckle_type,
    data->'__closure' as closure
  FROM objects 
  WHERE stream_id = 'your-stream-id' 
  LIMIT 5;
"

# 如果 closure 为 null，需要重新上传
# 删除旧数据
psql speckle_lite -c "DELETE FROM objects WHERE stream_id = 'your-stream-id';"

# 重新上传（使用新的转换器）
curl -X POST -F "batch=@your-file.json" \
  http://localhost:3001/objects/your-stream-id
```

### 问题 2: 对象类型不正确

**症状：**
- 对象显示为未知类型
- 属性面板显示 `_type` 而不是 `speckle_type`

**原因：** 使用了 `_type` 字段

**解决：**

检查数据：

```sql
SELECT 
  id,
  data->'speckle_type' as speckle_type,
  data->'_type' as _type
FROM objects 
WHERE stream_id = 'your-stream-id' 
LIMIT 5;
```

如果只有 `_type`，需要重新转换和上传。

### 问题 3: 文件过大，转换失败

**症状：**
```
❌ 错误: JavaScript heap out of memory
```

**解决：**

方法 1 - 增加 Node.js 内存：

```bash
node --max-old-space-size=8192 tools/convert-ifc-json.js large-file.json
```

方法 2 - 分批上传：

```javascript
// 手动分批
const fs = require('fs');
const data = JSON.parse(fs.readFileSync('large-file.json'));

// 假设 data 是一个对象，有 elements 数组
const batchSize = 5000;
const elements = data.elements || [];

for (let i = 0; i < elements.length; i += batchSize) {
  const batch = elements.slice(i, i + batchSize);
  fs.writeFileSync(`batch_${i}.json`, JSON.stringify(batch));
}

// 然后分别上传每个批次
```

### 问题 4: 引用的对象不存在

**症状：**
```
❌ 格式验证失败:
   - 对象 root123 引用了不存在的对象: abc456
```

**原因：** 对象被过滤或 ID 不匹配

**解决：**

检查转换日志，确保所有引用的对象都被包含在输出中。

---

## 📝 数据库表结构验证

### 检查表结构

```sql
-- 查看 objects 表结构
\d objects

-- 应该包含这些字段:
-- - id VARCHAR(32) PRIMARY KEY
-- - stream_id VARCHAR(255) NOT NULL
-- - speckle_type VARCHAR(500)
-- - total_children_count INTEGER
-- - total_children_count_by_depth JSONB
-- - data JSONB NOT NULL
-- - created_at TIMESTAMP

-- 检查索引
\di

-- 应该包含:
-- - idx_objects_stream_id
-- - idx_objects_closure (GIN 索引)
-- - idx_objects_data (GIN 索引)
```

### 检查数据

```sql
-- 检查根对象的 __closure
SELECT 
  id,
  speckle_type,
  total_children_count,
  jsonb_object_keys(data->'__closure') as closure_keys
FROM objects 
WHERE stream_id = 'your-stream-id' 
  AND total_children_count > 0
LIMIT 1;

-- 检查引用完整性
WITH root AS (
  SELECT data->'__closure' as closure
  FROM objects 
  WHERE stream_id = 'your-stream-id'
  ORDER BY created_at 
  LIMIT 1
)
SELECT 
  key as referenced_id,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM objects 
      WHERE id = key 
        AND stream_id = 'your-stream-id'
    ) THEN '✅ 存在'
    ELSE '❌ 不存在'
  END as status
FROM root, jsonb_object_keys(closure) as key
LIMIT 10;
```

---

## 🎯 最佳实践

### 1. 使用服务端自动转换

**推荐：** 让服务端自动处理格式转换，无需手动干预。

```bash
# 直接上传原始 IFC JSON
curl -X POST -F "batch=@ifc_export.json" \
  http://localhost:3001/objects/your-stream-id
```

### 2. 大文件使用 GZIP 压缩

```bash
# 压缩文件
gzip ifc_export.json

# 上传压缩文件
curl -X POST -F "batch=@ifc_export.json.gz" \
  http://localhost:3001/objects/your-stream-id
```

### 3. 验证数据完整性

```bash
# 上传后检查
curl http://localhost:3001/streams/your-stream-id | jq .

# 应该显示:
# {
#   "id": "your-stream-id",
#   "commit": {
#     "totalChildrenCount": 15846,
#     ...
#   },
#   "objectUrl": "http://localhost:3001/objects/your-stream-id/root123..."
# }
```

### 4. 监控服务端日志

```bash
# 查看转换日志
cd lite/server
npm start

# 应该看到:
# 🔄 检测到 IFC 格式，开始转换...
# ✅ 转换完成: X → Y 个对象
# ✅ 格式验证通过，无警告
# ✅ 成功处理 Y 个对象
```

---

## 📚 相关文档

- [Speckle Server Lite README](./README.md)
- [数据库 Schema](./database/schema.sql)
- [对象处理器源码](./server/src/utils/objectProcessor.js)
- [格式转换器源码](./server/src/utils/ifcFormatConverter.js)
- [Speckle 官方文档](https://docs.speckle.systems/)

---

## ✅ 总结

### 关键变化

| 方面 | 之前 | 现在 |
|------|------|------|
| **上传** | ❌ IFC JSON 无法使用 | ✅ 自动检测和转换 |
| **格式** | ❌ 不符合 Speckle 规范 | ✅ 完全兼容 |
| **流式加载** | ❌ 缺少 __closure | ✅ 完整支持 |
| **Viewer** | ❌ 无法识别对象 | ✅ 正常显示 |

### 工作流程

```
IFC 文件
  ↓
speckleifc 转换
  ↓
IFC JSON (_type, applicationId, 嵌套)
  ↓
🔄 服务端自动转换 (NEW!)
  ↓
Speckle JSON (speckle_type, id, __closure, 引用)
  ↓
PostgreSQL 存储
  ↓
Speckle Viewer 加载 ✅
```

**现在一切都能正常工作了！** 🎉

