/**
 * API v2 端点 - 兼容官方 @speckle/viewer 的新版 API
 * POST /api/v2/projects/:projectId/object-stream/
 */
import express from 'express'
import { query } from '../db/db.js'

const router = express.Router()

/**
 * POST /api/v2/projects/:projectId/object-stream/
 * 批量流式获取对象（新版 API 格式）
 * 兼容官方 SpeckleLoader 的新版本
 */
router.post('/projects/:projectId/object-stream/', async (req, res) => {
  const { projectId } = req.params
  
  // projectId 在我们的系统中就是 streamId
  const streamId = projectId
  
  let objectIds = []
  
  try {
    console.log(`📥 [API v2] 收到请求，项目: ${projectId}`)
    console.log(`📋 [API v2] 请求体类型:`, typeof req.body)
    console.log(`📋 [API v2] 请求体内容:`, JSON.stringify(req.body).substring(0, 200))
    
    // 解析请求体中的对象 ID 列表
    // 支持多种格式
    if (req.body.objectIds) {
      // 格式1: { objectIds: ["id1", "id2", ...] } - 官方新版格式
      objectIds = Array.isArray(req.body.objectIds) 
        ? req.body.objectIds
        : JSON.parse(req.body.objectIds)
    } else if (req.body.objects) {
      // 格式2: { objects: ["id1", "id2", ...] } - 旧版格式
      objectIds = Array.isArray(req.body.objects) 
        ? req.body.objects
        : JSON.parse(req.body.objects)
    } else if (Array.isArray(req.body)) {
      // 格式3: ["id1", "id2", ...] - 直接数组
      objectIds = req.body
    } else if (typeof req.body === 'string') {
      // 格式4: 直接是JSON字符串数组
      objectIds = JSON.parse(req.body)
    } else {
      // 未识别格式
      console.log('⚠️ [API v2] 未识别的请求格式')
      objectIds = []
    }
    
    if (!Array.isArray(objectIds) || objectIds.length === 0) {
      console.error('❌ [API v2] 无效的对象 ID 列表:', objectIds)
      return res.status(400).json({ 
        error: '无效的对象 ID 列表',
        received: req.body,
        parsed: objectIds
      })
    }
    
    console.log(`📥 [API v2] 批量获取 ${objectIds.length} 个对象，项目: ${projectId}`)
    console.log(`📋 [API v2] 对象ID列表:`, objectIds.slice(0, 5))
    
    // 设置响应头为流式文本（兼容 SpeckleLoader）
    res.set('Content-Type', 'text/plain; charset=utf-8')
    res.set('Transfer-Encoding', 'chunked')
    res.set('Accept', 'text/plain')
    
    // 批量查询对象
    const placeholders = objectIds.map((_, index) => `$${index + 2}`).join(', ')
    const sql = `
      SELECT id, data 
      FROM objects 
      WHERE stream_id = $1 AND id IN (${placeholders})
    `
    
    const params = [streamId, ...objectIds]
    const result = await query(sql, params)
    
    // 流式返回每个对象（格式：id\tJSON\n）
    for (const row of result.rows) {
      const dataString = typeof row.data === 'string' 
        ? row.data 
        : JSON.stringify(row.data)
      
      res.write(`${row.id}\t${dataString}\n`)
    }
    
    res.end()
    
    console.log(`✅ [API v2] 返回了 ${result.rows.length}/${objectIds.length} 个对象`)
    
  } catch (err) {
    console.error('❌ [API v2] 批量获取对象失败:', err)
    if (!res.headersSent) {
      res.status(500).json({ error: '服务器错误' })
    } else {
      res.end()
    }
  }
})

export default router

