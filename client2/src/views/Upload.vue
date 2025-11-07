<template>
  <div class="upload-page">
    <!-- 头部 -->
    <div class="header">
      <div class="header-icon">📦</div>
      <p>上传 IFC 或 JSON 文件到 Speckle 服务器</p>
    </div>
    
    <div class="main-layout">
      <!-- 左侧主要内容 -->
      <div class="main-content">
        <!-- 服务器状态卡片 -->
        <div class="status-card">
          <div class="status-title">服务器状态</div>
          <div class="status-list">
            <div class="status-item" :class="{ online: serverOnline }">
              <span class="status-dot"></span>
              <span class="status-label">Node.js 服务器</span>
              <span class="status-badge">{{ serverOnline ? '在线' : '离线' }}</span>
            </div>
            <div class="status-item" :class="{ online: pythonServerOnline }">
              <span class="status-dot"></span>
              <span class="status-label">Python 转换服务</span>
              <span class="status-badge">{{ pythonServerOnline ? '在线' : '离线' }}</span>
            </div>
          </div>
        </div>
        
        <!-- 配置卡片 -->
        <div class="config-card">
          <div class="section-title">上传配置</div>
          
          <!-- 上传模式：仅 IFC 直传 -->
          <div class="mode-display">
            <div class="mode-icon">🏗️</div>
            <div class="mode-content">
              <div class="mode-name">IFC 直接转换上传</div>
              <div class="mode-desc">自动转换 IFC 文件并上传到服务器</div>
            </div>
          </div>
          
          <!-- 服务器地址（左右布局） -->
          <!-- <div class="server-inputs">
            <div class="input-group">
              <label>
                <span class="label-icon">🌐</span>
                <span>Node.js 服务器</span>
              </label>
              <input type="text" v-model="serverUrl" placeholder="http://localhost:3001">
            </div>
            
            <div class="input-group">
              <label>
                <span class="label-icon">🐍</span>
                <span>Python 转换服务</span>
              </label>
              <input 
                type="text" 
                v-model="pythonServerUrl" 
                placeholder="http://localhost:5000"
              >
            </div>
          </div> -->
          
          <div class="input-group">
            <label>
              <span class="label-icon">📁</span>
              <span>Stream ID</span>
            </label>
            <input type="text" v-model="streamId" placeholder="例如: ifc-building-project">
          </div>
        </div>
        
        <!-- 上传区域卡片 -->
        <div class="upload-card">
          <div 
            class="upload-area" 
            :class="{ dragover: isDragging, 'has-file': selectedFile }"
            @click="fileInput?.click()"
            @dragover.prevent="isDragging = true"
            @dragleave="isDragging = false"
            @drop.prevent="handleDrop"
          >
            <div class="upload-icon">🏗️</div>
            <div class="upload-text">点击选择或拖拽 IFC 文件到此处</div>
            <div class="upload-hint">支持 .ifc 文件，自动转换上传</div>
            <input 
              ref="fileInput"
              type="file" 
              accept=".ifc" 
              @change="handleFileSelect"
              style="display: none"
            >
          </div>
          
          <div v-if="selectedFile" class="file-info">
            <div class="file-header">
              <div class="file-icon">🏗️</div>
              <div class="file-details">
                <div class="file-name">{{ selectedFile.name }}</div>
                <div class="file-size">{{ (selectedFile.size / 1024 / 1024).toFixed(2) }} MB</div>
              </div>
            </div>
            <div class="file-status">
              <span class="success-icon">✅</span>
              <span>准备上传并自动转换</span>
            </div>
          </div>
        </div>
        
        <!-- 操作按钮 -->
        <div class="action-buttons">
          <button 
            class="btn btn-primary" 
            :disabled="!selectedFile || uploading"
            @click="handleUpload"
          >
            <span class="btn-icon">{{ uploading ? '⏳' : '🚀' }}</span>
            <span>{{ uploading ? '上传中...' : '上传并查看' }}</span>
          </button>
          
          <button class="btn btn-secondary" @click="router.push('/viewer')">
            <span class="btn-icon">🎨</span>
            <span>直接打开 Viewer</span>
          </button>
        </div>
        
        <!-- 进度显示 -->
        <div v-if="uploading" class="progress-card">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: progress + '%' }">
              <span class="progress-value">{{ progress }}%</span>
            </div>
          </div>
          <div class="progress-text">{{ progressText }}</div>
        </div>
      </div>
      
      <!-- 右侧日志边栏 -->
      <div class="log-sidebar">
        <div class="log-card">
          <div class="log-header">
            <span>📋 日志输出</span>
            <button class="log-clear" @click="logs = []">清除</button>
          </div>
          <div class="log-content">
            <div v-if="logs.length === 0" class="log-empty">
              等待日志输出...
            </div>
            <div v-for="(log, index) in logs" :key="index" :class="['log-item', log.type]">
              {{ log.message }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const serverUrl = ref('http://localhost:3001')
const pythonServerUrl = ref('http://localhost:5000')
const streamId = ref('')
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
  
  // 只保留最新的50条日志
  if (logs.value.length > 25) {
    logs.value.shift() // 删除最旧的日志
  }
}

const checkServerStatus = async () => {
  try {
    const response = await fetch(`${serverUrl.value}/health`)
    serverOnline.value = response.ok
  } catch {
    serverOnline.value = false
  }
  
  // 检查Python服务器
  try {
    const response = await fetch(`${pythonServerUrl.value}/`)
    pythonServerOnline.value = response.ok
  } catch {
    pythonServerOnline.value = false
  }
}

const handleFileSelect = (e: Event) => {
  const target = e.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    const file = target.files[0]
    if (file) {
      selectedFile.value = file
      if (!streamId.value) {
        const baseName = file.name.replace('.json', '').replace('.ifc', '').replace(/_converted$/, '')
        streamId.value = `${baseName}-${Date.now()}`.substring(0, 50)
      }
      addLog(`✅ 文件已选择: ${file.name}`, 'success')
    }
  }
}

const handleDrop = (e: DragEvent) => {
  isDragging.value = false
  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    const file = files[0]
    if (file) {
      selectedFile.value = file
      if (!streamId.value) {
        const baseName = file.name.replace('.json', '').replace('.ifc', '').replace(/_converted$/, '')
        streamId.value = `${baseName}-${Date.now()}`.substring(0, 50)
      }
      addLog(`✅ 文件已选择: ${file.name}`, 'success')
    }
  }
}

const handleUpload = async () => {
  if (!selectedFile.value || !streamId.value.trim()) {
    alert('请选择文件并填写 Stream ID')
    return
  }
  
  await handleDirectUpload()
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
      addLog(`❌ 进度连接断开（可能服务器重启）`, 'error')
      addLog(`💡 提示：转换任务仍在后台继续执行`, 'info')
      addLog(`   可以稍后在数据库中查看结果`, 'info')
      eventSource?.close()
      uploading.value = false
    }
    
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
        sourceApplication: 'IFC Direct Upload',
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
* {
  box-sizing: border-box;
}

.upload-page {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  overflow-y: auto;
}

/* 头部样式 */
.header {
  text-align: center;
  animation: fadeInDown 0.6s ease-out;
}

.header-icon {
  font-size: 64px;
  margin-bottom: 12px;
  animation: bounce 2s infinite;
}

.header h1 {
  color: white;
  font-size: 32px;
  font-weight: 700;
  margin-bottom: 8px;
  text-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

.header p {
  color: rgba(255, 255, 255, 0.9);
  font-size: 15px;
}

/* 主布局 */
.main-layout {
  max-width: 1400px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 1fr 380px;
  gap: 20px;
  align-items: start;
}

.main-content {
  min-width: 0;
}

.log-sidebar {
  position: sticky;
  top: 20px;
  max-height: calc(100vh - 40px);
}

/* 卡片基础样式 */
.status-card,
.config-card,
.upload-card,
.progress-card,
.log-card {
  background: white;
  border-radius: 16px;
  padding: 24px;
  margin-bottom: 20px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
  animation: fadeInUp 0.6s ease-out;
  transition: transform 0.2s, box-shadow 0.2s;
}

.status-card:hover,
.config-card:hover,
.upload-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.15);
}

/* 服务器状态卡片 */
.status-title {
  font-size: 14px;
  font-weight: 600;
  color: #666;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 16px;
}

.status-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.status-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: #f8f9fa;
  border-radius: 10px;
  transition: all 0.3s;
}

.status-item.disabled {
  opacity: 0.5;
}

.status-item.online {
  background: #e8f5e9;
  border-left: 4px solid #4caf50;
}

.status-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #ccc;
  transition: all 0.3s;
}

.status-item.online .status-dot {
  background: #4caf50;
  box-shadow: 0 0 0 4px rgba(76, 175, 80, 0.2);
  animation: pulse 2s infinite;
}

.status-label {
  flex: 1;
  font-weight: 500;
  color: #333;
  font-size: 13px;
}

.status-badge {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 600;
  background: #e0e0e0;
  color: #666;
}

.status-item.online .status-badge {
  background: #4caf50;
  color: white;
}

/* 配置卡片 */
.section-title {
  font-size: 14px;
  font-weight: 600;
  color: #666;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 20px;
}

.mode-selector {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 24px;
}

.mode-option {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 2px solid #e0e0e0;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.3s;
  background: #fafafa;
}

.mode-option:hover {
  border-color: #667eea;
  background: #f8f9ff;
  transform: translateY(-2px);
}

.mode-option.active {
  border-color: #667eea;
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.1), rgba(118, 75, 162, 0.1));
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.2);
}

.mode-icon {
  font-size: 32px;
  line-height: 1;
}

.mode-content {
  flex: 1;
}

.mode-name {
  font-weight: 600;
  color: #333;
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.mode-desc {
  font-size: 13px;
  color: #666;
}

.badge {
  display: inline-block;
  padding: 2px 8px;
  background: linear-gradient(135deg, #667eea, #764ba2);
  color: white;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
}

/* 服务器地址输入框左右布局 */
.server-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-bottom: 20px;
}

.server-inputs .input-group {
  margin-bottom: 0;
}

.input-group {
  margin-bottom: 20px;
}

.input-group.disabled {
  opacity: 0.6;
}

.input-group label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  color: #333;
  font-weight: 600;
  font-size: 14px;
}

.label-icon {
  font-size: 18px;
}

input[type="text"] {
  width: 100%;
  padding: 12px 16px;
  border: 2px solid #e0e0e0;
  border-radius: 10px;
  font-size: 15px;
  transition: all 0.3s;
  background: #fafafa;
}

input[type="text"]:focus {
  outline: none;
  border-color: #667eea;
  background: white;
  box-shadow: 0 0 0 4px rgba(102, 126, 234, 0.1);
}

input[type="text"]:disabled {
  cursor: not-allowed;
  opacity: 0.6;
  background: #f0f0f0;
}

/* 上传区域 */
.upload-area {
  border: 3px dashed #667eea;
  border-radius: 16px;
  padding: 48px 32px;
  text-align: center;
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.05), rgba(118, 75, 162, 0.05));
  cursor: pointer;
  transition: all 0.3s;
}

.upload-area:hover {
  border-color: #764ba2;
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.1), rgba(118, 75, 162, 0.1));
  transform: scale(1.01);
}

.upload-area.dragover {
  border-color: #764ba2;
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.15), rgba(118, 75, 162, 0.15));
  transform: scale(1.02);
  box-shadow: 0 8px 24px rgba(102, 126, 234, 0.2);
}

.upload-area.has-file {
  border-style: solid;
  border-color: #4caf50;
}

.upload-icon {
  font-size: 80px;
  margin-bottom: 20px;
  animation: float 3s ease-in-out infinite;
}

.upload-text {
  color: #667eea;
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 8px;
}

.upload-hint {
  color: #999;
  font-size: 14px;
}

/* 文件信息 */
.file-info {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 2px solid #f0f0f0;
}

.file-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
}

.file-icon {
  font-size: 48px;
  line-height: 1;
}

.file-details {
  flex: 1;
}

.file-name {
  color: #333;
  font-weight: 600;
  font-size: 16px;
  margin-bottom: 4px;
  word-break: break-all;
}

.file-size {
  color: #666;
  font-size: 14px;
}

.file-warning,
.file-compressed {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-radius: 10px;
  font-size: 14px;
  margin-top: 12px;
}

.file-warning {
  background: #fff3e0;
  color: #f57c00;
  border-left: 4px solid #ff9800;
}

.file-compressed {
  background: #e8f5e9;
  color: #2e7d32;
  border-left: 4px solid #4caf50;
}

.warning-icon,
.success-icon {
  font-size: 20px;
}

/* 操作按钮 */
.action-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 24px;
}

.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px 24px;
  border: none;
  border-radius: 12px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
}

.btn-icon {
  font-size: 20px;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
}

.btn-primary:active:not(:disabled) {
  transform: translateY(0);
}

.btn-primary:disabled {
  background: #ccc;
  cursor: not-allowed;
  box-shadow: none;
}

.btn-secondary {
  background: white;
  color: #667eea;
  border: 2px solid #667eea;
}

.btn-secondary:hover {
  background: #f8f9ff;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.2);
}

/* 进度显示 */
.progress-card {
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.1), rgba(118, 75, 162, 0.1));
}

.progress-bar {
  width: 100%;
  height: 32px;
  background: #e0e0e0;
  border-radius: 16px;
  overflow: hidden;
  margin-bottom: 12px;
  position: relative;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #667eea, #764ba2);
  transition: width 0.3s;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 16px;
  position: relative;
  overflow: hidden;
}

.progress-fill::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.3),
    transparent
  );
  animation: shimmer 2s infinite;
}

.progress-value {
  color: white;
  font-weight: 700;
  font-size: 14px;
  position: relative;
  z-index: 1;
}

.progress-text {
  text-align: center;
  color: #667eea;
  font-size: 15px;
  font-weight: 600;
}

/* 日志输出 */
.log-card {
  background: #1e1e1e;
  padding: 0;
  overflow: hidden;
  height: 100%;
  display: flex;
  flex-direction: column;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}

.log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: #2d2d2d;
  color: white;
  font-weight: 600;
  border-bottom: 1px solid #3d3d3d;
  flex-shrink: 0;
}

.log-clear {
  padding: 6px 12px;
  background: #3d3d3d;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.log-clear:hover {
  background: #4d4d4d;
}

.log-content {
  padding: 16px 20px;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 13px;
  overflow-y: auto;
  line-height: 1.6;
  flex: 1;
  min-height: 400px;
  text-align: left;
}

.log-empty {
  color: #666;
  text-align: center;
  padding: 40px 20px;
  font-style: italic;
}

.log-item {
  color: #d4d4d4;
  margin-bottom: 4px;
  padding: 4px 0;
  word-wrap: break-word;
}

.log-item.success {
  color: #4ec9b0;
}

.log-item.error {
  color: #f48771;
}

.log-item.info {
  color: #569cd6;
}

/* 滚动条样式 */
.log-content::-webkit-scrollbar {
  width: 8px;
}

.log-content::-webkit-scrollbar-track {
  background: #2d2d2d;
}

.log-content::-webkit-scrollbar-thumb {
  background: #4d4d4d;
  border-radius: 4px;
}

.log-content::-webkit-scrollbar-thumb:hover {
  background: #5d5d5d;
}

/* 动画 */
@keyframes fadeInDown {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes bounce {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-10px);
  }
}

@keyframes float {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-10px);
  }
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.7;
    transform: scale(0.95);
  }
}

@keyframes shimmer {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}

/* 响应式设计 */
@media (max-width: 1200px) {
  .main-layout {
    grid-template-columns: 1fr 320px;
    gap: 16px;
  }
}

@media (max-width: 1024px) {
  .main-layout {
    grid-template-columns: 1fr;
    gap: 20px;
  }
  
  .log-sidebar {
    position: static;
    max-height: 500px;
  }
  
  .log-content {
    max-height: 400px;
    min-height: 300px;
  }
}

@media (max-width: 768px) {
  .upload-page {
    padding: 16px;
  }
  
  .header h1 {
    font-size: 26px;
  }
  
  .header-icon {
    font-size: 52px;
  }
  
  .status-list {
    grid-template-columns: 1fr;
  }
  
  .server-inputs {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  
  .mode-selector {
    grid-template-columns: 1fr;
  }
  
  .action-buttons {
    grid-template-columns: 1fr;
  }
  
  .upload-icon {
    font-size: 64px;
  }
  
  .status-card,
  .config-card,
  .upload-card,
  .progress-card,
  .log-card {
    padding: 20px;
  }
}

@media (max-width: 480px) {
  .header h1 {
    font-size: 22px;
  }
  
  .header p {
    font-size: 13px;
  }
  
  .mode-option {
    padding: 12px;
  }
  
  .mode-icon {
    font-size: 28px;
  }
  
  .upload-area {
    padding: 32px 20px;
  }
  
  .upload-icon {
    font-size: 56px;
  }
  
  .status-card,
  .config-card,
  .upload-card,
  .progress-card {
    padding: 16px;
  }
}
</style>

