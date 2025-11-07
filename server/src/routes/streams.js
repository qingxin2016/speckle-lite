/**
 * Streams API - 符合官方 Speckle API 格式
 * 用于与 @speckle/viewer 的 UrlHelper 和 SpeckleLoader 兼容
 */
import express from 'express'
import { query } from '../db/db.js'

const router = express.Router()

/**
 * 通用处理函数 - 获取 Stream/Project 数据
 * 支持 UrlHelper.getResourceUrls() 的格式要求
 */
async function getStreamData(streamId, req, res) {
  try {
    // 获取 stream 信息
    const streamResult = await query(
      'SELECT * FROM streams WHERE id = $1',
      [streamId]
    )
    
    if (streamResult.rows.length === 0) {
      return res.status(404).json({ 
        error: `Stream/Project 不存在: ${streamId}`,
        streamId: streamId
      })
    }
    
    const stream = streamResult.rows[0]
    
    // 获取最新的 commit
    const commitResult = await query(
      `SELECT * FROM commits 
       WHERE stream_id = $1 
       ORDER BY created_at DESC 
       LIMIT 1`,
      [streamId]
    )
    
    if (commitResult.rows.length === 0) {
      return res.status(404).json({ 
        error: '该 Stream 没有任何 Commit，请先上传对象并创建 Commit',
        streamId: streamId,
        hint: '使用 POST /api/commits 创建 commit'
      })
    }
    
    const latestCommit = commitResult.rows[0]
    const referencedObject = latestCommit.referenced_object
    
    // 构建符合官方格式的响应
    // UrlHelper 和 SpeckleLoader 需要的格式
    const serverUrl = `${req.protocol}://${req.get('host')}`
    const objectUrl = `${serverUrl}/objects/${streamId}/${referencedObject}`
    
    console.log(`📡 Stream/Project 请求: ${streamId}, 根对象: ${referencedObject}`)
    
    // 返回符合官方 Speckle API 格式的响应
    // 这个格式被 UrlHelper.getResourceUrls() 使用
    return res.json({
      // Stream 基本信息
      id: stream.id,
      name: stream.name,
      description: stream.description,
      isPublic: stream.is_public,
      createdAt: stream.created_at,
      updatedAt: stream.updated_at,
      
      // 最新 commit 信息
      commit: {
        id: latestCommit.id,
        message: latestCommit.message,
        authorName: latestCommit.author,
        authorId: latestCommit.author,
        sourceApplication: latestCommit.source_application,
        referencedObject: referencedObject,
        branchName: latestCommit.branch_name,
        createdAt: latestCommit.created_at,
        totalChildrenCount: latestCommit.total_children_count
      },
      
      // 对象 URL（SpeckleLoader 使用）
      // UrlHelper 会从这里提取 URL
      objectUrl: objectUrl,
      
      // 兼容性字段
      resourceUrl: objectUrl,
      resources: [objectUrl]
    })
    
  } catch (err) {
    console.error('获取 Stream 数据失败:', err)
    return res.status(500).json({ 
      error: '服务器错误',
      message: err.message
    })
  }
}

/**
 * GET /streams/:streamId
 * 获取 stream 信息及其最新 commit 的对象 URL
 * 兼容官方 speckle-viewer 的 UrlHelper.getResourceUrls()
 */
router.get('/:streamId', async (req, res) => {
  const { streamId } = req.params
  await getStreamData(streamId, req, res)
})

/**
 * POST /streams
 * 创建新的 stream
 */
router.post('/', async (req, res) => {
  const { id, name, description, isPublic = true } = req.body
  
  if (!id || !name) {
    return res.status(400).json({ error: '缺少必填字段: id 和 name' })
  }
  
  try {
    const result = await query(
      `INSERT INTO streams (id, name, description, is_public)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE 
         SET name = EXCLUDED.name,
             description = EXCLUDED.description,
             is_public = EXCLUDED.is_public,
             updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [id, name, description, isPublic]
    )
    
    const stream = result.rows[0]
    
    console.log(`✅ 创建/更新 Stream: ${stream.id}`)
    
    res.status(201).json({
      id: stream.id,
      name: stream.name,
      description: stream.description,
      isPublic: stream.is_public,
      createdAt: stream.created_at,
      updatedAt: stream.updated_at
    })
    
  } catch (err) {
    console.error('创建 Stream 失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

/**
 * GET /streams
 * 获取所有 streams 列表
 */
router.get('/', async (req, res) => {
  const { limit = 100, offset = 0 } = req.query
  
  try {
    const result = await query(
      `SELECT s.*, 
              COUNT(DISTINCT o.id) as object_count,
              COUNT(DISTINCT c.id) as commit_count
       FROM streams s
       LEFT JOIN objects o ON s.id = o.stream_id
       LEFT JOIN commits c ON s.id = c.stream_id
       GROUP BY s.id
       ORDER BY s.updated_at DESC
       LIMIT $1 OFFSET $2`,
      [parseInt(limit), parseInt(offset)]
    )
    
    res.json({
      streams: result.rows.map(row => ({
        id: row.id,
        name: row.name,
        description: row.description,
        isPublic: row.is_public,
        objectCount: parseInt(row.object_count) || 0,
        commitCount: parseInt(row.commit_count) || 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      })),
      totalCount: result.rows.length
    })
    
  } catch (err) {
    console.error('获取 Streams 列表失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

export default router

// 导出通用处理函数供其他路由使用
export { getStreamData }

