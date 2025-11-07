# 🚀 Speckle Viewer 集成 - 快速启动

## 一键测试（3步）

### 步骤 1: 启动服务器

```bash
cd lite/server
npm start
```

等待看到：
```
✅ 服务器运行在: http://localhost:3001
```

### 步骤 2: 上传测试数据

**打开新的终端窗口：**

```bash
cd lite/examples
npm install
npm run test
```

等待看到：
```
✅ 所有测试通过！
```

### 步骤 3: 启动客户端 Viewer（Vite）

**打开第三个终端窗口：**

```bash
cd lite/client
npm install  # 首次需要安装依赖
npm run viewer
```

Vite 会自动打开浏览器到：**http://localhost:3002/viewer.html**

**注意**：使用 `npm run viewer` 而不是 `npm start`，因为需要 Vite 来处理 TypeScript

## ✅ 验证成功

如果一切正常，你应该看到：

1. **服务器终端：** 显示 API 请求日志
2. **测试脚本：** 所有步骤都显示 ✅
3. **浏览器：** Speckle Viewer 加载并显示 3D 模型

## 🔧 自定义你的数据

### 1. 准备你的对象数据

创建 `my-data.json`：

```json
[
  {
    "speckle_type": "Objects.BuiltElements.Wall",
    "name": "我的墙体",
    "displayValue": [
      {"referencedId": "mesh-001"}
    ],
    "__closure": {
      "mesh-001": 1
    }
  },
  {
    "id": "mesh-001",
    "speckle_type": "Objects.Geometry.Mesh",
    "vertices": [0, 0, 0, 5, 0, 0, 5, 0, 3, 0, 0, 3],
    "faces": [4, 0, 1, 2, 3]
  }
]
```

### 2. 上传你的数据

```bash
curl -X POST \
  -F "batch=@my-data.json" \
  http://localhost:3001/objects/my-stream-id
```

### 3. 创建 Commit

```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{
    "streamId": "my-stream-id",
    "objectId": "你的根对象ID",
    "branchName": "main",
    "message": "导入我的数据"
  }' \
  http://localhost:3001/api/commits
```

### 4. 修改 Viewer 配置

编辑 `lite/client/public/static/index.ts`：

```typescript
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/streams/my-stream-id"  // 改为你的 Stream ID
);
```

### 5. 刷新浏览器

访问 `http://localhost:3002/viewer` 查看你的模型！

## 📡 API 速查

| 操作 | 端点 | 方法 |
|-----|------|------|
| 获取 Stream | `/streams/:streamId` | GET |
| 上传对象 | `/objects/:streamId` | POST |
| 创建 Commit | `/api/commits` | POST |
| 获取对象 | `/objects/:streamId/:objectId/single` | GET |

## 💡 常见问题

### Stream 不存在？

不用担心！上传对象时会自动创建 Stream。

### Commit 创建失败？

确保：
1. 已上传对象
2. 根对象 ID 正确
3. Stream ID 正确

### Viewer 无法加载？

检查：
1. 服务器是否运行（http://localhost:3001）
2. 是否创建了 Commit
3. 浏览器控制台是否有错误
4. Stream ID 是否正确

## 🎯 下一步

1. ✅ 测试完整流程
2. 📤 上传你自己的 IFC 数据
3. 🎨 自定义 Viewer 设置
4. 🚀 部署到生产环境

查看 [SPECKLE_VIEWER_INTEGRATION.md](SPECKLE_VIEWER_INTEGRATION.md) 获取详细文档。

---

**祝你使用愉快！** 🎊

