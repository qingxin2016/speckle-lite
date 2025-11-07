#!/usr/bin/env node
/**
 * IFC JSON 格式转换工具
 * 
 * 用法:
 *   node convert-ifc-json.js <input.json> [output.json]
 * 
 * 功能:
 *   - 将 speckleifc 输出的 JSON 转换为 Speckle 标准格式
 *   - 自动构建 __closure 映射
 *   - 扁平化嵌套结构
 *   - 生成 MD5 哈希 ID
 *   - 验证输出格式
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 导入转换器
import { convertIFCFormat, validateSpeckleFormat } from '../src/utils/ifcFormatConverter.js'

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2)
  
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp()
    process.exit(0)
  }
  
  const inputFile = args[0]
  const outputFile = args[1] || inputFile.replace('.json', '_converted.json')
  
  console.log('🔄 IFC JSON 格式转换工具')
  console.log('=' .repeat(60))
  console.log(`📥 输入文件: ${inputFile}`)
  console.log(`📤 输出文件: ${outputFile}`)
  console.log('')
  
  try {
    // 检查输入文件
    if (!fs.existsSync(inputFile)) {
      throw new Error(`输入文件不存在: ${inputFile}`)
    }
    
    // 读取文件
    console.log('📖 读取文件...')
    const stats = fs.statSync(inputFile)
    const sizeMB = (stats.size / 1024 / 1024).toFixed(2)
    console.log(`   文件大小: ${sizeMB} MB`)
    
    const startTime = Date.now()
    const content = fs.readFileSync(inputFile, 'utf8')
    const readTime = Date.now() - startTime
    console.log(`   读取耗时: ${readTime} ms`)
    console.log('')
    
    // 解析 JSON
    console.log('🔍 解析 JSON...')
    const parseStart = Date.now()
    const data = JSON.parse(content)
    const parseTime = Date.now() - parseStart
    console.log(`   解析耗时: ${parseTime} ms`)
    console.log('')
    
    // 转换格式
    console.log('🔄 转换格式...')
    const convertStart = Date.now()
    const converted = convertIFCFormat(data)
    const convertTime = Date.now() - convertStart
    console.log(`   转换耗时: ${convertTime} ms`)
    console.log(`   对象数量: ${converted.length}`)
    console.log('')
    
    // 验证格式
    console.log('✅ 验证格式...')
    const validation = validateSpeckleFormat(converted)
    
    if (!validation.valid) {
      console.error('❌ 格式验证失败:')
      validation.errors.forEach(err => console.error(`   - ${err}`))
      process.exit(1)
    }
    
    if (validation.warnings.length > 0) {
      console.warn('⚠️  警告:')
      validation.warnings.forEach(warn => console.warn(`   - ${warn}`))
      console.log('')
    } else {
      console.log('   ✅ 格式验证通过，无警告')
      console.log('')
    }
    
    // 输出统计信息
    printStatistics(converted)
    
    // 写入文件
    console.log('💾 写入文件...')
    const writeStart = Date.now()
    const outputContent = JSON.stringify(converted, null, 2)
    fs.writeFileSync(outputFile, outputContent, 'utf8')
    const writeTime = Date.now() - writeStart
    
    const outputStats = fs.statSync(outputFile)
    const outputSizeMB = (outputStats.size / 1024 / 1024).toFixed(2)
    console.log(`   输出大小: ${outputSizeMB} MB`)
    console.log(`   写入耗时: ${writeTime} ms`)
    console.log('')
    
    // 总结
    const totalTime = Date.now() - startTime
    console.log('=' .repeat(60))
    console.log(`✅ 转换完成！总耗时: ${totalTime} ms`)
    console.log(`📄 输出文件: ${path.resolve(outputFile)}`)
    console.log('')
    console.log('💡 下一步:')
    console.log(`   上传到服务器:`)
    console.log(`   curl -X POST -F "batch=@${path.basename(outputFile)}" \\`)
    console.log(`        http://localhost:3001/objects/your-stream-id`)
    
  } catch (err) {
    console.error('')
    console.error('❌ 错误:', err.message)
    console.error('')
    if (err.stack) {
      console.error('堆栈跟踪:')
      console.error(err.stack)
    }
    process.exit(1)
  }
}

/**
 * 打印帮助信息
 */
function printHelp() {
  console.log(`
🔄 IFC JSON 格式转换工具

用法:
  node convert-ifc-json.js <input.json> [output.json]
  node convert-ifc-json.js --help

参数:
  input.json   - 输入的 IFC JSON 文件（speckleifc 输出）
  output.json  - 输出的 Speckle 标准格式文件（可选，默认添加 _converted 后缀）

示例:
  # 转换单个文件
  node convert-ifc-json.js ifc_export.json
  
  # 指定输出文件名
  node convert-ifc-json.js ifc_export.json speckle_format.json
  
  # 批量转换（使用 shell）
  for f in *.json; do node convert-ifc-json.js "$f"; done

功能:
  ✅ 将 _type 转换为 speckle_type
  ✅ 生成 MD5 哈希 ID
  ✅ 构建 __closure 子对象映射
  ✅ 扁平化嵌套结构
  ✅ 转换直接嵌套为 referencedId 引用
  ✅ 验证输出格式

转换前后对比:
  
  ❌ IFC 格式:
  {
    "_type": "Speckle.Core.Models.Collection",
    "applicationId": "xxx",
    "elements": [...]  // 直接嵌套
  }
  
  ✅ Speckle 标准格式:
  {
    "id": "32位MD5哈希",
    "speckle_type": "Objects.BuiltElements.Wall",
    "__closure": {"child1": 1, "child2": 2},
    "elements": [{"referencedId": "child1"}]
  }

更多信息:
  https://docs.speckle.systems/
`)
}

/**
 * 打印统计信息
 */
function printStatistics(objects) {
  console.log('📊 统计信息:')
  
  // 对象类型统计
  const typeStats = {}
  let totalClosureSize = 0
  let objectsWithClosure = 0
  
  for (const obj of objects) {
    // 统计类型
    const type = obj.speckle_type || obj._type || 'Unknown'
    typeStats[type] = (typeStats[type] || 0) + 1
    
    // 统计闭包
    if (obj.__closure && obj.__closure !== null) {
      const closureSize = Object.keys(obj.__closure).length
      totalClosureSize += closureSize
      if (closureSize > 0) {
        objectsWithClosure++
      }
    }
  }
  
  console.log(`   总对象数: ${objects.length}`)
  console.log(`   包含子对象的对象数: ${objectsWithClosure}`)
  console.log(`   平均每个对象的子对象数: ${(totalClosureSize / Math.max(objectsWithClosure, 1)).toFixed(2)}`)
  console.log('')
  
  console.log('   对象类型分布:')
  const sortedTypes = Object.entries(typeStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)  // 只显示前 10 个
  
  for (const [type, count] of sortedTypes) {
    const shortType = type.split('.').pop() || type
    const percentage = ((count / objects.length) * 100).toFixed(1)
    console.log(`     ${shortType.padEnd(40)} ${count.toString().padStart(6)} (${percentage}%)`)
  }
  
  if (Object.keys(typeStats).length > 10) {
    console.log(`     ... 还有 ${Object.keys(typeStats).length - 10} 种类型`)
  }
  console.log('')
}

// 运行
main().catch(err => {
  console.error('❌ 致命错误:', err)
  process.exit(1)
})

