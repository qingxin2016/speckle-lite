# Speckle Lite Client 2

全新的 Vue 3 + TypeScript + Vite 项目，完全重构。

## ✨ 特点

- ✅ Vue 3 + Composition API
- ✅ TypeScript
- ✅ Vue Router
- ✅ Vite (原生支持)
- ✅ @speckle/viewer 集成
- ✅ 无配置问题

## 🚀 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 浏览器自动打开 http://localhost:3003
```

## 📄 页面

- `/` - 自动重定向到上传页面
- `/upload` - 上传 JSON 文件
- `/viewer` - 3D Viewer 显示
- `/example` - 示例页面

## 🔧 开发

```bash
# 开发模式
npm run dev

# 构建生产版本
npm run build

# 预览生产版本
npm run preview
```

## 📦 依赖

- `vue` - Vue 3 框架
- `vue-router` - 路由管理
- `@speckle/viewer` - Speckle 3D Viewer
- `three` - Three.js 3D 库
- `vite` - 构建工具
- `typescript` - 类型支持

## 🎯 与后端集成

确保后端服务器运行：

```bash
cd ../server
npm start
# → http://localhost:3001
```

## 🔄 工作流程

1. 启动后端（3001 端口）
2. 启动前端（3003 端口）
3. 访问 http://localhost:3003
4. 上传文件 → 自动跳转 → Viewer 显示

## ✅ 解决的问题

相比旧的 client：
- ✅ 没有模块解析问题
- ✅ 没有路径配置问题
- ✅ 原生 TypeScript 支持
- ✅ 标准 Vue 3 项目结构
- ✅ 开箱即用

## 📝 注意事项

- 端口改为 3003（避免与旧 client 冲突）
- 使用 Vue Router 管理路由
- 所有页面都是 Vue 组件
- 完全的响应式设计

---

**开始使用：`npm run dev`** 🚀
