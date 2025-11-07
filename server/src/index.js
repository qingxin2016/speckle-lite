/**
 * Speckle Server Lite - 主服务器文件
 */
import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import { testConnection, query } from './db/db.js'
import streamsRouter, { getStreamData } from './routes/streams.js'
import objectsRouter from './routes/objects.js'
import getobjectsRouter from './routes/getobjects.js'
import commitsRouter from './routes/commits.js'
import apiV2Router from './routes/api-v2.js'

const app = express()
const PORT = process.env.PORT || 3001

// 中间件
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true
}))

// 增加请求体大小限制，支持大型IFC文件的批量上传
app.use(express.json({ limit: '500mb' }))
app.use(express.urlencoded({ extended: true, limit: '500mb' }))

// 请求日志
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`)
  next()
})

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// 根路径
app.get('/', (req, res) => {
  res.json({
    name: 'Speckle Server Lite',
    version: '1.0.0',
    description: '简化版 Speckle Server - 核心对象存储和流渲染',
    compatible: '@speckle/viewer',
    endpoints: {
      health: 'GET /health',
      // Streams（兼容官方 API）
      getStream: 'GET /streams/:streamId',
      getProjectModel: 'GET /projects/:projectId/models/:modelId (别名)',
      createStream: 'POST /streams',
      listStreams: 'GET /streams',
      // Objects
      uploadObjects: 'POST /objects/:streamId',
      getObject: 'GET /objects/:streamId/:objectId',
      getObjectSingle: 'GET /objects/:streamId/:objectId/single',
      getBatchObjects: 'POST /api/getobjects/:streamId',
      // Commits
      createCommit: 'POST /api/commits',
      getCommits: 'GET /api/commits/:streamId',
      getCommit: 'GET /api/commits/:streamId/:commitId'
    },
    usage: {
      viewerIntegration: {
        method1: 'UrlHelper.getResourceUrls("http://yourserver/streams/:streamId")',
        method2: 'UrlHelper.getResourceUrls("http://yourserver/projects/:projectId/models/:modelId")'
      },
      example: `
// 在你的 Speckle Viewer 代码中：
const urls = await UrlHelper.getResourceUrls(
  "http://localhost:3001/streams/your-stream-id"
);
for (const url of urls) {
  const loader = new SpeckleLoader(viewer.getWorldTree(), url, "");
  await viewer.loadObject(loader, true);
}
      `.trim()
    }
  })
})

// API 路由
app.use('/streams', streamsRouter)
app.use('/objects', objectsRouter)
app.use('/api/getobjects', getobjectsRouter)
app.use('/api/commits', commitsRouter)
// API v2 路由（兼容新版 SpeckleLoader）
app.use('/api/v2', apiV2Router)

// 🔥 兼容 UrlHelper 的路由格式: /streams/:streamId/objects/:objectId
app.get('/streams/:streamId/objects/:objectId', async (req, res) => {
  const { streamId, objectId } = req.params
  
  try {
    const result = await query(
      'SELECT data FROM objects WHERE stream_id = $1 AND id = $2',
      [streamId, objectId]
    )
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '对象不存在' })
    }
    
    const obj = result.rows[0]
    
    // 返回原始 JSON 字符串（UrlHelper 兼容格式）
    res.set('Content-Type', 'text/plain; charset=utf-8')
    res.set('Accept', 'text/plain')
    
    // 如果 data 是 JSONB 对象，转换为字符串
    const dataString = typeof obj.data === 'string' 
      ? obj.data 
      : JSON.stringify(obj.data)
    
    res.send(dataString)
    
    console.log(`✅ [UrlHelper] 返回对象: ${objectId} (${streamId})`)
    
  } catch (err) {
    console.error('获取对象失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

// 官方 Speckle URL 格式兼容路由
// 格式: /projects/:projectId/models/:modelId
// 映射到: /streams/:projectId（使用最新 commit）
app.get('/projects/:projectId/models/:modelId', async (req, res) => {
  const { projectId, modelId } = req.params
  console.log(`📡 官方格式: /projects/${projectId}/models/${modelId} → Stream: ${projectId}`)
  await getStreamData(projectId, req, res)
})

// 404 处理
app.use((req, res) => {
  res.status(404).json({ error: '路由不存在' })
})

// 错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err)
  res.status(500).json({ 
    error: '服务器内部错误',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  })
})

// 启动服务器
async function start() {
  console.log('🚀 Speckle Server Lite 启动中...\n')
  
  // 测试数据库连接
  const dbConnected = await testConnection()
  if (!dbConnected) {
    console.error('⚠️  数据库连接失败，请检查配置')
    console.error('提示：请确保已创建数据库并执行了 schema.sql')
    process.exit(1)
  }
  
  app.listen(PORT, () => {
    console.log(`\n✅ 服务器运行在: http://localhost:${PORT}`)
    console.log(`📊 环境: ${process.env.NODE_ENV || 'development'}`)
    console.log(`💾 数据库: ${process.env.DB_NAME || 'speckle_lite'}`)
    console.log('\n📖 API 文档: http://localhost:' + PORT + '\n')
  })
}

start().catch(err => {
  console.error('启动失败:', err)
  process.exit(1)
})

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('收到 SIGTERM 信号，正在关闭服务器...')
  process.exit(0)
})

process.on('SIGINT', () => {
  console.log('\n收到 SIGINT 信号，正在关闭服务器...')
  process.exit(0)
})

