/**
 * 测试脚本 - 演示完整的工作流程
 * 用于测试与 @speckle/viewer 的集成
 * 
 * 使用方法:
 * node test-speckle-viewer.js
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 配置
const CONFIG = {
  serverUrl: 'http://localhost:3001',
  streamId: '176232913073729797',  // 与 client/public/static/index.ts 中一致
  dataFile: path.join(__dirname, 'sample-data.json')
}

/**
 * 完整的测试流程
 */
async function testFullWorkflow() {
  console.log('🧪 开始测试 Speckle Viewer 集成工作流程...\n')
  
  try {
    // 步骤 1: 检查服务器健康状态
    console.log('1️⃣ 检查服务器健康状态...')
    const healthResponse = await fetch(`${CONFIG.serverUrl}/health`)
    if (!healthResponse.ok) {
      throw new Error('服务器未运行，请先启动服务器')
    }
    const health = await healthResponse.json()
    console.log(`   ✅ 服务器正常: ${health.timestamp}\n`)
    
    // 步骤 2: 读取示例数据
    console.log('2️⃣ 读取示例数据...')
    const objectsData = JSON.parse(fs.readFileSync(CONFIG.dataFile, 'utf-8'))
    console.log(`   📖 读取 ${objectsData.length} 个对象\n`)
    
    // 步骤 3: 创建 Stream（可选，因为上传时会自动创建）
    console.log('3️⃣ 创建 Stream...')
    const createStreamResponse = await fetch(`${CONFIG.serverUrl}/streams`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: CONFIG.streamId,
        name: 'Test Stream for Speckle Viewer',
        description: 'Created by test script',
        isPublic: true
      })
    })
    
    if (createStreamResponse.ok) {
      const stream = await createStreamResponse.json()
      console.log(`   ✅ Stream 已创建: ${stream.name}`)
    } else {
      console.log(`   ⚠️  Stream 创建失败，可能已存在`)
    }
    console.log('')
    
    // 步骤 4: 上传对象
    console.log('4️⃣ 上传对象到 Stream...')
    const FormData = (await import('form-data')).default
    const formData = new FormData()
    
    const jsonBlob = Buffer.from(JSON.stringify(objectsData), 'utf-8')
    formData.append('batch', jsonBlob, {
      filename: 'objects.json',
      contentType: 'application/json'
    })
    
    const uploadUrl = `${CONFIG.serverUrl}/objects/${CONFIG.streamId}`
    const uploadResponse = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
      headers: formData.getHeaders()
    })
    
    if (!uploadResponse.ok) {
      const error = await uploadResponse.text()
      throw new Error(`上传失败: ${error}`)
    }
    
    const uploadResult = await uploadResponse.json()
    console.log(`   ✅ 上传成功: ${uploadResult.objectsProcessed} 个对象`)
    console.log(`   ⏱️  耗时: ${uploadResult.duration}\n`)
    
    // 步骤 5: 创建 Commit
    console.log('5️⃣ 创建 Commit...')
    const rootObjectId = objectsData[0].id
    const commitResponse = await fetch(`${CONFIG.serverUrl}/api/commits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        streamId: CONFIG.streamId,
        objectId: rootObjectId,
        branchName: 'main',
        message: '测试提交 - Speckle Viewer 集成',
        sourceApplication: 'Test Script',
        author: 'test-user'
      })
    })
    
    if (!commitResponse.ok) {
      const error = await commitResponse.text()
      throw new Error(`创建 Commit 失败: ${error}`)
    }
    
    const commit = await commitResponse.json()
    console.log(`   ✅ Commit 已创建: ${commit.id}`)
    console.log(`   📝 消息: ${commit.message}`)
    console.log(`   📦 根对象: ${commit.referencedObject}\n`)
    
    // 步骤 6: 测试 Stream 端点（Speckle Viewer 使用）
    console.log('6️⃣ 测试 Stream 端点（模拟 Speckle Viewer）...')
    const streamResponse = await fetch(`${CONFIG.serverUrl}/streams/${CONFIG.streamId}`)
    
    if (!streamResponse.ok) {
      throw new Error('获取 Stream 失败')
    }
    
    const streamData = await streamResponse.json()
    console.log(`   ✅ Stream 信息:`)
    console.log(`      名称: ${streamData.name}`)
    console.log(`      根对象 URL: ${streamData.objectUrl}`)
    console.log(`      子对象数: ${streamData.commit.totalChildrenCount}\n`)
    
    // 步骤 7: 测试对象加载（模拟 SpeckleLoader）
    console.log('7️⃣ 测试对象加载（模拟 SpeckleLoader）...')
    const objectResponse = await fetch(`${streamData.objectUrl}/single`)
    
    if (!objectResponse.ok) {
      throw new Error('获取根对象失败')
    }
    
    const rootObject = await objectResponse.text()
    const rootObjectData = JSON.parse(rootObject)
    console.log(`   ✅ 根对象加载成功:`)
    console.log(`      ID: ${rootObjectData.id}`)
    console.log(`      类型: ${rootObjectData.speckle_type}`)
    console.log(`      名称: ${rootObjectData.name}`)
    
    if (rootObjectData.__closure) {
      const childCount = Object.keys(rootObjectData.__closure).length
      console.log(`      子对象数: ${childCount}\n`)
    }
    
    // 步骤 8: 测试批量加载子对象
    if (rootObjectData.__closure) {
      console.log('8️⃣ 测试批量加载子对象...')
      const childIds = Object.keys(rootObjectData.__closure)
      
      const batchResponse = await fetch(
        `${CONFIG.serverUrl}/api/getobjects/${CONFIG.streamId}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ objects: JSON.stringify(childIds) })
        }
      )
      
      if (!batchResponse.ok) {
        throw new Error('批量获取子对象失败')
      }
      
      const batchData = await batchResponse.text()
      const lines = batchData.split('\n').filter(line => line.trim())
      console.log(`   ✅ 成功加载 ${lines.length} 个子对象\n`)
    }
    
    // 完成
    console.log('✅ 所有测试通过！\n')
    console.log('📱 现在可以在浏览器中使用 Speckle Viewer 加载：')
    console.log(`   Stream URL: ${CONFIG.serverUrl}/streams/${CONFIG.streamId}`)
    console.log(`\n💡 打开 lite/client/public/viewer.html 并修改 index.ts 中的 URL`)
    console.log(`   将 URL 改为: "${CONFIG.serverUrl}/streams/${CONFIG.streamId}"`)
    console.log('\n🎉 完成！')
    
  } catch (err) {
    console.error('\n❌ 错误:', err.message)
    process.exit(1)
  }
}

// 运行测试
testFullWorkflow()

