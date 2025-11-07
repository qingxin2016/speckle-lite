# DataChunk 机制说明

## 什么是 DataChunk？

DataChunk 是 Speckle 中用于存储大型数据块的特殊对象类型，主要用于：

1. **大型数组数据**：如 Mesh 的 vertices、faces 数组
2. **超过大小限制的对象**：自动分块存储

## 主项目中的实现

主项目中，DataChunk 用于将大对象（>100MB）自动拆分：

```typescript
// 示例：大型Mesh对象
{
  "speckleType": "Objects.Geometry.Mesh",
  "vertices": { "referencedId": "chunk-id-1" },  // 指向DataChunk
  "faces": { "referencedId": "chunk-id-2" }
}

// DataChunk对象
{
  "speckleType": "Speckle.Core.Models.DataChunk",
  "data": [大量数值...]
}
```

## Lite 版本为什么不需要？

### 1. 提高了对象大小限制 ✅

```javascript
// 从10MB提升到100MB
MAX_OBJECT_SIZE_MB = 100
```

**效果：**
- 大多数IFC转换的Mesh对象都在100MB以内
- 实测：13.14MB的Mesh对象现在可以正常处理

### 2. IFC转换器已经优化 ✅

Python的IFC转换器（`speckleifc`）已经做了优化：
- 每个Mesh单独作为对象
- renderMaterial 使用引用而不是嵌入
- 自动扁平化嵌套结构

**结果：** 单个对象很少超过100MB

### 3. 批量上传机制 ✅

```python
batch_size = 20  # 20个对象/批，约10-20MB/批
```

- 避免单次请求过大
- 更好的进度显示
- 失败时可重试

## 什么时候需要 DataChunk？

只有在以下情况下才需要考虑：

### 场景1: 超大型单个Mesh
- 顶点数 > 1000万
- 单个对象 > 100MB

**当前解决方案：**
- 在IFC转换时就应该分割Mesh
- 调整 `MAX_OBJECT_SIZE_MB` 环境变量

### 场景2: 点云数据
- 点云数据可能非常大
- 数百万个点

**当前解决方案：**
- 使用批量上传
- 或考虑使用其他格式（如LAS）

### 场景3: 高精度纹理
- 大型纹理图片 > 100MB

**当前解决方案：**
- 压缩纹理
- 使用外部存储（CDN）

## 如何启用 DataChunk（未来功能）

如果确实需要，可以参考主项目实现：

### 1. 服务端自动分块

```javascript
// lite/server/src/utils/objectChunker.js (未实现)
function chunkLargeObject(obj, chunkSize = 10 * 1024 * 1024) {
  // 检测大字段
  // 提取为DataChunk
  // 替换为引用
}
```

### 2. Python端支持

```python
# lite/speckleifc-main/src/speckleifc/chunker.py (未实现)
def chunk_mesh_data(mesh: Mesh) -> List[Base]:
    # 拆分vertices和faces
    # 创建DataChunk对象
    # 返回带引用的Mesh
```

### 3. Viewer自动加载

Speckle Viewer 已经支持 DataChunk，无需修改。

## 性能对比

| 方案 | 单对象限制 | 实现复杂度 | 性能 | 推荐 |
|------|-----------|-----------|------|------|
| 提高限制 | 100MB | 简单 | 好 | ✅ |
| DataChunk | 无限 | 复杂 | 稍慢 | 仅在需要时 |
| 批量上传 | 每批10-20MB | 简单 | 很好 | ✅ |

## 结论

**当前配置已足够：**
- ✅ 100MB单对象限制
- ✅ 20个对象/批的批量上传
- ✅ 2GB文件上传限制

**DataChunk 可作为未来增强功能**，仅在遇到以下情况时考虑：
- 单个Mesh对象 > 100MB
- 点云数据处理
- 高精度模型
- 特殊用例

**推荐做法：**
1. 优化IFC转换（在源头避免超大对象）
2. 调整 `MAX_OBJECT_SIZE_MB` 环境变量
3. 使用批量上传
4. 仅在绝对必要时实现 DataChunk

---

**参考资料：**
- [主项目 DataChunk 使用](../../packages/server/test/assets/failing-streaming-model-f547dc4e88.csv)
- [Speckle 数据模型](https://speckle.guide/dev/base.html)

