/**
 * 批量获取对象 API
 * POST /api/getobjects/:streamId
 */
import express from 'express'
import { query } from '../db/db.js'

const router = express.Router()

/**
 * POST /api/getobjects/:streamId
 * 批量获取对象（流式返回）
 * 兼容 SpeckleLoader 和 ObjectLoader
 * 请求体: { objects: "[\"id1\", \"id2\", ...]" } 或 { objects: ["id1", "id2", ...] }
 */
router.post('/:streamId', async (req, res) => {
  const { streamId } = req.params
  let objectIds = []
  
  try {
    // 解析请求体中的对象 ID 列表（支持多种格式）
    if (req.body.objects) {
      objectIds = typeof req.body.objects === 'string' 
        ? JSON.parse(req.body.objects)
        : req.body.objects
    } else if (Array.isArray(req.body)) {
      // 支持直接传递数组
      objectIds = req.body
    }
    
    if (!Array.isArray(objectIds) || objectIds.length === 0) {
      return res.status(400).json({ error: '无效的对象 ID 列表' })
    }
    
    console.log(`📥 批量获取 ${objectIds.length} 个对象，流: ${streamId}`)
    
    // 设置响应头为流式文本（兼容 SpeckleLoader）
    res.set('Content-Type', 'text/plain; charset=utf-8')
    res.set('Transfer-Encoding', 'chunked')
    res.set('Accept', 'text/plain')
    
    let foundCount = 0
    
    // 批量查询对象（每次最多500个）
    const batchSize = 500
    for (let i = 0; i < objectIds.length; i += batchSize) {
      const batchIds = objectIds.slice(i, i + batchSize)
      
      // 构建 IN 查询
      const placeholders = batchIds.map((_, index) => `$${index + 2}`).join(', ')
      const sql = `
        SELECT id, data
        FROM objects
        WHERE stream_id = $1 AND id IN (${placeholders})
        ORDER BY id
      `
      
      const result = await query(sql, [streamId, ...batchIds])
      
      // 流式写入每个对象
      for (const row of result.rows) {
        foundCount++
        
        // 确保 data 是字符串格式
        const dataString = typeof row.data === 'string' 
          ? row.data 
          : JSON.stringify(row.data)
        
        // 格式: id\tdata\n（官方 Speckle 格式）
        const line = `${row.id}\t${dataString}\n`
        res.write(line)
      }
    }
    
    res.end()
    console.log(`✅ 成功返回 ${foundCount}/${objectIds.length} 个对象`)
    
  } catch (err) {
    console.error('批量获取对象失败:', err)
    if (!res.headersSent) {
      res.status(500).json({ error: '服务器错误' })
    } else {
      res.end()
    }
  }
})

export default router

