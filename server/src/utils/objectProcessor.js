/**
 * 对象处理工具
 * 处理 Speckle 对象的生成ID、验证等
 */
import crypto from 'crypto'

/**
 * 为对象生成 MD5 哈希 ID
 * @param {Object} obj - 对象数据
 * @returns {string} 32位 MD5 哈希
 */
export function generateObjectId(obj) {
  if (obj.hash) return obj.hash
  if (obj.id && obj.id.length === 32) return obj.id
  
  // 生成 MD5 哈希
  const objString = JSON.stringify(obj)
  return crypto.createHash('md5').update(objString).digest('hex')
}

/**
 * 验证对象 ID
 * @param {string} id - 对象ID
 * @returns {boolean}
 */
export function validateObjectId(id) {
  return typeof id === 'string' && id.length === 32 && /^[a-f0-9]{32}$/.test(id)
}

/**
 * 估算字符串的 MB 大小
 * @param {string} str - 字符串
 * @returns {number} MB大小
 */
export function estimateSizeMB(str) {
  const bytes = Buffer.byteLength(str, 'utf8')
  return bytes / (1024 * 1024)
}

/**
 * 准备插入数据库的对象
 * @param {string} streamId - 流ID
 * @param {Object} obj - 原始对象
 * @returns {Object} 准备好的对象
 */
export function prepareInsertionObject(streamId, obj) {
  // 🔧 提高单个对象大小限制，与主项目保持一致（默认100MB）
  const MAX_OBJECT_SIZE_MB = parseFloat(process.env.MAX_OBJECT_SIZE_MB || '100')
  
  // 生成或验证 ID
  const id = generateObjectId(obj)
  
  if (!validateObjectId(id)) {
    throw new Error(`无效的对象 ID: ${id}。对象 ID 必须是32位十六进制字符串`)
  }
  
  // 检查对象大小
  const objString = JSON.stringify(obj)
  const sizeMB = estimateSizeMB(objString)
  
  if (sizeMB > MAX_OBJECT_SIZE_MB) {
    throw new Error(
      `对象过大。对象 ID: ${id}。大小: ${sizeMB.toFixed(2)} MB > 限制: ${MAX_OBJECT_SIZE_MB} MB`
    )
  }
  
  // 计算子对象统计
  const totalChildrenCount = obj.__closure ? Object.keys(obj.__closure).length : 0
  const totalChildrenCountByDepth = {}
  
  if (obj.__closure) {
    for (const [childId, depth] of Object.entries(obj.__closure)) {
      const depthStr = depth.toString()
      totalChildrenCountByDepth[depthStr] = 
        (totalChildrenCountByDepth[depthStr] || 0) + 1
    }
  }
  
  return {
    id,
    streamId,
    speckleType: obj.speckle_type || null,
    totalChildrenCount,
    totalChildrenCountByDepth: JSON.stringify(totalChildrenCountByDepth),
    data: objString
  }
}

/**
 * 批量准备对象（按 ID 排序以避免死锁）
 * @param {string} streamId - 流ID
 * @param {Array} objects - 对象数组
 * @returns {Array} 准备好的对象数组
 */
export function prepareBatchObjects(streamId, objects) {
  const prepared = objects.map(obj => prepareInsertionObject(streamId, obj))
  
  // 按 ID 排序以避免数据库死锁
  prepared.sort((a, b) => a.id > b.id ? 1 : -1)
  
  return prepared
}

/**
 * 将对象数组分块
 * @param {Array} array - 数组
 * @param {number} size - 块大小
 * @returns {Array} 分块后的数组
 */
export function chunkArray(array, size = 500) {
  const chunks = []
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size))
  }
  return chunks
}

/**
 * 格式化对象以供返回（移除内部字段）
 * @param {Object} dbObject - 数据库对象
 * @returns {Object} 格式化后的对象
 */
export function formatObjectForResponse(dbObject) {
  const obj = typeof dbObject.data === 'string' 
    ? JSON.parse(dbObject.data) 
    : dbObject.data
  
  return {
    id: dbObject.id,
    speckleType: dbObject.speckle_type,
    totalChildrenCount: dbObject.total_children_count,
    totalChildrenCountByDepth: dbObject.total_children_count_by_depth,
    createdAt: dbObject.created_at,
    data: obj
  }
}

