# 📘 Speckle Viewer 完整集成指南

## 🎯 概述

本指南基于[官方 Speckle Viewer 文档](https://docs.speckle.systems/developers/viewer/examples/loading-example)，完整实现了与 `@speckle/viewer` 的集成。

## 🌟 支持的 URL 格式

我们的服务器支持两种 URL 格式，完全兼容官方 `UrlHelper.getResourceUrls()`：

### 格式 1: Streams（推荐）
```
http://localhost:3001/streams/:streamId
```

### 格式 2: Projects/Models（官方兼容）
```
http://localhost:3001/projects/:projectId/models/:modelId
```

两种格式都映射到同一个 Stream，返回最新的 Commit。

## 🚀 完整示例

### 1. 官方格式示例

根据[官方文档](https://docs.speckle.systems/developers/viewer/examples/loading-example)：

```typescript
import { 
  Viewer, 
  DefaultViewerParams, 
  SpeckleLoader, 
  UrlHelper 
} from "@speckle/viewer"

async function main() {
  // 创建容器
  const container = document.getElementById("speckle")
  
  // 配置参数
  const params = DefaultViewerParams
  params.showStats = true
  params.verbose = true
  
  // 创建 Viewer
  const viewer = new Viewer(container, params)
  await viewer.init()
  
  // 🔥 使用 UrlHelper 获取资源 URL
  const urls = await UrlHelper.getResourceUrls(
    "http://localhost:3001/streams/your-stream-id"
  )
  
  // 🔥 加载每个资源
  for (const url of urls) {
    const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
    await viewer.loadObject(loader, true)
  }
}

main()
```

### 2. 使用 Projects/Models 格式

```typescript
// 官方格式（兼容 app.speckle.systems）
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/projects/my-project-id/models/my-model-id"
)

for (const url of urls) {
  const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
  await viewer.loadObject(loader, true)
}
```

## 📡 API 工作流程

### UrlHelper.getResourceUrls() 的工作原理

1. **接收 URL**：
   ```
   http://localhost:3001/streams/test-stream
   ```

2. **请求 Stream 端点**：
   ```
   GET http://localhost:3001/streams/test-stream
   ```

3. **服务器返回**：
   ```json
   {
     "id": "test-stream",
     "name": "Test Stream",
     "commit": {
       "referencedObject": "root-object-id"
     },
     "objectUrl": "http://localhost:3001/objects/test-stream/root-object-id",
     "resources": [
       "http://localhost:3001/objects/test-stream/root-object-id"
     ]
   }
   ```

4. **UrlHelper 提取 URLs**：
   ```javascript
   [
     "http://localhost:3001/objects/test-stream/root-object-id"
   ]
   ```

5. **SpeckleLoader 使用 URL 加载对象**：
   ```
   GET http://localhost:3001/objects/test-stream/root-object-id/single
   POST http://localhost:3001/api/getobjects/test-stream
   ```

## 🛠️ 完整工作流程示例

### 步骤 1: 准备数据

创建 `my-model.json`：

```json
[
  {
    "speckle_type": "Objects.BuiltElements.Revit.RevitInstance",
    "name": "我的建筑",
    "category": "Building",
    "displayValue": [
      {"referencedId": "wall-mesh-001"}
    ],
    "__closure": {
      "wall-mesh-001": 1,
      "material-001": 2
    }
  },
  {
    "id": "wall-mesh-001",
    "speckle_type": "Objects.Geometry.Mesh",
    "vertices": [0, 0, 0, 5, 0, 0, 5, 0, 3, 0, 0, 3],
    "faces": [4, 0, 1, 2, 3],
    "__closure": {
      "material-001": 1
    },
    "renderMaterial": {
      "referencedId": "material-001"
    }
  },
  {
    "id": "material-001",
    "speckle_type": "Objects.Other.RenderMaterial",
    "name": "混凝土",
    "diffuse": -3355444,
    "opacity": 1.0
  }
]
```

### 步骤 2: 上传数据

```bash
# 上传对象
curl -X POST \
  -F "batch=@my-model.json" \
  http://localhost:3001/objects/my-building-project
```

### 步骤 3: 创建 Commit

```bash
# 创建 Commit
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{
    "streamId": "my-building-project",
    "objectId": "根对象的ID",
    "branchName": "main",
    "message": "Initial import",
    "author": "your-name"
  }' \
  http://localhost:3001/api/commits
```

### 步骤 4: 在 Viewer 中加载

```typescript
// 方式 1: Streams 格式
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/streams/my-building-project"
)

// 方式 2: Projects/Models 格式
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/projects/my-building-project/models/latest"
)

// 加载对象
for (const url of urls) {
  const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
  await viewer.loadObject(loader, true)
}
```

## 🎨 完整的 HTML 示例

创建 `viewer.html`：

```html
<!DOCTYPE html>
<html>
<head>
  <title>Speckle Viewer Example</title>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; padding: 0; }
    #speckle { position: absolute; inset: 0; }
    #info {
      position: absolute;
      top: 10px;
      left: 10px;
      background: rgba(0,0,0,0.7);
      color: white;
      padding: 10px;
      border-radius: 4px;
      font-family: monospace;
    }
  </style>
</head>
<body>
  <div id="speckle"></div>
  <div id="info">正在加载...</div>

  <script type="module">
    import { 
      Viewer, 
      DefaultViewerParams,
      SpeckleLoader, 
      UrlHelper,
      CameraController
    } from '@speckle/viewer'

    async function main() {
      const container = document.getElementById('speckle')
      const info = document.getElementById('info')
      
      try {
        info.textContent = '初始化 Viewer...'
        
        // 创建 Viewer
        const params = DefaultViewerParams
        params.showStats = true
        params.verbose = true
        
        const viewer = new Viewer(container, params)
        await viewer.init()
        
        // 添加相机控制
        viewer.createExtension(CameraController)
        
        info.textContent = '加载模型...'
        
        // 🔥 使用你的服务器 URL
        const serverUrl = "http://localhost:3001/streams/your-stream-id"
        
        const urls = await UrlHelper.getResourceUrls(serverUrl)
        
        info.textContent = `找到 ${urls.length} 个资源，开始加载...`
        
        for (const url of urls) {
          const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
          await viewer.loadObject(loader, true)
        }
        
        info.textContent = '✅ 加载完成！'
        setTimeout(() => info.style.display = 'none', 3000)
        
      } catch (err) {
        info.textContent = `❌ 错误: ${err.message}`
        console.error(err)
      }
    }
    
    main()
  </script>
</body>
</html>
```

## 🧪 测试脚本

使用我们提供的测试脚本：

```bash
# 运行完整测试
cd lite/examples
npm run test
```

测试脚本会：
1. ✅ 创建 Stream
2. ✅ 上传对象数据
3. ✅ 创建 Commit
4. ✅ 测试 UrlHelper 端点
5. ✅ 验证对象加载
6. ✅ 测试批量获取

## 📊 API 响应格式

### GET /streams/:streamId

**请求：**
```
GET http://localhost:3001/streams/test-stream
```

**响应：**
```json
{
  "id": "test-stream",
  "name": "Test Stream",
  "description": "My test stream",
  "isPublic": true,
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z",
  "commit": {
    "id": "commit-id",
    "message": "Initial import",
    "authorName": "user",
    "authorId": "user",
    "sourceApplication": "IFC Importer",
    "referencedObject": "root-object-id",
    "branchName": "main",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "totalChildrenCount": 100
  },
  "objectUrl": "http://localhost:3001/objects/test-stream/root-object-id",
  "resourceUrl": "http://localhost:3001/objects/test-stream/root-object-id",
  "resources": [
    "http://localhost:3001/objects/test-stream/root-object-id"
  ]
}
```

### GET /objects/:streamId/:objectId/single

**请求：**
```
GET http://localhost:3001/objects/test-stream/root-object-id/single
```

**响应：** `text/plain`
```json
{
  "id": "root-object-id",
  "speckle_type": "Objects.BuiltElements.Revit.RevitInstance",
  "name": "Building",
  "__closure": {
    "child-id-1": 1,
    "child-id-2": 2
  },
  "displayValue": [...]
}
```

### POST /api/getobjects/:streamId

**请求：**
```json
{
  "objects": "[\"id1\", \"id2\", \"id3\"]"
}
```

**响应：** `text/plain`
```
id1\t{"id":"id1",...}\n
id2\t{"id":"id2",...}\n
id3\t{"id":"id3",...}\n
```

## 🔧 配置

### 服务器配置 (.env)

```ini
PORT=3001
DB_HOST=localhost
DB_PORT=5432
DB_NAME=speckle_lite
DB_USER=postgres
DB_PASSWORD=your_password

# CORS（重要！）
CORS_ORIGIN=*

# 限制
MAX_OBJECT_SIZE_MB=10
MAX_FILE_SIZE_MB=50
MAX_BATCH_SIZE=500
```

### 客户端配置

在你的 TypeScript/JavaScript 文件中：

```typescript
// 开发环境
const SERVER_URL = "http://localhost:3001"

// 生产环境
const SERVER_URL = "https://your-server.com"

// 使用
const urls = await UrlHelper.getResourceUrls(
  `${SERVER_URL}/streams/your-stream-id`
)
```

## 🎯 最佳实践

### 1. 错误处理

```typescript
try {
  const urls = await UrlHelper.getResourceUrls(serverUrl)
  
  if (!urls || urls.length === 0) {
    throw new Error('没有找到可加载的资源')
  }
  
  for (const url of urls) {
    try {
      const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
      await viewer.loadObject(loader, true)
    } catch (err) {
      console.error(`加载失败: ${url}`, err)
      // 继续加载其他对象
    }
  }
} catch (err) {
  console.error('获取资源失败:', err)
  // 显示错误提示
}
```

### 2. 加载进度

```typescript
const urls = await UrlHelper.getResourceUrls(serverUrl)

for (let i = 0; i < urls.length; i++) {
  const progress = Math.round(((i + 1) / urls.length) * 100)
  console.log(`加载进度: ${progress}%`)
  
  const loader = new SpeckleLoader(viewer.getWorldTree(), urls[i], "")
  await viewer.loadObject(loader, true)
}

console.log('✅ 所有对象加载完成')
```

### 3. 多个 Stream

```typescript
const streamIds = ['stream-1', 'stream-2', 'stream-3']

for (const streamId of streamIds) {
  const urls = await UrlHelper.getResourceUrls(
    `http://localhost:3001/streams/${streamId}`
  )
  
  for (const url of urls) {
    const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
    await viewer.loadObject(loader, true)
  }
}
```

## 🐛 故障排除

### 问题 1: UrlHelper 无法解析 URL

**症状：**
```
Error: Failed to parse URL
```

**解决：**
1. 确保 URL 格式正确
2. 检查服务器是否运行
3. 验证 Stream 是否存在且有 Commit

```bash
# 测试 Stream 端点
curl http://localhost:3001/streams/your-stream-id
```

### 问题 2: SpeckleLoader 无法加载对象

**症状：**
```
Error: Failed to load object
```

**解决：**
1. 检查对象 URL 是否正确
2. 验证对象的 `__closure` 字段
3. 确保所有子对象都存在

```bash
# 测试对象端点
curl http://localhost:3001/objects/stream-id/object-id/single
```

### 问题 3: CORS 错误

**症状：**
```
Access to fetch at '...' has been blocked by CORS policy
```

**解决：**

在 `.env` 中设置：
```ini
CORS_ORIGIN=*
```

或指定特定域名：
```ini
CORS_ORIGIN=http://localhost:3002
```

### 问题 4: Commit 不存在

**症状：**
```
404: 该 Stream 没有任何 Commit
```

**解决：**

创建 Commit：
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{
    "streamId": "your-stream",
    "objectId": "root-object-id",
    "message": "Initial commit"
  }' \
  http://localhost:3001/api/commits
```

## 📚 相关资源

- [官方 Speckle Viewer 文档](https://docs.speckle.systems/developers/viewer/examples/loading-example)
- [Speckle Systems GitHub](https://github.com/specklesystems)
- [本项目 README](../README.md)
- [架构文档](../ARCHITECTURE.md)

## 🎉 完成！

现在你已经完全掌握了如何使用 Speckle Viewer 加载数据。

### 快速测试清单

- [ ] 服务器运行 `npm start`
- [ ] 数据已上传 `npm run test`
- [ ] Commit 已创建
- [ ] Stream ID 正确
- [ ] UrlHelper URL 正确
- [ ] 浏览器打开 viewer.html
- [ ] 模型成功显示

**祝你使用愉快！** 🚀

