/**
 * IFC JSON 格式转换器
 * 将 speckleifc 输出的格式转换为符合 Speckle 官方规范的格式
 * 
 * 主要转换：
 * 1. _type → speckle_type
 * 2. applicationId → id (生成 MD5 哈希)
 * 3. 构建 __closure 映射
 * 4. 扁平化嵌套结构
 * 5. 转换直接嵌套为 referencedId 引用
 */
import crypto from 'crypto'

/**
 * 生成对象的 MD5 哈希 ID
 * @param {Object} obj - 对象数据
 * @returns {string} 32位 MD5 哈希
 */
function generateSpeckleId(obj) {
  // 移除会变化的字段
  const { id, applicationId, ...dataForHash } = obj
  const objString = JSON.stringify(dataForHash)
  return crypto.createHash('md5').update(objString).digest('hex')
}

/**
 * 转换单个对象的字段
 * @param {Object} obj - 原始对象
 * @param {string|null} parentId - 父对象 ID（用于 __closure）
 * @param {number} depth - 深度
 * @returns {Object} 转换后的对象
 */
function convertObjectFields(obj, parentId = null, depth = 0) {
  if (!obj || typeof obj !== 'object') {
    return obj
  }

  const converted = {}

  // 1. 转换 _type 为 speckle_type
  if (obj._type) {
    converted.speckle_type = obj._type
  }

  // 2. 保留或生成 ID
  if (obj.id) {
    converted.id = obj.id
  } else if (obj.applicationId) {
    // 暂时使用 applicationId，稍后会生成 MD5
    converted.id = obj.applicationId
  }

  // 3. 复制其他字段
  for (const key of Object.keys(obj)) {
    if (key === '_type' || key === 'applicationId') {
      continue
    }
    
    if (key === 'elements' || key === '@elements') {
      // 暂时保留，稍后处理
      converted.elements = obj[key]
    } else if (key === 'displayValue') {
      converted.displayValue = obj[key]
    } else if (key === 'renderMaterialProxies') {
      // 保留材质代理信息
      converted.renderMaterialProxies = obj[key]
    } else if (key === 'renderMaterial' && obj[key] && typeof obj[key] === 'object') {
      // ⭐ 递归转换嵌套的 renderMaterial 对象
      converted.renderMaterial = convertObjectFields(obj[key])
    } else {
      converted[key] = obj[key]
    }
  }

  return converted
}

/**
 * 扁平化嵌套结构并构建 __closure
 * @param {Object} root - 根对象
 * @returns {Array} 扁平化的对象数组
 */
function flattenAndBuildClosure(root) {
  const objectMap = new Map() // id -> object
  const processedObjects = new Map() // 临时 ID -> 最终 ID (用于去重)
  
  /**
   * 第一遍：扁平化并生成 ID
   * @param {Object} obj - 当前对象
   * @param {number} depth - 深度
   * @returns {string} 对象 ID
   */
  function flattenObject(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return null
    }

    // 转换字段
    const converted = convertObjectFields(obj)
    
    // 生成临时 ID 用于去重检查
    const tempId = converted.id || generateSpeckleId(converted)
    
    // 如果已经处理过这个对象（通过内容判断），返回已有 ID
    const contentHash = generateSpeckleId(converted)
    if (processedObjects.has(contentHash)) {
      return processedObjects.get(contentHash)
    }

    // 处理子元素
    const children = converted.elements || converted['@elements'] || []
    const childReferences = []

    if (Array.isArray(children) && children.length > 0) {
      for (const child of children) {
        // 如果子对象已经是引用
        if (child.referencedId) {
          childReferences.push(child)
          continue
        }

        // 递归处理嵌套的子对象
        const childId = flattenObject(child, depth + 1)
        if (childId) {
          childReferences.push({ referencedId: childId })
        }
      }
    }

    // 处理 displayValue
    const displayValues = converted.displayValue || []
    const displayValueReferences = []

    if (Array.isArray(displayValues) && displayValues.length > 0) {
      for (const dv of displayValues) {
        if (!dv) continue

        // 如果已经是引用
        if (dv.referencedId) {
          displayValueReferences.push(dv)
          continue
        }

        // 处理嵌套的 displayValue
        const dvId = flattenObject(dv, depth + 1)
        if (dvId) {
          displayValueReferences.push({ referencedId: dvId })
        }
      }
    }

    // 处理 renderMaterialProxies（只在根对象处理）
    const materialProxies = converted.renderMaterialProxies || []
    const materialProxyReferences = []
    
    if (Array.isArray(materialProxies) && materialProxies.length > 0) {
      for (const proxy of materialProxies) {
        if (!proxy) continue
        
        // 如果已经是引用
        if (proxy.referencedId) {
          materialProxyReferences.push(proxy)
          continue
        }
        
        // 处理 RenderMaterial (proxy.value)
        if (proxy.value && typeof proxy.value === 'object') {
          const materialId = flattenObject(proxy.value, depth + 1)
          if (materialId) {
            // 更新 proxy.value 为引用
            proxy.value = { referencedId: materialId }
          }
        }
        
        // 处理整个 proxy 对象
        const proxyId = flattenObject(proxy, depth + 1)
        if (proxyId) {
          materialProxyReferences.push({ referencedId: proxyId })
        }
      }
    }

    // 更新对象的 elements、displayValue 和 renderMaterialProxies 为引用
    if (childReferences.length > 0) {
      converted.elements = childReferences
    } else {
      delete converted.elements
      delete converted['@elements']
    }

    if (displayValueReferences.length > 0) {
      converted.displayValue = displayValueReferences
    } else if (displayValues.length === 0) {
      delete converted.displayValue
    }
    
    if (materialProxyReferences.length > 0) {
      converted.renderMaterialProxies = materialProxyReferences
    } else {
      delete converted.renderMaterialProxies
    }

    // 生成最终的 MD5 ID
    const finalId = generateSpeckleId(converted)
    converted.id = finalId

    // 存储对象
    processedObjects.set(contentHash, finalId)
    objectMap.set(finalId, converted)

    return finalId
  }

  /**
   * 第二遍：构建 __closure
   * @param {string} objectId - 对象 ID
   * @param {Set} visited - 已访问的对象 ID
   * @returns {Map} 子对象映射 (id -> depth)
   */
  function buildClosure(objectId, visited = new Set()) {
    if (visited.has(objectId)) {
      return new Map()
    }
    visited.add(objectId)

    const obj = objectMap.get(objectId)
    if (!obj) {
      return new Map()
    }

    const closure = new Map()

    // 收集直接子对象
    const directChildren = []
    
    if (obj.elements && Array.isArray(obj.elements)) {
      for (const elem of obj.elements) {
        if (elem.referencedId) {
          directChildren.push(elem.referencedId)
        }
      }
    }
    
    if (obj.displayValue && Array.isArray(obj.displayValue)) {
      for (const dv of obj.displayValue) {
        if (dv.referencedId) {
          directChildren.push(dv.referencedId)
        }
      }
    }
    
    if (obj.renderMaterialProxies && Array.isArray(obj.renderMaterialProxies)) {
      for (const proxy of obj.renderMaterialProxies) {
        if (proxy.referencedId) {
          directChildren.push(proxy.referencedId)
        }
      }
    }

    // 添加直接子对象到闭包（深度 1）
    for (const childId of directChildren) {
      closure.set(childId, 1)
      
      // 递归获取子对象的闭包
      const childClosure = buildClosure(childId, new Set(visited))
      for (const [grandChildId, grandChildDepth] of childClosure) {
        // 更新深度（子对象的子对象深度 +1）
        const newDepth = grandChildDepth + 1
        if (!closure.has(grandChildId) || closure.get(grandChildId) > newDepth) {
          closure.set(grandChildId, newDepth)
        }
      }
    }

    return closure
  }

  // 第一遍：扁平化
  const rootId = flattenObject(root, 0)
  
  // 第二遍：为所有对象构建 __closure
  for (const [objectId, obj] of objectMap) {
    const closure = buildClosure(objectId)
    
    if (closure.size > 0) {
      const closureObject = {}
      for (const [childId, depth] of closure) {
        closureObject[childId] = depth
      }
      obj.__closure = closureObject
      obj.totalChildrenCount = closure.size
    } else {
      obj.__closure = null
      obj.totalChildrenCount = 0
    }
  }

  // 转换为数组（根对象在前）
  const flatObjects = []
  if (rootId && objectMap.has(rootId)) {
    flatObjects.push(objectMap.get(rootId))
    objectMap.delete(rootId)
  }
  
  for (const obj of objectMap.values()) {
    flatObjects.push(obj)
  }

  return flatObjects
}

/**
 * 转换 IFC JSON 格式为 Speckle 标准格式
 * @param {Object|Array} ifcJson - IFC 转换器输出的 JSON
 * @returns {Array} Speckle 标准格式的对象数组
 */
export function convertIFCFormat(ifcJson) {
  if (!ifcJson) {
    throw new Error('输入数据不能为空')
  }

  // 如果已经是 Speckle 格式（有 speckle_type 和 __closure），直接返回
  if (Array.isArray(ifcJson)) {
    const firstObj = ifcJson[0]
    if (firstObj && firstObj.speckle_type && ('__closure' in firstObj)) {
      console.log('✅ 检测到标准 Speckle 格式，跳过转换')
      return ifcJson
    }
  } else if (ifcJson.speckle_type && ('__closure' in ifcJson)) {
    console.log('✅ 检测到标准 Speckle 格式，跳过转换')
    return [ifcJson]
  }

  console.log('🔄 检测到 IFC 格式，开始转换...')

  // 处理单个对象或数组
  let root = ifcJson
  if (Array.isArray(ifcJson)) {
    // 如果是数组，包装成根对象
    root = {
      _type: 'Objects.BuiltElements.Revit.RevitInstance',
      name: 'IFC Import Root',
      elements: ifcJson
    }
  }

  // 扁平化并构建闭包
  const flatObjects = flattenAndBuildClosure(root)

  console.log(`✅ 转换完成: ${flatObjects.length} 个对象`)
  console.log(`   - 根对象 ID: ${flatObjects[0]?.id}`)
  console.log(`   - 总子对象数: ${flatObjects[0]?.totalChildrenCount || 0}`)

  return flatObjects
}

/**
 * 验证 Speckle 格式
 * @param {Array} objects - 对象数组
 * @returns {Object} 验证结果
 */
export function validateSpeckleFormat(objects) {
  if (!Array.isArray(objects)) {
    return {
      valid: false,
      errors: ['数据必须是数组']
    }
  }

  if (objects.length === 0) {
    return {
      valid: false,
      errors: ['对象数组不能为空']
    }
  }

  const errors = []
  const warnings = []

  for (let i = 0; i < objects.length; i++) {
    const obj = objects[i]

    // 检查必需字段
    if (!obj.id) {
      errors.push(`对象 ${i} 缺少 id 字段`)
    } else if (!/^[a-f0-9]{32}$/.test(obj.id)) {
      warnings.push(`对象 ${i} 的 id 不是标准的 32 位 MD5 哈希: ${obj.id}`)
    }

    if (!obj.speckle_type && !obj._type) {
      warnings.push(`对象 ${i} 缺少 speckle_type 或 _type 字段`)
    }

    // 检查 __closure
    if (!('__closure' in obj)) {
      warnings.push(`对象 ${i} 缺少 __closure 字段（可能导致流式加载问题）`)
    }

    // 检查引用完整性
    if (obj.elements && Array.isArray(obj.elements)) {
      for (const elem of obj.elements) {
        if (elem.referencedId) {
          // 确保引用的对象存在
          const referenced = objects.find(o => o.id === elem.referencedId)
          if (!referenced) {
            errors.push(`对象 ${obj.id} 引用了不存在的对象: ${elem.referencedId}`)
          }
        } else if (typeof elem === 'object' && !elem.speckle_type) {
          warnings.push(`对象 ${obj.id} 的 elements 包含直接嵌套对象（应使用 referencedId）`)
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  }
}

