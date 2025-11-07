<template>
  <div class="example-page">
    <div class="container">
      <h1>🚀 ObjectLoader 示例</h1>
      <p class="subtitle">简单的对象加载示例</p>
      
      <div class="section">
        <h2>从服务器加载</h2>
        
        <div class="input-group">
          <label>服务器地址:</label>
          <input type="text" v-model="serverUrl">
        </div>
        
        <div class="input-group">
          <label>Stream ID:</label>
          <input type="text" v-model="streamId">
        </div>
        
        <button @click="loadFromServer" :disabled="loading">
          {{ loading ? '加载中...' : '加载对象' }}
        </button>
      </div>
      
      <div v-if="logs.length > 0" class="log">
        <div v-for="(log, index) in logs" :key="index" :class="log.type">
          {{ log.message }}
        </div>
      </div>
      
      <div class="section">
        <h2>代码示例</h2>
        <pre><code>// 使用 Speckle Viewer
import { Viewer, SpeckleLoader } from '@speckle/viewer'

const viewer = new Viewer(container, params)
await viewer.init()

const streamUrl = 'http://localhost:3001/streams/your-stream-id'
const urls = await UrlHelper.getResourceUrls(streamUrl)

for (const url of urls) {
  const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
  await viewer.loadObject(loader, true)
}</code></pre>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const serverUrl = ref('http://localhost:3001')
const streamId = ref('111')
const loading = ref(false)
const logs = ref<Array<{ message: string; type: string }>>([])

const addLog = (message: string, type = 'info') => {
  const timestamp = new Date().toLocaleTimeString()
  logs.value.push({ message: `[${timestamp}] ${message}`, type })
}

const loadFromServer = async () => {
  loading.value = true
  logs.value = []
  
  try {
    addLog(`🔌 连接服务器: ${serverUrl.value}`, 'info')
    addLog(`📦 Stream: ${streamId.value}`, 'info')
    
    const streamUrl = `${serverUrl.value}/streams/${streamId.value}`
    const response = await fetch(streamUrl)
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    
    const data = await response.json()
    addLog(`✅ 找到 ${data.versions?.items?.length || 0} 个版本`, 'success')
    addLog(`✅ 加载成功！`, 'success')
    
  } catch (err: any) {
    addLog(`❌ 错误: ${err.message}`, 'error')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.example-page {
  min-height: 100vh;
  background: #f5f5f5;
  padding: 20px;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  background: white;
  border-radius: 8px;
  padding: 30px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

h1 {
  color: #333;
  margin-bottom: 10px;
}

.subtitle {
  color: #666;
  margin-bottom: 30px;
}

.section {
  margin-bottom: 30px;
}

h2 {
  color: #444;
  margin-bottom: 15px;
  padding-bottom: 10px;
  border-bottom: 2px solid #0066cc;
}

.input-group {
  margin-bottom: 15px;
}

label {
  display: block;
  margin-bottom: 5px;
  color: #555;
  font-weight: 500;
}

input[type="text"] {
  width: 100%;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 14px;
}

button {
  background: #0066cc;
  color: white;
  border: none;
  padding: 12px 24px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
}

button:hover:not(:disabled) {
  background: #0052a3;
}

button:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.log {
  background: #1e1e1e;
  color: #d4d4d4;
  padding: 15px;
  border-radius: 4px;
  font-family: 'Courier New', monospace;
  font-size: 12px;
  max-height: 400px;
  overflow-y: auto;
}

.log .success { color: #4ec9b0; }
.log .error { color: #f48771; }
.log .info { color: #569cd6; }

pre {
  background: #f8f9fa;
  padding: 15px;
  border-radius: 4px;
  border-left: 4px solid #0066cc;
  overflow-x: auto;
}

code {
  font-family: 'Courier New', monospace;
  font-size: 13px;
}
</style>

