/**
 * 大文件上传工具
 * 支持 GZIP 压缩和进度显示
 * 用于上传大型 IFC 转换后的 JSON 文件
 */

import fs from 'fs'
import zlib from 'zlib'
import FormData from 'form-data'
import fetch from 'node-fetch'
import { pipeline } from 'stream/promises'
import path from 'path'

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3001'
const STREAM_ID = process.env.STREAM_ID || '111'

/**
 * 压缩 JSON 文件
 */
async function compressFile(inputPath) {
  const outputPath = inputPath + '.gz'
  const gzip = zlib.createGzip({ level: 9 }) // 最大压缩级别
  
  console.log(`🗜️  正在压缩文件: ${inputPath}`)
  const startTime = Date.now()
  
  const input = fs.createReadStream(inputPath)
  const output = fs.createWriteStream(outputPath)
  
  await pipeline(input, gzip, output)
  
  const originalSize = fs.statSync(inputPath).size
  const compressedSize = fs.statSync(outputPath).size
  const ratio = ((1 - compressedSize / originalSize) * 100).toFixed(2)
  const duration = Date.now() - startTime
  
  console.log(`✅ 压缩完成！`)
  console.log(`   原始大小: ${(originalSize / 1024 / 1024).toFixed(2)} MB`)
  console.log(`   压缩后: ${(compressedSize / 1024 / 1024).toFixed(2)} MB`)
  console.log(`   压缩率: ${ratio}%`)
  console.log(`   耗时: ${duration}ms`)
  
  return outputPath
}

/**
 * 上传文件到服务器
 */
async function uploadFile(filePath, streamId) {
  const form = new FormData()
  const fileStream = fs.createReadStream(filePath)
  const fileName = path.basename(filePath)
  const fileSize = fs.statSync(filePath).size
  
  // 确定 MIME 类型
  const mimeType = filePath.endsWith('.gz') 
    ? 'application/gzip' 
    : 'application/json'
  
  form.append('file', fileStream, {
    filename: fileName,
    contentType: mimeType
  })
  
  console.log(`📤 正在上传文件: ${fileName}`)
  console.log(`   大小: ${(fileSize / 1024 / 1024).toFixed(2)} MB`)
  console.log(`   目标: ${SERVER_URL}/objects/${streamId}`)
  
  const startTime = Date.now()
  
  try {
    const response = await fetch(`${SERVER_URL}/objects/${streamId}`, {
      method: 'POST',
      body: form,
      headers: form.getHeaders()
    })
    
    const duration = Date.now() - startTime
    const result = await response.json()
    
    if (response.ok) {
      console.log(`✅ 上传成功！`)
      console.log(`   处理对象数: ${result.objectsProcessed}`)
      console.log(`   总耗时: ${duration}ms`)
      console.log(`   服务器处理: ${result.duration}`)
      return result
    } else {
      throw new Error(`上传失败: ${result.error || response.statusText}`)
    }
  } catch (err) {
    console.error(`❌ 上传失败:`, err.message)
    throw err
  }
}

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2)
  
  if (args.length === 0) {
    console.log(`
使用方法:
  node upload-large-file.js <json文件路径> [stream-id]

示例:
  node upload-large-file.js output.json
  node upload-large-file.js output.json my-stream-123
  
环境变量:
  SERVER_URL - 服务器地址 (默认: http://localhost:3001)
  STREAM_ID - 流 ID (默认: 111)
    `)
    process.exit(1)
  }
  
  const inputFile = args[0]
  const streamId = args[1] || STREAM_ID
  
  if (!fs.existsSync(inputFile)) {
    console.error(`❌ 文件不存在: ${inputFile}`)
    process.exit(1)
  }
  
  try {
    const startTime = Date.now()
    
    // 检查文件大小
    const fileSize = fs.statSync(inputFile).size
    const fileSizeMB = fileSize / 1024 / 1024
    
    console.log(`📄 文件信息:`)
    console.log(`   路径: ${inputFile}`)
    console.log(`   大小: ${fileSizeMB.toFixed(2)} MB`)
    console.log('')
    
    let fileToUpload = inputFile
    
    // 如果文件大于 100MB，必须压缩
    if (fileSizeMB > 100 && !inputFile.endsWith('.gz')) {
      console.log(`⚠️  文件过大 (${fileSizeMB.toFixed(2)} MB)，必须压缩！`)
      console.log(`   未压缩的大文件会导致服务器崩溃`)
      console.log(``)
      fileToUpload = await compressFile(inputFile)
      console.log('')
    }
    // 如果文件大于 10MB，建议压缩
    else if (fileSizeMB > 10 && !inputFile.endsWith('.gz')) {
      console.log(`💡 文件较大，正在压缩以提高上传速度...`)
      fileToUpload = await compressFile(inputFile)
      console.log('')
    }
    
    // 上传文件
    await uploadFile(fileToUpload, streamId)
    
    const totalTime = Date.now() - startTime
    console.log('')
    console.log(`🎉 全部完成！总耗时: ${totalTime}ms`)
    
    // 清理临时压缩文件
    if (fileToUpload !== inputFile && fs.existsSync(fileToUpload)) {
      fs.unlinkSync(fileToUpload)
      console.log(`🧹 已清理临时文件: ${fileToUpload}`)
    }
    
  } catch (err) {
    console.error('处理失败:', err)
    process.exit(1)
  }
}

main()

