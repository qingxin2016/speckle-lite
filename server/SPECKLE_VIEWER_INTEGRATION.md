# 🎨 与 @speckle/viewer 集成指南

本指南介绍如何使用 Speckle Server Lite 与官方 @speckle/viewer 库集成。

## 🚀 快速开始

### 1. 启动服务器

```bash
cd lite/server
npm start
```

服务器默认运行在 `http://localhost:3001`

### 2. 上传测试数据

```bash
cd lite/examples
npm install
npm run test
```

这会：
- ✅ 创建 Stream
- ✅ 上传对象数据
- ✅ 创建 Commit
- ✅ 测试所有端点

### 3. 在 Viewer 中使用

```typescript
import { Viewer, SpeckleLoader, UrlHelper } from '@speckle/viewer'

// 创建 Viewer
const viewer = new Viewer(container, DefaultViewerParams)
await viewer.init()

// 使用 UrlHelper 获取资源 URL
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/streams/your-stream-id"
)

// 加载对象
for (const url of urls) {
  const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
  await viewer.loadObject(loader, true)
}
```

## 📡 API 端点

### Streams API（兼容官方格式）

#### GET /streams/:streamId

获取 Stream 信息和最新 Commit 的对象 URL。

**响应格式：**

```json
{
  "id": "stream-id",
  "name": "Stream 名称",
  "description": "描述",
  "isPublic": true,
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z",
  "commit": {
    "id": "commit-id",
    "message": "提交信息",
    "authorName": "作者",
    "referencedObject": "root-object-id",
    "totalChildrenCount": 100
  },
  "objectUrl": "http://localhost:3001/objects/stream-id/root-object-id"
}
```

**SpeckleLoader 使用：**

`UrlHelper.getResourceUrls()` 会：
1. 请求 `/streams/:streamId`
2. 解析 `objectUrl`
3. 使用该 URL 创建 SpeckleLoader

#### POST /streams

创建新的 Stream。

```json
{
  "id": "stream-id",
  "name": "Stream 名称",
  "description": "描述（可选）",
  "isPublic": true
}
```

#### GET /streams

获取所有 Streams 列表。

### Objects API

#### GET /objects/:streamId/:objectId/single

获取单个对象（返回纯文本 JSON）。

**响应格式：** `text/plain`

这是 SpeckleLoader 用于加载对象的主要端点。

#### POST /objects/:streamId

上传对象到 Stream。

**请求格式：** `multipart/form-data`

支持：
- JSON 文件
- GZIP 压缩的 JSON 文件

**对象格式：**

```json
[
  {
    "id": "32位MD5哈希（可选）",
    "speckle_type": "Objects.Geometry.Mesh",
    "vertices": [...],
    "faces": [...],
    "__closure": {
      "child-id-1": 1,
      "child-id-2": 2
    },
    "totalChildrenCount": 2
  }
]
```

#### POST /api/getobjects/:streamId

批量获取对象（流式返回）。

**请求格式：**

```json
{
  "objects": "[\"id1\", \"id2\", ...]"
}
```

或

```json
{
  "objects": ["id1", "id2", ...]
}
```

**响应格式：** `text/plain`

```
id1\t{"id":"id1",...}\n
id2\t{"id":"id2",...}\n
```

### Commits API

#### POST /api/commits

创建 Commit。

```json
{
  "streamId": "stream-id",
  "objectId": "root-object-id",
  "branchName": "main",
  "message": "提交信息",
  "sourceApplication": "应用名称",
  "author": "作者名称"
}
```

## 🔄 完整工作流程

### 1. 准备数据

从 IFC 或其他来源转换为 Speckle 对象格式：

```json
[
  {
    "speckle_type": "Objects.BuiltElements.Wall",
    "displayValue": [
      {"referencedId": "mesh-id"}
    ],
    "__closure": {
      "mesh-id": 1
    }
  },
  {
    "id": "mesh-id",
    "speckle_type": "Objects.Geometry.Mesh",
    "vertices": [...],
    "faces": [...]
  }
]
```

### 2. 上传到服务器

```bash
curl -X POST \
  -F "batch=@objects.json" \
  http://localhost:3001/objects/my-stream
```

或使用 Node.js：

```javascript
const formData = new FormData()
formData.append('batch', Buffer.from(JSON.stringify(objects)))

await fetch('http://localhost:3001/objects/my-stream', {
  method: 'POST',
  body: formData
})
```

### 3. 创建 Commit

```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{
    "streamId": "my-stream",
    "objectId": "root-object-id",
    "branchName": "main",
    "message": "Initial import"
  }' \
  http://localhost:3001/api/commits
```

### 4. 在 Viewer 中加载

```typescript
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/streams/my-stream"
)

for (const url of urls) {
  const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
  await viewer.loadObject(loader, true)
}
```

## 📊 对象格式详解

### 必需字段

- `speckle_type`: 对象类型（如 `Objects.Geometry.Mesh`）

### 重要字段

- `__closure`: 子对象闭包
  ```json
  {
    "child-id-1": 1,  // 深度 1
    "child-id-2": 2   // 深度 2
  }
  ```

- `referencedId`: 引用其他对象
  ```json
  {
    "material": {
      "referencedId": "material-object-id"
    }
  }
  ```

### Mesh 对象示例

```json
{
  "id": "mesh-id",
  "speckle_type": "Objects.Geometry.Mesh",
  "vertices": [0, 0, 0, 1, 0, 0, 1, 1, 0],
  "faces": [3, 0, 1, 2],
  "colors": [],
  "textureCoordinates": [],
  "__closure": {
    "material-id": 1
  },
  "renderMaterial": {
    "referencedId": "material-id"
  }
}
```

## 🧪 测试

### 运行集成测试

```bash
cd lite/examples
npm run test
```

测试会验证：
- ✅ 服务器健康状态
- ✅ Stream 创建
- ✅ 对象上传
- ✅ Commit 创建
- ✅ 对象加载
- ✅ 批量获取

### 手动测试

1. **测试 Stream 端点：**
   ```bash
   curl http://localhost:3001/streams/test-stream
   ```

2. **测试对象加载：**
   ```bash
   curl http://localhost:3001/objects/test-stream/root-object-id/single
   ```

3. **测试批量加载：**
   ```bash
   curl -X POST \
     -H "Content-Type: application/json" \
     -d '{"objects": "[\"id1\", \"id2\"]"}' \
     http://localhost:3001/api/getobjects/test-stream
   ```

## 🔧 配置

### 环境变量

```ini
# .env 文件
PORT=3001
DB_HOST=localhost
DB_PORT=5432
DB_NAME=speckle_lite
DB_USER=postgres
DB_PASSWORD=your_password

# 限制
MAX_OBJECT_SIZE_MB=10
MAX_FILE_SIZE_MB=50
MAX_BATCH_SIZE=500

# CORS
CORS_ORIGIN=*
```

### 客户端配置

在 `lite/client/public/static/index.ts` 中：

```typescript
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/streams/your-stream-id"
)
```

修改为你的服务器地址和 Stream ID。

## 🎯 最佳实践

### 1. 对象 ID 管理

- 让服务器自动生成 ID（基于内容 MD5）
- 或提供 32 位十六进制 ID
- 相同内容 = 相同 ID（去重）

### 2. __closure 字段

- 必须包含所有子对象的 ID 和深度
- 用于快速计算总对象数
- 支持按深度排序加载

### 3. 批量上传

- 一次上传多个对象（推荐 100-1000 个）
- 使用 GZIP 压缩大文件
- 服务器会自动批量插入（500/批）

### 4. 版本管理

- 每次重要更改都创建 Commit
- 使用有意义的提交消息
- 指定 branchName 来组织版本

## 🐛 故障排除

### Stream 不存在

**问题：** `404: Stream 不存在`

**解决：**
- 服务器会在上传对象时自动创建 Stream
- 或手动创建： `POST /streams`

### 对象加载失败

**问题：** SpeckleLoader 无法加载对象

**检查：**
1. Stream 是否有 Commit
2. Commit 是否指向有效的根对象
3. 对象的 `__closure` 字段是否正确
4. 服务器 CORS 配置

### CORS 错误

**问题：** 浏览器阻止跨域请求

**解决：**
```ini
# .env
CORS_ORIGIN=*
```

或指定特定域名：
```ini
CORS_ORIGIN=http://localhost:3002
```

## 📚 相关文档

- [README.md](../README.md) - 主文档
- [ARCHITECTURE.md](../ARCHITECTURE.md) - 架构设计
- [官方 Speckle Viewer 文档](https://speckle.guide/dev/viewer.html)

## 💡 示例项目

查看 `lite/client/public/static/index.ts` 获取完整的 Viewer 集成示例。

---

**祝你使用愉快！** 🎉

有问题请查看服务器日志或浏览器控制台。

