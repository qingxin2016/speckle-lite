/**
 * Commit 相关的 API 路由
 */
import express from 'express'
import crypto from 'crypto'
import { query } from '../db/db.js'

const router = express.Router()

/**
 * POST /api/commits
 * 创建新的 commit
 * 请求体: {
 *   streamId: string,
 *   objectId: string,
 *   branchName?: string,
 *   message?: string,
 *   sourceApplication?: string,
 *   author?: string,
 *   parents?: string[]
 * }
 */
router.post('/', async (req, res) => {
  const {
    streamId,
    objectId,
    branchName = 'main',
    message = '',
    sourceApplication = 'Speckle Lite',
    author = 'anonymous',
    parents = []
  } = req.body
  
  // 验证必填字段
  if (!streamId || !objectId) {
    return res.status(400).json({ 
      error: '缺少必填字段: streamId 和 objectId' 
    })
  }
  
  try {
    // 确保 stream 存在（如果不存在则创建）
    await query(
      `INSERT INTO streams (id, name, description, is_public)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP`,
      [streamId, streamId, `Auto-created stream for ${streamId}`]
    )
    
    // 验证对象是否存在
    const objectResult = await query(
      'SELECT total_children_count FROM objects WHERE stream_id = $1 AND id = $2',
      [streamId, objectId]
    )
    
    if (objectResult.rows.length === 0) {
      return res.status(404).json({ 
        error: `对象不存在: ${objectId}。请先上传对象数据。` 
      })
    }
    
    const totalChildrenCount = objectResult.rows[0].total_children_count || 0
    
    // 生成 commit ID
    const commitData = {
      streamId,
      objectId,
      branchName,
      message,
      timestamp: Date.now()
    }
    const commitId = crypto
      .createHash('md5')
      .update(JSON.stringify(commitData))
      .digest('hex')
    
    // 插入 commit
    const insertResult = await query(
      `INSERT INTO commits 
        (id, stream_id, referenced_object, author, message, source_application, 
         total_children_count, parents, branch_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO UPDATE 
         SET message = EXCLUDED.message
       RETURNING *`,
      [
        commitId,
        streamId,
        objectId,
        author,
        message,
        sourceApplication,
        totalChildrenCount,
        JSON.stringify(parents),
        branchName
      ]
    )
    
    const commit = insertResult.rows[0]
    
    console.log(`✅ 创建 Commit: ${commitId}, 流: ${streamId}, 对象: ${objectId}`)
    
    res.status(201).json({
      id: commit.id,
      streamId: commit.stream_id,
      referencedObject: commit.referenced_object,
      branchName: commit.branch_name,
      message: commit.message,
      author: commit.author,
      sourceApplication: commit.source_application,
      totalChildrenCount: commit.total_children_count,
      createdAt: commit.created_at
    })
    
  } catch (err) {
    console.error('创建 Commit 失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

/**
 * POST /api/commits/:streamId
 * 创建新的 commit（使用 URL 参数传递 streamId）
 * 请求体: {
 *   message?: string,
 *   author?: string,
 *   sourceApplication?: string
 * }
 * 
 * 注意：这个路由会自动使用流中最新上传的对象作为 referencedObject
 */
router.post('/:streamId', async (req, res) => {
  const { streamId } = req.params
  const {
    branchName = 'main',
    message = 'New commit',
    sourceApplication = 'Speckle Lite',
    author = 'anonymous',
    parents = []
  } = req.body
  
  try {
    // 确保 stream 存在
    const streamResult = await query(
      'SELECT id FROM streams WHERE id = $1',
      [streamId]
    )
    
    if (streamResult.rows.length === 0) {
      return res.status(404).json({ 
        error: `Stream 不存在: ${streamId}` 
      })
    }
    
    // 获取流中子对象最多的对象作为 referencedObject（根对象）
    // 使用 total_children_count 排序，确保选择的是包含整个对象图的根对象
    const objectResult = await query(
      `SELECT id, total_children_count 
       FROM objects 
       WHERE stream_id = $1 
       ORDER BY total_children_count DESC, created_at ASC 
       LIMIT 1`,
      [streamId]
    )
    
    if (objectResult.rows.length === 0) {
      return res.status(404).json({ 
        error: `流 ${streamId} 中没有对象。请先上传对象数据。` 
      })
    }
    
    const objectId = objectResult.rows[0].id
    const totalChildrenCount = objectResult.rows[0].total_children_count || 0
    
    // 生成 commit ID
    const commitData = {
      streamId,
      objectId,
      branchName,
      message,
      timestamp: Date.now()
    }
    const commitId = crypto
      .createHash('md5')
      .update(JSON.stringify(commitData))
      .digest('hex')
    
    // 插入 commit
    const insertResult = await query(
      `INSERT INTO commits 
        (id, stream_id, referenced_object, author, message, source_application, 
         total_children_count, parents, branch_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO UPDATE 
         SET message = EXCLUDED.message
       RETURNING *`,
      [
        commitId,
        streamId,
        objectId,
        author,
        message,
        sourceApplication,
        totalChildrenCount,
        JSON.stringify(parents),
        branchName
      ]
    )
    
    const commit = insertResult.rows[0]
    
    console.log(`✅ 创建 Commit: ${commitId}, 流: ${streamId}, 对象: ${objectId}`)
    
    res.status(201).json({
      commitId: commit.id,
      objectId: commit.referenced_object,
      streamId: commit.stream_id,
      branchName: commit.branch_name,
      message: commit.message,
      author: commit.author,
      sourceApplication: commit.source_application,
      totalChildrenCount: commit.total_children_count,
      createdAt: commit.created_at
    })
    
  } catch (err) {
    console.error('创建 Commit 失败:', err)
    res.status(500).json({ error: '服务器错误: ' + err.message })
  }
})

/**
 * GET /api/commits/:streamId
 * 获取流的所有 commits
 */
router.get('/:streamId', async (req, res) => {
  const { streamId } = req.params
  const { branchName, limit = 100 } = req.query
  
  try {
    let sql = `
      SELECT * FROM commits 
      WHERE stream_id = $1
    `
    const params = [streamId]
    
    if (branchName) {
      sql += ` AND branch_name = $2`
      params.push(branchName)
    }
    
    sql += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`
    params.push(parseInt(limit))
    
    const result = await query(sql, params)
    
    res.json({
      commits: result.rows.map(row => ({
        id: row.id,
        streamId: row.stream_id,
        referencedObject: row.referenced_object,
        branchName: row.branch_name,
        message: row.message,
        author: row.author,
        sourceApplication: row.source_application,
        totalChildrenCount: row.total_children_count,
        parents: row.parents,
        createdAt: row.created_at
      }))
    })
    
  } catch (err) {
    console.error('获取 Commits 失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

/**
 * GET /api/commits/:streamId/:commitId
 * 获取单个 commit
 */
router.get('/:streamId/:commitId', async (req, res) => {
  const { streamId, commitId } = req.params
  
  try {
    const result = await query(
      'SELECT * FROM commits WHERE stream_id = $1 AND id = $2',
      [streamId, commitId]
    )
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Commit 不存在' })
    }
    
    const row = result.rows[0]
    res.json({
      id: row.id,
      streamId: row.stream_id,
      referencedObject: row.referenced_object,
      branchName: row.branch_name,
      message: row.message,
      author: row.author,
      sourceApplication: row.source_application,
      totalChildrenCount: row.total_children_count,
      parents: row.parents,
      createdAt: row.created_at
    })
    
  } catch (err) {
    console.error('获取 Commit 失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

export default router

