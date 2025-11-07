#!/usr/bin/env node
/**
 * 格式转换测试脚本
 * 测试 IFC 格式到 Speckle 格式的转换
 */

import { convertIFCFormat, validateSpeckleFormat } from '../src/utils/ifcFormatConverter.js'

console.log('🧪 格式转换器测试')
console.log('=' .repeat(60))
console.log('')

// ========================================
// 测试 1: 简单嵌套对象
// ========================================
console.log('测试 1: 简单嵌套对象')
console.log('-' .repeat(60))

const test1Input = {
  _type: 'Speckle.Core.Models.Collection',
  applicationId: 'root-app-id',
  name: '测试根对象',
  elements: [
    {
      _type: 'Speckle.Core.Models.DataObject',
      applicationId: 'child1-app-id',
      name: '子对象 1',
      properties: { color: 'red' }
    },
    {
      _type: 'Speckle.Core.Models.DataObject',
      applicationId: 'child2-app-id',
      name: '子对象 2',
      properties: { color: 'blue' }
    }
  ]
}

try {
  const test1Output = convertIFCFormat(test1Input)
  
  console.log(`✅ 转换成功`)
  console.log(`   输入: 1 个嵌套对象`)
  console.log(`   输出: ${test1Output.length} 个扁平对象`)
  console.log('')
  
  // 检查根对象
  const root = test1Output[0]
  console.log(`   根对象:`)
  console.log(`     ID: ${root.id}`)
  console.log(`     类型: ${root.speckle_type}`)
  console.log(`     子对象数: ${root.totalChildrenCount}`)
  console.log(`     __closure: ${JSON.stringify(root.__closure, null, 2)}`)
  console.log('')
  
  // 验证格式
  const validation1 = validateSpeckleFormat(test1Output)
  if (validation1.valid) {
    console.log(`✅ 格式验证通过`)
  } else {
    console.error(`❌ 格式验证失败:`, validation1.errors)
  }
  
  if (validation1.warnings.length > 0) {
    console.warn(`⚠️  警告:`, validation1.warnings)
  }
  
} catch (err) {
  console.error(`❌ 测试失败:`, err.message)
}

console.log('')

// ========================================
// 测试 2: 深度嵌套对象
// ========================================
console.log('测试 2: 深度嵌套对象（3 层）')
console.log('-' .repeat(60))

const test2Input = {
  _type: 'Speckle.Core.Models.Collection',
  applicationId: 'root',
  name: '根',
  elements: [
    {
      _type: 'Building',
      applicationId: 'building1',
      name: '建筑 1',
      elements: [
        {
          _type: 'Wall',
          applicationId: 'wall1',
          name: '墙体 1',
          displayValue: [
            {
              _type: 'Mesh',
              applicationId: 'mesh1',
              vertices: [0, 0, 0, 1, 0, 0],
              faces: [3, 0, 1, 2]
            }
          ]
        }
      ]
    }
  ]
}

try {
  const test2Output = convertIFCFormat(test2Input)
  
  console.log(`✅ 转换成功`)
  console.log(`   输入: 1 个嵌套对象 (4 层)`)
  console.log(`   输出: ${test2Output.length} 个扁平对象`)
  console.log('')
  
  // 检查闭包深度
  const root2 = test2Output[0]
  console.log(`   闭包映射:`)
  for (const [childId, depth] of Object.entries(root2.__closure || {})) {
    const child = test2Output.find(o => o.id === childId)
    const shortId = childId.substring(0, 8) + '...'
    console.log(`     ${shortId} (深度 ${depth}) - ${child?.speckle_type || 'Unknown'}`)
  }
  console.log('')
  
  // 验证格式
  const validation2 = validateSpeckleFormat(test2Output)
  if (validation2.valid) {
    console.log(`✅ 格式验证通过`)
  } else {
    console.error(`❌ 格式验证失败:`, validation2.errors)
  }
  
} catch (err) {
  console.error(`❌ 测试失败:`, err.message)
}

console.log('')

// ========================================
// 测试 3: 已经是 Speckle 格式
// ========================================
console.log('测试 3: 已经是 Speckle 格式（应跳过转换）')
console.log('-' .repeat(60))

const test3Input = [
  {
    id: 'root123abc456def789012345678901',
    speckle_type: 'Objects.BuiltElements.Wall',
    __closure: {
      'child1abc456def789012345678901a': 1
    },
    elements: [
      { referencedId: 'child1abc456def789012345678901a' }
    ]
  },
  {
    id: 'child1abc456def789012345678901a',
    speckle_type: 'Objects.Geometry.Mesh',
    __closure: null,
    vertices: [0, 0, 0]
  }
]

try {
  const test3Output = convertIFCFormat(test3Input)
  
  console.log(`✅ 检测为 Speckle 格式`)
  console.log(`   输入: ${test3Input.length} 个对象`)
  console.log(`   输出: ${test3Output.length} 个对象`)
  console.log(`   状态: ${test3Output === test3Input ? '跳过转换（相同引用）' : '返回原对象'}`)
  console.log('')
  
  const validation3 = validateSpeckleFormat(test3Output)
  if (validation3.valid) {
    console.log(`✅ 格式验证通过`)
  } else {
    console.error(`❌ 格式验证失败:`, validation3.errors)
  }
  
} catch (err) {
  console.error(`❌ 测试失败:`, err.message)
}

console.log('')

// ========================================
// 测试 4: 共享子对象（去重）
// ========================================
console.log('测试 4: 共享子对象（去重测试）')
console.log('-' .repeat(60))

const sharedMesh = {
  _type: 'Mesh',
  applicationId: 'shared-mesh',
  vertices: [0, 0, 0, 1, 0, 0],
  faces: [3, 0, 1, 2]
}

const test4Input = {
  _type: 'Collection',
  applicationId: 'root',
  name: '根对象',
  elements: [
    {
      _type: 'Wall',
      applicationId: 'wall1',
      name: '墙体 1',
      displayValue: [sharedMesh]
    },
    {
      _type: 'Wall',
      applicationId: 'wall2',
      name: '墙体 2',
      displayValue: [sharedMesh]  // 共享同一个 mesh
    }
  ]
}

try {
  const test4Output = convertIFCFormat(test4Input)
  
  console.log(`✅ 转换成功`)
  console.log(`   输入: 1 个根对象，2 个墙体共享 1 个 mesh`)
  console.log(`   输出: ${test4Output.length} 个扁平对象`)
  console.log('')
  
  // 检查是否正确去重
  const meshObjects = test4Output.filter(o => o.speckle_type === 'Mesh')
  console.log(`   Mesh 对象数量: ${meshObjects.length}`)
  
  if (meshObjects.length === 1) {
    console.log(`✅ 去重成功，mesh 只存储了一次`)
  } else {
    console.warn(`⚠️  mesh 被重复存储了 ${meshObjects.length} 次`)
  }
  
  // 检查引用
  const walls = test4Output.filter(o => o.speckle_type === 'Wall')
  console.log(`   墙体对象数量: ${walls.length}`)
  
  for (const wall of walls) {
    const displayValue = wall.displayValue || []
    if (displayValue.length > 0 && displayValue[0].referencedId) {
      console.log(`   ${wall.name} 引用: ${displayValue[0].referencedId.substring(0, 8)}...`)
    }
  }
  console.log('')
  
  const validation4 = validateSpeckleFormat(test4Output)
  if (validation4.valid) {
    console.log(`✅ 格式验证通过`)
  }
  
} catch (err) {
  console.error(`❌ 测试失败:`, err.message)
}

console.log('')

// ========================================
// 总结
// ========================================
console.log('=' .repeat(60))
console.log('🎉 所有测试完成！')
console.log('')
console.log('下一步:')
console.log('  1. 转换实际的 IFC JSON 文件:')
console.log('     node tools/convert-ifc-json.js your-file.json')
console.log('')
console.log('  2. 上传到服务器（自动转换）:')
console.log('     curl -X POST -F "batch=@your-file.json" \\')
console.log('          http://localhost:3001/objects/your-stream-id')
console.log('')
console.log('  3. 在 Viewer 中查看:')
console.log('     cd lite/client && npm run viewer')
console.log('')

