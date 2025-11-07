/**
 * 上传示例 - 演示如何上传对象到 Speckle Server Lite
 * 
 * 使用方法:
 * node upload-example.js
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 配置
const CONFIG = {
  serverUrl: 'http://localhost:3000',
  streamId: 'test-stream',
  dataFile: path.join(__dirname, 'sample-data.json')
}

/**
 * 上传对象到服务器
 */
async function uploadObjects() {
  console.log('🚀 开始上传示例数据...\n')
  
  // 读取示例数据
  console.log(`📖 读取文件: ${CONFIG.dataFile}`)
  const objectsData = JSON.parse(fs.readFileSync(CONFIG.dataFile, 'utf-8'))
  console.log(`   找到 ${objectsData.length} 个对象\n`)
  
  // 创建 FormData
  const FormData = (await import('form-data')).default
  const formData = new FormData()
  
  // 添加 JSON 数据
  const jsonBlob = Buffer.from(JSON.stringify(objectsData), 'utf-8')
  formData.append('batch', jsonBlob, {
    filename: 'objects.json',
    contentType: 'application/json'
  })
  
  // 发送请求
  const url = `${CONFIG.serverUrl}/objects/${CONFIG.streamId}`
  console.log(`📤 上传到: ${url}`)
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      headers: formData.getHeaders()
    })
    
    if (!response.ok) {
      const error = await response.text()
      throw new Error(`上传失败 (${response.status}): ${error}`)
    }
    
    const result = await response.json()
    console.log('✅ 上传成功!\n')
    console.log('结果:', result)
    
    // 获取根对象验证
    console.log('\n📥 验证：获取根对象...')
    const rootId = objectsData[0].id
    const getUrl = `${CONFIG.serverUrl}/objects/${CONFIG.streamId}/${rootId}`
    
    const getResponse = await fetch(getUrl)
    if (getResponse.ok) {
      const rootObj = await getResponse.json()
      console.log(`✅ 根对象验证成功: ${rootObj.data.name}`)
      console.log(`   子对象数量: ${rootObj.totalChildrenCount}`)
    }
    
    // 创建 Commit
    console.log('\n📝 创建 Commit...')
    const commitUrl = `${CONFIG.serverUrl}/api/commits`
    const commitResponse = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        streamId: CONFIG.streamId,
        objectId: rootId,
        branchName: 'main',
        message: '上传示例 IFC 数据',
        sourceApplication: 'Upload Example Script',
        author: 'demo-user'
      })
    })
    
    if (commitResponse.ok) {
      const commit = await commitResponse.json()
      console.log(`✅ Commit 创建成功: ${commit.id}`)
      console.log(`   消息: ${commit.message}`)
      console.log(`   分支: ${commit.branchName}`)
    }
    
    console.log('\n🎉 所有操作完成!')
    console.log('\n💡 提示:')
    console.log(`   - 在浏览器中打开 ../client/example.html 查看加载示例`)
    console.log(`   - Stream ID: ${CONFIG.streamId}`)
    console.log(`   - Root Object ID: ${rootId}`)
    
  } catch (err) {
    console.error('❌ 错误:', err.message)
    process.exit(1)
  }
}

// 运行
uploadObjects()

