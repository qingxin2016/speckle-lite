<template>
  <div class="upload-page">
    <div class="container">
      <div class="header">
        <h1>📦 上传文件</h1>
        <p>上传 IFC 或 JSON 文件到服务器</p>
      </div>
      
      <div class="server-status">
        <span class="status-dot" :class="{ online: serverOnline }"></span>
        <span>{{ serverOnline ? 'Node.js服务器在线' : 'Node.js服务器离线' }}</span>
      </div>
      
      <div class="server-status" v-if="uploadMode === 'direct'">
        <span class="status-dot" :class="{ online: pythonServerOnline }"></span>
        <span>{{ pythonServerOnline ? 'Python转换服务在线' : 'Python转换服务离线' }}</span>
      </div>
      
      <div class="input-group">
        <label>📤 上传模式</label>
        <div class="radio-group">
          <label class="radio-label">
            <input type="radio" value="json" v-model="uploadMode">
            <span>上传JSON文件（已转换）</span>
          </label>
          <label class="radio-label">
            <input type="radio" value="direct" v-model="uploadMode">
            <span>直接上传IFC（边转换边上传）⭐推荐</span>
          </label>
        </div>
      </div>
      
      <div class="input-group">
        <label>🌐 Node.js服务器地址</label>
        <input type="text" v-model="serverUrl" placeholder="http://localhost:3001">
      </div>
      
      <div class="input-group" v-if="uploadMode === 'direct'">
        <label>🐍 Python转换服务地址</label>
        <input type="text" v-model="pythonServerUrl" placeholder="http://localhost:5000">
      </div>
      
      <div class="input-group">
        <label>📁 Stream ID</label>
        <input type="text" v-model="streamId" placeholder="例如: ifc-building-project">
      </div>
      
      <div 
        class="upload-area" 
        :class="{ dragover: isDragging }"
        @click="fileInput?.click()"
        @dragover.prevent="isDragging = true"
        @dragleave="isDragging = false"
        @drop.prevent="handleDrop"
      >
        <div class="upload-icon">{{ uploadMode === 'direct' ? '🏗️' : '📄' }}</div>
        <div class="upload-text">点击或拖拽上传文件</div>
        <div class="upload-hint">
          {{ uploadMode === 'direct' ? '支持 .ifc 文件' : '支持 .json 或 .json.gz 文件' }}
        </div>
        <input 
          ref="fileInput"
          type="file" 
          :accept="uploadMode === 'direct' ? '.ifc' : '.json,.gz,.json.gz'" 
          @change="handleFileSelect"
          style="display: none"
        >
      </div>
      
      <div v-if="selectedFile" class="file-info">
        <div class="file-name">📄 {{ selectedFile.name }}</div>
        <div class="file-size">大小: {{ (selectedFile.size / 1024 / 1024).toFixed(2) }} MB</div>
        <div v-if="selectedFile.size > 100 * 1024 * 1024 && !selectedFile.name.endsWith('.gz')" class="file-warning">
          ⚠️ 文件较大，建议压缩后上传（.gz 格式）
        </div>
        <div v-if="selectedFile.name.endsWith('.gz')" class="file-compressed">
          ✅ GZIP 压缩文件，服务器会自动解压
        </div>
      </div>
      
      <button 
        class="btn btn-primary" 
        :disabled="!selectedFile || uploading"
        @click="handleUpload"
      >
        {{ uploading ? '⏳ 上传中...' : '🚀 上传并查看' }}
      </button>
      
      <button class="btn btn-secondary" @click="router.push('/viewer')">
        🎨 直接打开 Viewer
      </button>
      
      <div v-if="uploading" class="progress">
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progress + '%' }"></div>
        </div>
        <div class="progress-text">{{ progressText }}</div>
      </div>
      
      <div v-if="logs.length > 0" class="log">
        <div v-for="(log, index) in logs" :key="index" :class="log.type">
          {{ log.message }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const serverUrl = ref('http://localhost:3001')
const pythonServerUrl = ref('http://localhost:5000')
const streamId = ref('')
const uploadMode = ref<'json' | 'direct'>('direct')  // 默认使用直接上传
const selectedFile = ref<File | null>(null)
const fileInput = ref<HTMLInputElement>()
const isDragging = ref(false)
const uploading = ref(false)
const progress = ref(0)
const progressText = ref('')
const logs = ref<Array<{ message: string; type: string }>>([])
const serverOnline = ref(false)
const pythonServerOnline = ref(false)

let healthCheckInterval: number
let eventSource: EventSource | null = null

const addLog = (message: string, type = 'info') => {
  const timestamp = new Date().toLocaleTimeString()
  logs.value.push({ message: `[${timestamp}] ${message}`, type })
}

const checkServerStatus = async () => {
  try {
    const response = await fetch(`${serverUrl.value}/health`)
    serverOnline.value = response.ok
  } catch {
    serverOnline.value = false
  }
  
  // 检查Python服务器（如果是直接上传模式）
  if (uploadMode.value === 'direct') {
    try {
      const response = await fetch(`${pythonServerUrl.value}/`)
      pythonServerOnline.value = response.ok
    } catch {
      pythonServerOnline.value = false
    }
  }
}

// 监听上传模式变化，检查服务器状态
watch(uploadMode, () => {
  checkServerStatus()
})

const handleFileSelect = (e: Event) => {
  const target = e.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    const file = target.files[0]
    selectedFile.value = file
    if (!streamId.value) {
      const baseName = file.name.replace('.json', '').replace('.ifc', '').replace(/_converted$/, '')
      streamId.value = `${baseName}-${Date.now()}`.substring(0, 50)
    }
    addLog(`✅ 文件已选择: ${file.name}`, 'success')
  }
}

const handleDrop = (e: DragEvent) => {
  isDragging.value = false
  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    const file = files[0]
    selectedFile.value = file
    if (!streamId.value) {
      const baseName = file.name.replace('.json', '').replace('.ifc', '').replace(/_converted$/, '')
      streamId.value = `${baseName}-${Date.now()}`.substring(0, 50)
    }
    addLog(`✅ 文件已选择: ${file.name}`, 'success')
  }
}

const handleUpload = async () => {
  if (!selectedFile.value || !streamId.value.trim()) {
    alert('请选择文件并填写 Stream ID')
    return
  }
  
  if (uploadMode.value === 'direct') {
    await handleDirectUpload()
  } else {
    await handleJsonUpload()
  }
}

// 直接上传IFC文件（使用Python转换服务）
const handleDirectUpload = async () => {
  uploading.value = true
  logs.value = []
  progress.value = 0
  
  try {
    addLog(`🚀 直接上传IFC文件...`, 'info')
    addLog(`   Python服务: ${pythonServerUrl.value}`, 'info')
    addLog(`   Node.js服务: ${serverUrl.value}`, 'info')
    
    const formData = new FormData()
    formData.append('file', selectedFile.value!)
    formData.append('server_url', serverUrl.value)
    formData.append('stream_id', streamId.value)
    
    // 发送上传请求
    const response = await fetch(`${pythonServerUrl.value}/upload-direct`, {
      method: 'POST',
      body: formData
    })
    
    if (!response.ok) {
      throw new Error(`上传失败: ${response.statusText}`)
    }
    
    const result = await response.json()
    
    if (!result.success) {
      throw new Error(result.error || '上传失败')
    }
    
    const jobId = result.job_id
    addLog(`✅ 上传成功，任务ID: ${jobId}`, 'success')
    addLog(`📡 连接进度流...`, 'info')
    
    // 使用SSE监听进度
    eventSource = new EventSource(`${pythonServerUrl.value}/progress/${jobId}`)
    
    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        
        if (data.error) {
          addLog(`❌ ${data.error}`, 'error')
          eventSource?.close()
          uploading.value = false
          return
        }
        
        // 更新进度
        progress.value = data.progress || 0
        progressText.value = data.message || '处理中...'
        
        if (data.message) {
          addLog(data.message, 'info')
        }
        
        // 任务完成
        if (data.done) {
          eventSource?.close()
          
          if (data.success) {
            const result = data.result || {}
            addLog(`✅ 转换和上传完成！`, 'success')
            addLog(`   对象总数: ${result.object_count}`, 'success')
            addLog(`   根对象ID: ${result.root_id}`, 'success')
            addLog(`   耗时: ${result.duration_seconds?.toFixed(2)}秒`, 'success')
            
            // 创建Commit
            createCommit(result.root_id)
          } else {
            addLog(`❌ 失败: ${data.error}`, 'error')
            uploading.value = false
          }
        }
      } catch (err: any) {
        console.error('解析进度数据失败:', err)
      }
    }
    
    eventSource.onerror = () => {
      addLog(`❌ 进度连接断开`, 'error')
      eventSource?.close()
      uploading.value = false
    }
    
  } catch (err: any) {
    addLog(`❌ 错误: ${err.message}`, 'error')
    uploading.value = false
  }
}

// 上传JSON文件（原有方式）
const handleJsonUpload = async () => {
  uploading.value = true
  logs.value = []
  progress.value = 0
  
  try {
    addLog(`🚀 开始上传到: ${serverUrl.value}/objects/${streamId.value}`, 'info')
    
    const formData = new FormData()
    formData.append('batch', selectedFile.value!)
    
    const startTime = Date.now()
    
    const xhr = new XMLHttpRequest()
    
    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        progress.value = Math.round((e.loaded / e.total) * 100)
        progressText.value = `上传中: ${progress.value}%`
      }
    })
    
    xhr.addEventListener('load', async () => {
      if (xhr.status === 201 || xhr.status === 200) {
        const duration = ((Date.now() - startTime) / 1000).toFixed(2)
        addLog(`✅ 上传成功！耗时 ${duration} 秒`, 'success')
        
        const response = JSON.parse(xhr.responseText)
        addLog(`📦 处理了 ${response.objectsProcessed || 0} 个对象`, 'success')
        
        // 创建Commit
        await createCommit()
      } else {
        addLog(`❌ 上传失败: ${xhr.status} ${xhr.statusText}`, 'error')
        progressText.value = '❌ 上传失败'
        uploading.value = false
      }
    })
    
    xhr.addEventListener('error', () => {
      addLog(`❌ 上传失败: 网络错误`, 'error')
      progressText.value = '❌ 上传失败'
      uploading.value = false
    })
    
    xhr.open('POST', `${serverUrl.value}/objects/${streamId.value}`)
    xhr.send(formData)
    
  } catch (err: any) {
    addLog(`❌ 错误: ${err.message}`, 'error')
    uploading.value = false
  }
}

// 创建Commit
const createCommit = async (rootObjectId?: string) => {
  try {
    addLog(`🔄 创建 Commit...`, 'info')
    
    const commitResponse = await fetch(`${serverUrl.value}/api/commits/${streamId.value}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Upload from ${selectedFile.value!.name}`,
        author: 'Web Upload',
        sourceApplication: uploadMode.value === 'direct' ? 'IFC Direct Upload' : 'JSON Upload',
        ...(rootObjectId && { objectId: rootObjectId })
      })
    })
    
    if (commitResponse.ok) {
      const commitData = await commitResponse.json()
      addLog(`✅ Commit 创建成功: ${commitData.commitId}`, 'success')
      
      progressText.value = '✅ 上传完成！2 秒后跳转到 Viewer...'
      
      setTimeout(() => {
        router.push(`/viewer?stream=${streamId.value}&server=${encodeURIComponent(serverUrl.value)}`)
      }, 2000)
    } else {
      throw new Error('Commit 创建失败')
    }
  } catch (err: any) {
    addLog(`⚠️  Commit 创建失败: ${err.message}`, 'error')
    progressText.value = '⚠️  上传成功但 Commit 创建失败'
  } finally {
    uploading.value = false
  }
}

onMounted(() => {
  checkServerStatus()
  healthCheckInterval = window.setInterval(checkServerStatus, 5000)
  addLog('📤 上传页面已就绪', 'success')
})

onUnmounted(() => {
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval)
  }
  if (eventSource) {
    eventSource.close()
  }
})
</script>

<style scoped>
.upload-page {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 15px;
}

.container {
  max-width: 580px;
  width: 100%;
  background: white;
  border-radius: 16px;
  padding: 28px 32px;
  box-shadow: 0 20px 60px rgba(0,0,0,0.3);
}

.header {
  text-align: center;
  margin-bottom: 20px;
}

.header h1 {
  color: #333;
  font-size: 28px;
  margin-bottom: 6px;
}

.header p {
  color: #666;
  font-size: 14px;
}

.server-status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 8px 12px;
  background: #f8f9ff;
  border-radius: 6px;
  font-size: 13px;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ccc;
}

.status-dot.online {
  background: #4ec9b0;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.input-group {
  margin-bottom: 14px;
}

label {
  display: block;
  margin-bottom: 6px;
  color: #555;
  font-weight: 500;
  font-size: 13px;
}

.radio-group {
  display: flex;
  gap: 16px;
  margin-top: 6px;
}

.radio-label {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-weight: normal;
  margin-bottom: 0;
  font-size: 13px;
}

.radio-label input[type="radio"] {
  cursor: pointer;
  width: 16px;
  height: 16px;
}

.radio-label span {
  user-select: none;
}

input[type="text"] {
  width: 100%;
  padding: 10px 12px;
  border: 2px solid #e0e0e0;
  border-radius: 6px;
  font-size: 14px;
  transition: border-color 0.2s;
}

input[type="text"]:focus {
  outline: none;
  border-color: #667eea;
}

.upload-area {
  border: 2px dashed #667eea;
  border-radius: 10px;
  padding: 30px 20px;
  text-align: center;
  background: #f8f9ff;
  cursor: pointer;
  transition: all 0.3s;
  margin-bottom: 14px;
}

.upload-area:hover {
  border-color: #764ba2;
  background: #f0f2ff;
}

.upload-area.dragover {
  border-color: #764ba2;
  background: #e8ebff;
  transform: scale(1.02);
}

.upload-icon {
  font-size: 64px;
  margin-bottom: 20px;
}

.upload-text {
  color: #667eea;
  font-size: 18px;
  font-weight: 500;
  margin-bottom: 10px;
}

.upload-hint {
  color: #999;
  font-size: 14px;
}

.file-info {
  background: #f8f9ff;
  padding: 15px;
  border-radius: 8px;
  margin-bottom: 20px;
}

.file-name {
  color: #333;
  font-weight: 500;
  margin-bottom: 5px;
}

.file-size {
  color: #666;
  font-size: 14px;
}

.file-warning {
  color: #ff9800;
  font-size: 13px;
  margin-top: 8px;
  padding: 8px;
  background: #fff3e0;
  border-left: 3px solid #ff9800;
  border-radius: 4px;
}

.file-compressed {
  color: #4caf50;
  font-size: 13px;
  margin-top: 8px;
  padding: 8px;
  background: #e8f5e9;
  border-left: 3px solid #4caf50;
  border-radius: 4px;
}

.btn {
  width: 100%;
  padding: 14px;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
  margin-top: 10px;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 10px 30px rgba(102, 126, 234, 0.4);
}

.btn-primary:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.btn-secondary {
  background: white;
  color: #667eea;
  border: 2px solid #667eea;
}

.btn-secondary:hover {
  background: #f8f9ff;
}

.progress {
  margin-top: 20px;
}

.progress-bar {
  width: 100%;
  height: 8px;
  background: #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 10px;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #667eea, #764ba2);
  transition: width 0.3s;
  border-radius: 4px;
}

.progress-text {
  text-align: center;
  color: #667eea;
  font-size: 14px;
  font-weight: 500;
}

.log {
  margin-top: 20px;
  background: #1e1e1e;
  color: #d4d4d4;
  padding: 15px;
  border-radius: 8px;
  font-family: 'Courier New', monospace;
  font-size: 12px;
  max-height: 200px;
  overflow-y: auto;
}

.log .success { color: #4ec9b0; }
.log .error { color: #f48771; }
.log .info { color: #569cd6; }
</style>

