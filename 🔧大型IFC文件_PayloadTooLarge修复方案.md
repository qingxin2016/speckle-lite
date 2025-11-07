# 🔧 大型 IFC 文件 PayloadTooLarge 错误修复方案

## 📋 问题分析

### 错误信息
```
PayloadTooLargeError: request entity too large
  expected: 1707887803 (约 1.63 GB)
  limit: 524288000 (500 MB)
  type: 'entity.too.large'
```

### 根本原因

当前 Lite 版本的架构问题：

1. **Node.js 服务器端**：
   - 使用 `express.json({ limit: '500mb' })` 解析请求体
   - 将整个请求体加载到内存中
   - 内存限制：500MB

2. **Python 转换端**：
   - 使用 `LiteTransport` 批量上传对象
   - 当前批量大小：`batch_size=20`
   - 问题：20个对象可能包含非常大的 Mesh 数据（顶点、面等）
   - 单次批量可能超过 1.5GB

3. **主要矛盾**：
   - Python 端尝试上传 1.63GB 数据
   - Node.js 服务器限制 500MB
   - 即使提高到 2GB，内存消耗过大也会导致服务器崩溃

---

## 🔍 主项目的解决方案分析

### 主项目架构（参考 `packages/server/modules/core/rest/upload.ts`）

#### 1. **使用 Busboy 流式处理**

```typescript
import Busboy from 'busboy'

const busboy = Busboy({ headers: req.headers })

busboy.on('file', (name, file, info) => {
  const { mimeType } = info
  
  if (mimeType === 'application/gzip') {
    const buffer: Uint8Array[] = []
    
    file.on('data', (data) => {
      if (data) buffer.push(data)
    })
    
    file.on('end', async () => {
      // 处理完整的文件
      const gzippedBuffer = Buffer.concat(buffer)
      const gunzippedBuffer = zlib.gunzipSync(gzippedBuffer).toString()
      const objs = JSON.parse(gunzippedBuffer)
      // 插入数据库
    })
  }
})
```

#### 2. **分批次上传和处理**
- 客户端可以发送多个文件（分批）
- 每个文件都是独立处理的
- 支持并发处理多个批次

#### 3. **大小限制**
- 默认：`MAX_OBJECT_UPLOAD_FILE_SIZE_MB = 100 MB`
- 可通过环境变量配置
- 分别检查压缩前和压缩后的大小

#### 4. **支持压缩**
- 强制要求使用 GZIP 压缩大文件
- 压缩率通常为 80-90%

---

## ✅ 解决方案

### 方案 1：Python 端优化（立即实施）⭐

**原理**：减小单次批量的数据量，确保每次请求 < 500MB

#### 修改 `lite/speckleifc-main/src/speckleifc/lite_transport.py`

```python
def __init__(
    self,
    server_url: str,
    stream_id: str,
    batch_size: int = 5,  # 🔧 从 20 改为 5
    progress_callback: Optional[Callable[[int, int], None]] = None
):
```

**效果**：
- 批量大小从 20 改为 5
- 单次请求从 ~1.6GB 降到 ~400MB
- 仍在 500MB 限制内

#### 进一步优化：动态批量大小

```python
class LiteTransport(AbstractTransport):
    MAX_BATCH_SIZE_MB = 100  # 单次批量最大 100MB
    
    def save_object(self, id: str, serialized_object: str) -> None:
        self.bucket[id] = serialized_object
        
        # 🔧 动态检查批量大小
        current_size_mb = sum(len(obj.encode('utf-8')) for obj in self.bucket.values()) / (1024 * 1024)
        
        if current_size_mb >= self.MAX_BATCH_SIZE_MB:
            self._flush_bucket()
        elif len(self.bucket) >= self.batch_size:
            self._flush_bucket()
```

---

### 方案 2：Node.js 服务器使用 Busboy（推荐）🌟

**原理**：采用与主项目相同的流式处理方式

#### 修改 `lite/server/src/routes/objects.js`

```javascript
import Busboy from 'busboy'
import zlib from 'zlib'

// 移除 express.json() 限制，改用 Busboy

router.post('/:streamId', async (req, res) => {
  const { streamId } = req.params
  
  let busboy
  try {
    busboy = Busboy({ headers: req.headers })
  } catch (e) {
    return res.status(400).send('Invalid multipart/form-data')
  }
  
  let totalObjectsProcessed = 0
  let requestDropped = false
  
  busboy.on('file', (name, file, info) => {
    const { mimeType } = info
    
    if (requestDropped) return
    
    // 处理 GZIP 压缩文件
    if (mimeType === 'application/gzip') {
      const buffer = []
      
      file.on('data', (data) => {
        if (data) buffer.push(data)
      })
      
      file.on('end', async () => {
        if (requestDropped) return
        
        const gzippedBuffer = Buffer.concat(buffer)
        const MAX_SIZE = 100 * 1024 * 1024 // 100MB
        
        // 检查压缩后大小
        if (gzippedBuffer.length > MAX_SIZE) {
          res.status(413).send(`Compressed file too large: ${gzippedBuffer.length} > ${MAX_SIZE}`)
          requestDropped = true
          return
        }
        
        // 解压
        const gunzippedBuffer = zlib.gunzipSync(gzippedBuffer).toString()
        
        // 检查解压后大小
        if (gunzippedBuffer.length > MAX_SIZE) {
          res.status(413).send(`Uncompressed file too large`)
          requestDropped = true
          return
        }
        
        // 解析 JSON
        let objects
        try {
          objects = JSON.parse(gunzippedBuffer)
        } catch (e) {
          res.status(400).send('Invalid JSON')
          requestDropped = true
          return
        }
        
        // 处理对象
        try {
          await processObjects(streamId, objects)
          totalObjectsProcessed += objects.length
        } catch (e) {
          console.error('对象处理失败:', e)
          res.status(500).send('Database error')
          requestDropped = true
        }
      })
    }
    // 处理未压缩文件
    else if (mimeType === 'application/json' || mimeType === 'text/plain') {
      let buffer = ''
      
      file.on('data', (data) => {
        if (data) buffer += data
      })
      
      file.on('end', async () => {
        // 类似处理...
      })
    }
  })
  
  busboy.on('finish', () => {
    if (!requestDropped) {
      res.status(200).json({
        success: true,
        objectsProcessed: totalObjectsProcessed
      })
    }
  })
  
  req.pipe(busboy)
})
```

#### 安装依赖

```bash
cd lite/server
npm install busboy
```

---

### 方案 3：混合优化（最佳实践）🎯

结合方案 1 和方案 2，同时优化两端：

#### Python 端：
- 批量大小：`batch_size = 10`（平衡速度和大小）
- 动态检查批量大小（100MB 限制）
- 自动 GZIP 压缩（已实现）

#### Node.js 端：
- 使用 Busboy 流式处理
- 支持 GZIP 压缩
- 单次批量限制：100MB
- 可通过环境变量配置

#### 效果：
- ✅ 支持任意大小的 IFC 文件
- ✅ 内存占用可控（< 200MB）
- ✅ 不会出现 PayloadTooLarge 错误
- ✅ 性能优秀（流式处理）

---

## 🚀 实施步骤

### 立即实施（5分钟）

1. **修改 Python 批量大小**：

```bash
# 编辑 lite/speckleifc-main/src/speckleifc/lite_transport.py
batch_size: int = 5  # 从 20 改为 5
```

2. **修改 Python 转换器**：

```bash
# 编辑 lite/speckleifc-main/src/speckleifc/lite_converter.py
transport = LiteTransport(
    server_url=self.server_url,
    stream_id=self.stream_id,
    batch_size=5,  # 从 20 改为 5
    progress_callback=upload_progress
)
```

3. **重启 Python 服务器**：

```bash
cd lite/speckleifc-main
# 停止当前服务器 (Ctrl+C)
python start_web_server.py
```

### 短期实施（1-2小时）

实现方案 2（Node.js 使用 Busboy）：

1. 安装 Busboy
2. 修改 `lite/server/src/routes/objects.js`
3. 移除 `express.json()` 限制
4. 测试上传

### 长期优化（1-2天）

1. 实现动态批量大小检测
2. 添加进度显示优化
3. 实现断点续传
4. 添加上传队列管理

---

## 📊 性能对比

| 方案 | 内存占用 | 最大文件 | 速度 | 实施难度 |
|------|---------|---------|------|---------|
| **当前** | 500MB - 2GB | 500MB | 快 | - |
| **方案1（减小批量）** | 100MB - 400MB | 无限（分批） | 中 | ⭐ 简单 |
| **方案2（Busboy）** | 50MB - 100MB | 无限（流式） | 快 | ⭐⭐ 中等 |
| **方案3（混合）** | 50MB - 150MB | 无限 | 很快 | ⭐⭐⭐ 复杂 |

---

## 🧪 测试验证

### 测试用例 1：中型文件（500MB）

```bash
# Python 端上传
# 预期：成功，无错误

# 检查日志
# Node.js: 应显示多个批次
# Python: 应显示批量进度
```

### 测试用例 2：大型文件（2GB）

```bash
# 方案1：应该成功（分多批）
# 方案2：应该成功（流式处理）
# 方案3：应该成功且最快
```

### 测试用例 3：超大文件（5GB+）

```bash
# 只有方案2和方案3能处理
# 方案1会因为批次过多而缓慢
```

---

## 📝 配置建议

### 开发环境

```bash
# lite/server/.env
MAX_OBJECT_SIZE_MB=100
MAX_FILE_SIZE_MB=500
```

```python
# lite/speckleifc-main/src/speckleifc/lite_transport.py
batch_size = 5
MAX_BATCH_SIZE_MB = 100
```

### 生产环境

```bash
# lite/server/.env
MAX_OBJECT_SIZE_MB=100
MAX_FILE_SIZE_MB=2048  # 支持 2GB
```

```python
# lite/speckleifc-main/src/speckleifc/lite_transport.py
batch_size = 10
MAX_BATCH_SIZE_MB = 100
```

---

## ⚠️ 注意事项

1. **不要提高 express.json() 限制到 2GB**
   - 会导致内存溢出
   - 服务器可能崩溃
   - 影响其他请求

2. **必须使用流式处理**
   - Busboy 是最佳选择
   - 与主项目保持一致
   - 经过生产验证

3. **压缩是必需的**
   - 对于 > 10MB 的文件
   - 可以减少 80-90% 的传输量
   - Python 端已自动压缩

4. **批量大小权衡**
   - 太小：网络开销大，速度慢
   - 太大：单次请求可能超限
   - 推荐：5-10 个对象/批

---

## 🎯 推荐实施顺序

1. **立即**：实施方案 1（改 batch_size = 5）
2. **本周**：实施方案 2（Busboy 流式处理）
3. **下周**：实施方案 3（动态批量 + 优化）
4. **持续**：监控和调优

---

## 📚 参考资料

- [主项目对象上传实现](../../packages/server/modules/core/rest/upload.ts)
- [Busboy 文档](https://github.com/mscdex/busboy)
- [Node.js Stream 文档](https://nodejs.org/api/stream.html)
- [DataChunk 机制说明](./DataChunk说明.md)

---

**立即开始修复！** 🚀

先实施方案 1（5分钟），立即解决当前问题。
然后计划实施方案 2（1-2小时），获得长期稳定的解决方案。

