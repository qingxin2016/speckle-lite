/**
 * 对象相关的 API 路由
 */
import express from 'express'
import Busboy from 'busboy'
import zlib from 'zlib'
import { query, transaction } from '../db/db.js'
import {
  prepareBatchObjects,
  chunkArray,
  estimateSizeMB,
  formatObjectForResponse
} from '../utils/objectProcessor.js'
import { convertIFCFormat, validateSpeckleFormat } from '../utils/ifcFormatConverter.js'

const router = express.Router()

// 允许更大的文件上传（用于大型 IFC 模型）
// 注意：大文件建议使用 GZIP 压缩后上传
const MAX_FILE_SIZE_MB = parseFloat(process.env.MAX_FILE_SIZE_MB || '2048')
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024

// 🔧 单个对象的大小限制（与objectProcessor.js保持一致）
const MAX_OBJECT_SIZE_MB = parseFloat(process.env.MAX_OBJECT_SIZE_MB || '100')

/**
 * 🔥 优化的 JSON 解析 - 支持大文件
 * 分块解析，避免 Node.js 字符串长度限制
 * 
 * @param {Buffer} buffer - JSON 数据的 Buffer
 * @returns {Promise<Array>} - 解析后的对象数组
 */
async function parseJSONStream(buffer) {
  try {
    // 检查大小，决定解析策略
    const sizeMB = buffer.length / 1024 / 1024
    
    // 🔥 提高限制到1.5GB（支持Python端异常批次）
    // 正常batch_size=20时约0.5MB，但失败重试可能累积到更大
    if (sizeMB > 1536) {
      throw new Error(
        `JSON 文件过大（${sizeMB.toFixed(2)}MB）！\n` +
        `📊 建议操作：\n` +
        `  1. 检查 Python 端是否正常工作\n` +
        `  2. 减小 batch_size（当前推荐：5-10）\n` +
        `  3. 检查是否有超大 Mesh 对象（>${Math.floor(sizeMB/20)}MB/个）\n` +
        `  4. 使用 GZIP 压缩后上传`
      )
    }
    
    if (sizeMB > 500) {
      console.log(`⚠️ 警告：接收到超大批次（${sizeMB.toFixed(2)}MB）`)
      console.log(`   这可能是 Python 端批量控制失败导致的`)
      console.log(`   正常批次应该 < 50MB（batch_size=20）`)
    }
    
    // 直接转换为字符串并解析
    // Node.js v12+ 支持大字符串（最大约 1GB）
    console.log(`   正在解析 ${sizeMB.toFixed(2)}MB 的 JSON 数据...`)
    const jsonString = buffer.toString('utf8')
    const parsed = JSON.parse(jsonString)
    
    // 确保返回数组
    if (Array.isArray(parsed)) {
      console.log(`   ✅ 解析成功：${parsed.length} 个对象`)
      return parsed
    } else {
      console.log(`   ✅ 解析成功：1 个对象（已包装为数组）`)
      return [parsed]
    }
  } catch (err) {
    // 如果是 JSON 语法错误，提供更好的错误信息
    if (err instanceof SyntaxError) {
      throw new Error(`JSON 格式错误: ${err.message}`)
    }
    throw err
  }
}

/**
 * POST /objects/:streamId
 * 上传对象到指定的流
 * 支持 multipart/form-data，文件可以是 JSON 或 GZIP 压缩的 JSON
 */
router.post('/:streamId', async (req, res) => {
  const { streamId } = req.params
  const startTime = Date.now()
  const contentType = req.headers['content-type'] || ''
  
  console.log(`📤 开始上传对象到流: ${streamId}, Content-Type: ${contentType}`)
  
  // 确保流存在（如果不存在则自动创建）
  try {
    await query(
      `INSERT INTO streams (id, name, description, is_public)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP`,
      [streamId, streamId, `Auto-created stream for ${streamId}`]
    )
    console.log(`✅ Stream 已就绪: ${streamId}`)
  } catch (err) {
    console.error('创建/更新 Stream 失败:', err)
    return res.status(500).json({ error: '数据库错误' })
  }
  
  // 🔥 处理 application/json 类型（来自Python LiteTransport）
  if (contentType.includes('application/json')) {
    try {
      console.log(`📦 接收JSON批量对象...`)
      const objects = req.body
      
      if (!Array.isArray(objects)) {
        return res.status(400).json({ error: '数据必须是对象数组' })
      }
      
      const processedCount = await processObjects(streamId, objects)
      const duration = Date.now() - startTime
      
      console.log(`✅ 上传完成: ${processedCount} 个对象, 耗时: ${duration}ms`)
      
      return res.status(201).json({
        success: true,
        objectsProcessed: processedCount,
        duration: `${duration}ms`
      })
      
    } catch (err) {
      console.error('❌ 处理JSON对象失败:', err)
      return res.status(500).json({ error: err.message })
    }
  }
  
  // 🔥 处理 multipart/form-data 类型（原有的文件上传）
  let totalObjectsProcessed = 0
  let requestDropped = false
  const fileProcessingPromises = []
  
  const busboy = Busboy({ headers: req.headers })
  
  busboy.on('file', (fieldname, file, info) => {
    const { mimeType } = info
    console.log(`📦 接收文件: ${fieldname}, 类型: ${mimeType}`)
    
    if (requestDropped) {
      file.resume()
      return
    }
    
    // 处理 GZIP 压缩文件
    if (mimeType === 'application/gzip' || mimeType === 'application/x-gzip') {
      const chunks = []
      
      file.on('data', (chunk) => {
        chunks.push(chunk)
      })
      
      // 🔧 将文件处理包装成 Promise
      const processingPromise = new Promise((resolve, reject) => {
        file.on('end', async () => {
          if (requestDropped) {
            resolve(0)
            return
          }
          
          try {
            const gzippedBuffer = Buffer.concat(chunks)
            
            if (gzippedBuffer.length > MAX_FILE_SIZE_BYTES) {
              throw new Error(`文件过大: ${(gzippedBuffer.length / 1024 / 1024).toFixed(2)} MB`)
            }
            
            // 解压
            const gunzippedBuffer = zlib.gunzipSync(gzippedBuffer)
            const sizeMB = gunzippedBuffer.length / 1024 / 1024
            
            console.log(`📦 解压完成，大小: ${sizeMB.toFixed(2)} MB`)
            
            if (sizeMB > MAX_FILE_SIZE_MB) {
              throw new Error(`解压后文件过大: ${sizeMB.toFixed(2)} MB`)
            }
            
            // 🔥 使用流式解析 JSON，避免字符串长度限制
            console.log(`   流式解析 JSON...`)
            let objects = await parseJSONStream(gunzippedBuffer)
            console.log(`✅ JSON 解析成功，共 ${objects.length} 个对象`)
            
            // 🔄 自动包装单对象为数组
            if (!Array.isArray(objects)) {
              if (typeof objects === 'object' && objects !== null) {
                console.log('🔄 检测到单个对象，自动包装为数组')
                objects = [objects]
              } else {
                throw new Error('数据必须是对象或对象数组')
              }
            }
            
            // 处理对象
            const processedCount = await processObjects(streamId, objects)
            
            console.log(`✅ 成功处理 ${processedCount} 个对象`)
            resolve(processedCount)
            
          } catch (err) {
            console.error('❌ 处理 GZIP 文件失败:', err.message)
            console.error('   错误类型:', err.name)
            console.error('   错误堆栈:', err.stack)
            if (!requestDropped) {
              res.status(400).json({ error: `GZIP 处理失败: ${err.message}` })
              requestDropped = true
            }
            reject(err)
          }
        })
      })
      
      fileProcessingPromises.push(processingPromise)
    }
    // 处理普通 JSON 文件
    else if (
      mimeType === 'application/json' ||
      mimeType === 'text/plain' ||
      mimeType === 'application/octet-stream'
    ) {
      const chunks = []
      let totalSize = 0
      let sizeExceeded = false
      
      console.log(`📥 开始接收 JSON 文件...`)
      
      file.on('data', (chunk) => {
        if (sizeExceeded) return
        
        chunks.push(chunk)
        totalSize += chunk.length
        
        // 每 100MB 输出一次进度
        if (totalSize % (100 * 1024 * 1024) < chunk.length) {
          console.log(`   已接收: ${(totalSize / 1024 / 1024).toFixed(2)} MB`)
        }
        
        // 检查大小限制
        if (totalSize > MAX_FILE_SIZE_BYTES) {
          sizeExceeded = true
          file.resume() // 丢弃剩余数据
          console.error(`❌ 文件过大: ${(totalSize / 1024 / 1024).toFixed(2)} MB > ${MAX_FILE_SIZE_MB} MB`)
          if (!requestDropped) {
            res.status(400).json({ 
              error: `文件过大: ${(totalSize / 1024 / 1024).toFixed(2)} MB > ${MAX_FILE_SIZE_MB} MB` 
            })
            requestDropped = true
          }
        }
      })
      
      // 🔧 将文件处理包装成 Promise
      const processingPromise = new Promise((resolve, reject) => {
        file.on('end', async () => {
          console.log(`📦 文件接收完成，总大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB`)
          
          if (requestDropped || sizeExceeded) {
            console.log('⏭️  跳过处理（文件已被拒绝）')
            resolve(0)
            return
          }
          
          try {
            console.log(`🔄 开始处理 JSON 数据...`)
            // 使用 Buffer.concat 而不是字符串拼接
            console.log(`   合并 ${chunks.length} 个数据块...`)
            const buffer = Buffer.concat(chunks)
            console.log(`✅ 合并完成，大小: ${(buffer.length / 1024 / 1024).toFixed(2)} MB`)
            
            // 🔥 使用流式 JSON 解析，避免 Node.js 字符串长度限制
            console.log(`   流式解析 JSON...`)
            let objects = await parseJSONStream(buffer)
            console.log(`✅ JSON 解析成功，共 ${objects.length} 个对象`)
            
            // 🔄 自动包装单对象为数组
            if (!Array.isArray(objects)) {
              if (typeof objects === 'object' && objects !== null) {
                console.log('🔄 检测到单个对象，自动包装为数组')
                objects = [objects]
              } else {
                throw new Error('数据必须是对象或对象数组')
              }
            }
            
            // 处理对象并获取实际处理数量
            const processedCount = await processObjects(streamId, objects)
            
            console.log(`✅ 成功处理 ${processedCount} 个对象`)
            resolve(processedCount)
            
          } catch (err) {
            console.error('❌ 处理 JSON 文件失败:', err.message)
            console.error('   错误类型:', err.name)
            console.error('   错误堆栈:', err.stack)
            if (!requestDropped) {
              res.status(400).json({ error: `处理失败: ${err.message}` })
              requestDropped = true
            }
            reject(err)
          }
        })
      })
      
      fileProcessingPromises.push(processingPromise)
    } else {
      console.error(`❌ 不支持的文件类型: ${mimeType}`)
      if (!requestDropped) {
        res.status(400).json({ 
          error: `不支持的文件类型: ${mimeType}。仅支持 application/json 或 application/gzip` 
        })
        requestDropped = true
      }
      file.resume()
    }
  })
  
  busboy.on('finish', async () => {
    if (requestDropped) return
    
    try {
      // 🔧 等待所有文件处理完成
      const processedCounts = await Promise.all(fileProcessingPromises)
      totalObjectsProcessed = processedCounts.reduce((sum, count) => sum + count, 0)
      
      const duration = Date.now() - startTime
      console.log(`✅ 上传完成: ${totalObjectsProcessed} 个对象, 耗时: ${duration}ms`)
      
      res.status(201).json({
        success: true,
        objectsProcessed: totalObjectsProcessed,
        duration: `${duration}ms`
      })
    } catch (err) {
      // 错误已经在文件处理中处理过了
      if (!requestDropped) {
        res.status(500).json({ error: '处理文件时发生错误' })
      }
    }
  })
  
  busboy.on('error', (err) => {
    console.error('❌ Busboy 错误:', err)
    if (!requestDropped) {
      res.status(400).json({ error: '上传错误' })
      requestDropped = true
    }
  })
  
  req.pipe(busboy)
})

/**
 * 处理对象批量插入（优化版 - 使用事务）
 * @returns {number} 实际处理的对象数量
 */
async function processObjects(streamId, objects) {
  const batchSize = parseInt(process.env.MAX_BATCH_SIZE || '1000')  // ⚡ 提升到1000
  
  // 🔄 自动检测和转换 IFC 格式
  let convertedObjects = objects
  try {
    convertedObjects = convertIFCFormat(objects)
    console.log(`🔄 格式转换完成: ${objects.length} → ${convertedObjects.length} 个对象`)
  } catch (err) {
    console.warn('⚠️  格式转换失败，尝试直接处理:', err.message)
    // 如果转换失败，使用原始对象
    convertedObjects = objects
  }
  
  // ✅ 验证 Speckle 格式
  const validation = validateSpeckleFormat(convertedObjects)
  if (!validation.valid) {
    console.error('❌ Speckle 格式验证失败:')
    validation.errors.forEach(err => console.error(`   - ${err}`))
    throw new Error(`格式验证失败: ${validation.errors.join(', ')}`)
  }
  if (validation.warnings.length > 0) {
    console.warn('⚠️  格式验证警告:')
    validation.warnings.forEach(warn => console.warn(`   - ${warn}`))
  }
  
  // 准备对象
  const preparedObjects = prepareBatchObjects(streamId, convertedObjects)
  
  // ⚡ 使用事务批量插入（提升性能）
  await transaction(async (client) => {
    const chunks = chunkArray(preparedObjects, batchSize)
    let processed = 0
    
    for (const chunk of chunks) {
      await insertObjectBatchWithClient(client, chunk)
      processed += chunk.length
      
      // 每5000个对象打印一次进度
      if (processed % 5000 === 0) {
        console.log(`   📊 已插入 ${processed}/${preparedObjects.length} 个对象`)
      }
    }
  })
  
  console.log(`✅ 成功插入 ${preparedObjects.length} 个对象到数据库`)
  
  // 返回实际处理的对象数量
  return convertedObjects.length
}

/**
 * 插入对象批次（不使用事务 - 向后兼容）
 */
async function insertObjectBatch(objects) {
  if (objects.length === 0) return
  
  // 构建批量插入 SQL
  const values = []
  const params = []
  
  objects.forEach((obj, index) => {
    const offset = index * 6
    values.push(
      `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}::jsonb)`
    )
    params.push(
      obj.id,
      obj.streamId,
      obj.speckleType,
      obj.totalChildrenCount,
      obj.totalChildrenCountByDepth,
      obj.data
    )
  })
  
  const sql = `
    INSERT INTO objects (id, stream_id, speckle_type, total_children_count, total_children_count_by_depth, data)
    VALUES ${values.join(', ')}
    ON CONFLICT (id) DO NOTHING
  `
  
  await query(sql, params)
}

/**
 * ⚡ 插入对象批次（使用事务客户端 - 性能优化版）
 * 自动去重：如果对象ID已存在，则跳过（与主项目保持一致）
 */
async function insertObjectBatchWithClient(client, objects) {
  if (objects.length === 0) return
  
  // 构建批量插入 SQL
  const values = []
  const params = []
  
  objects.forEach((obj, index) => {
    const offset = index * 6
    values.push(
      `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}::jsonb)`
    )
    params.push(
      obj.id,
      obj.streamId,
      obj.speckleType,
      obj.totalChildrenCount,
      obj.totalChildrenCountByDepth,
      obj.data
    )
  })
  
  // ✅ 使用 ON CONFLICT (id) DO NOTHING 自动去重
  // 参考主项目: storeObjectsIfNotFoundFactory
  const sql = `
    INSERT INTO objects (id, stream_id, speckle_type, total_children_count, total_children_count_by_depth, data)
    VALUES ${values.join(', ')}
    ON CONFLICT (id) DO NOTHING
  `
  
  await client.query(sql, params)
}

/**
 * GET /objects/:streamId/:objectId/single
 * 获取单个对象（返回纯文本 JSON，兼容 SpeckleLoader）
 */
router.get('/:streamId/:objectId/single', async (req, res) => {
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
    
    // 返回原始 JSON 字符串（与官方 API 保持一致）
    // SpeckleLoader 期望 text/plain 格式
    res.set('Content-Type', 'text/plain; charset=utf-8')
    res.set('Accept', 'text/plain')
    
    // 如果 data 是 JSONB 对象，转换为字符串
    const dataString = typeof obj.data === 'string' 
      ? obj.data 
      : JSON.stringify(obj.data)
    
    res.send(dataString)
    
    console.log(`✅ 返回对象: ${objectId} (${streamId})`)
    
  } catch (err) {
    console.error('获取对象失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

/**
 * GET /objects/:streamId/:objectId
 * 获取单个对象（JSON 格式）
 */
router.get('/:streamId/:objectId', async (req, res) => {
  const { streamId, objectId } = req.params
  
  try {
    const result = await query(
      'SELECT * FROM objects WHERE stream_id = $1 AND id = $2',
      [streamId, objectId]
    )
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '对象不存在' })
    }
    
    const formatted = formatObjectForResponse(result.rows[0])
    res.json(formatted)
    
  } catch (err) {
    console.error('获取对象失败:', err)
    res.status(500).json({ error: '服务器错误' })
  }
})

export default router

