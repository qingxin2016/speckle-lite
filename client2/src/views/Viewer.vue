<template>
  <div class="viewer-page">
    <div class="info-bar">
      <h1>🎨 Speckle Viewer</h1>
      <div class="params">
        <strong>对象地址:</strong> <span class="url-text">{{ objectUrl || '加载中...' }}</span>
      </div>
      <div class="controls-hint">
        💡 <strong>操作提示:</strong> 单击选中对象并显示 gizmo | 拖动 gizmo 移动对象 | 双击快速定位视角 | 鼠标拖动旋转视角 | 滚轮缩放
      </div>
      <div class="status" :class="status.type">
        {{ status.message }}
      </div>
    </div>
    
    <div id="speckle" ref="speckleContainer"></div>
    
    <div v-if="error" class="error-overlay">
      <div class="error-details">
        <h2>❌ 加载失败</h2>
        <p>{{ error.message }}</p>
        <pre v-if="error.stack">{{ error.stack }}</pre>
        <button @click="router.push('/upload')">返回上传页面</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Viewer,
  DefaultViewerParams,
  SpeckleLoader,
  UrlHelper,
  CameraController,
  InputEvent
} from '@speckle/viewer'
import { ExtendedSelection } from './ExtendedSelection'

const route = useRoute()
const router = useRouter()

const speckleContainer = ref<HTMLElement>()
const status = ref({ message: '⏳ 正在初始化...', type: 'loading' })
const error = ref<Error | null>(null)
const objectUrl = ref<string>('')
const loadedResourceCount = ref(0)

const serverUrl = ref(
  (route.query.server as string) || 'http://localhost:3001'
)
const streamId = ref(
  (route.query.stream as string) || '111'
)

const updateStatus = (message: string, type = 'loading') => {
  status.value = { message, type }
  console.log(message)
}

const showError = (err: Error) => {
  error.value = err
  status.value = { message: '❌ ' + err.message, type: 'error' }
  console.error('Viewer 错误:', err)
}

onMounted(async () => {
  if (!speckleContainer.value) {
    showError(new Error('找不到容器元素'))
    return
  }
  
  try {
    updateStatus('正在初始化 Viewer...')
    
    const params = DefaultViewerParams
    params.showStats = true
    params.verbose = true
    
    const viewer = new Viewer(speckleContainer.value, params)
    await viewer.init()
    console.log('✅ Viewer 初始化成功')
    
    // 创建相机控制器
    const cameraController = viewer.createExtension(CameraController)
    console.log('✅ 相机控制器加载成功')
    
    // 创建扩展选择 - 支持单击选中、高亮和 gizmo 助手
    const selectionExtension = viewer.createExtension(ExtendedSelection)
    selectionExtension.init() // 初始化 gizmo
    console.log('✅ 扩展选择加载成功（带 gizmo 助手）')
    
    // 监听双击事件 - 快速定位视角到选中对象
    viewer.getRenderer().input.on(InputEvent.DoubleClick, () => {
      const selectedObjects = selectionExtension.getSelectedObjects()
      if (selectedObjects && selectedObjects.length > 0) {
        try {
          // 获取选中对象的 ID 列表
          const objectIds = selectedObjects.map((obj: any) => obj.id).filter((id: any) => id)
          if (objectIds.length > 0) {
            // 聚焦相机到选中对象
            cameraController.setCameraView(objectIds, true)
            console.log(`📸 相机已聚焦到 ${objectIds.length} 个选中对象`)
            updateStatus(`✅ 已聚焦到选中对象`, 'success')
            setTimeout(() => {
              updateStatus(`✅ 加载完成！共 ${loadedResourceCount.value} 个资源`, 'success')
            }, 2000)
          }
        } catch (err: any) {
          console.warn('⚠️ 聚焦失败:', err.message)
        }
      } else {
        console.log('💡 提示: 请先单击选中一个对象，然后双击聚焦')
      }
    })
    
    console.log('✅ 双击聚焦功能已启用')
    
    updateStatus('正在获取 Stream 信息...')
    
    // 🔧 第一步：获取 Stream 信息和最新 Commit
    const streamApiUrl = `${serverUrl.value}/streams/${streamId.value}`
    console.log(`🔄 获取 Stream 信息: ${streamApiUrl}`)
    
    const streamResponse = await fetch(streamApiUrl)
    if (!streamResponse.ok) {
      throw new Error(`获取 Stream 失败: ${streamResponse.status} ${streamResponse.statusText}`)
    }
    
    const streamData = await streamResponse.json()
    console.log('✅ Stream 数据:', streamData)
    
    if (!streamData.commit || !streamData.commit.referencedObject) {
      throw new Error('Stream 中没有 Commit 或根对象，请先上传数据并创建 Commit')
    }
    
    const referencedObject = streamData.commit.referencedObject
    console.log(`📦 根对象 ID: ${referencedObject}`)
    
    updateStatus('正在加载模型...')
    
    // 🔥 第二步：使用 UrlHelper 和正确的 URL 格式
    // UrlHelper 需要 /streams/:streamId/objects/:objectId 格式才能识别
    const finalObjectUrl = `${serverUrl.value}/streams/${streamId.value}/objects/${referencedObject}`
    objectUrl.value = finalObjectUrl // 保存到响应式变量用于显示
    console.log(`🔄 使用 UrlHelper 解析: ${finalObjectUrl}`)
    
    const urls = await UrlHelper.getResourceUrls(finalObjectUrl)
    console.log(`✅ UrlHelper 返回 ${urls.length} 个资源:`, urls)
    
    if (urls.length === 0) {
      throw new Error('UrlHelper 未返回任何资源 URL')
    }
    
    for (const url of urls) {
      console.log(`📥 加载对象: ${url}`)
      const loader = new SpeckleLoader(viewer.getWorldTree(), url, "")
      await viewer.loadObject(loader, true)
    }
    
    loadedResourceCount.value = urls.length
    console.log('✅ 加载完成！')
    updateStatus(`✅ 加载完成！共 ${urls.length} 个资源`, 'success')
    
  } catch (err: any) {
    showError(err)
  }
})
</script>

<style scoped>
.viewer-page {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  margin: 0;
  padding: 0;
}

.info-bar {
  padding: 15px 20px;
  background: #252526;
  border-bottom: 1px solid #3e3e42;
  color: #d4d4d4;
  flex-shrink: 0;
}

.info-bar h1 {
  color: #4ec9b0;
  margin: 0 0 8px 0;
  font-size: 20px;
}

.params {
  color: #d4d4d4;
  font-size: 14px;
  margin: 0 0 8px 0;
}

.url-text {
  font-family: 'Courier New', monospace;
  color: #4ec9b0;
  word-break: break-all;
}

.controls-hint {
  color: #d4d4d4;
  font-size: 13px;
  margin: 8px 0;
  padding: 8px 12px;
  background: rgba(78, 201, 176, 0.1);
  border-left: 3px solid #4ec9b0;
  border-radius: 4px;
}

.status {
  padding: 8px 12px;
  border-radius: 4px;
  font-family: 'Courier New', monospace;
  font-size: 13px;
  display: inline-block;
  margin: 0;
}

.status.loading {
  background: #1e3a5f;
  color: #569cd6;
}

.status.success {
  background: #1e5f3e;
  color: #4ec9b0;
}

.status.error {
  background: #5f1e1e;
  color: #f48771;
}

#speckle {
  flex: 1;
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 100%;
}

.error-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.error-details {
  background: #252526;
  padding: 30px;
  border-radius: 8px;
  border: 2px solid #f48771;
  max-width: 600px;
  color: #d4d4d4;
  max-height: 80vh;
  overflow-y: auto;
}

.error-details h2 {
  color: #f48771;
  margin: 0 0 15px 0;
}

.error-details p {
  margin: 0 0 15px 0;
}

.error-details pre {
  background: #1e1e1e;
  padding: 15px;
  border-radius: 4px;
  overflow-x: auto;
  margin: 15px 0;
  font-size: 12px;
}

.error-details button {
  background: #667eea;
  color: white;
  border: none;
  padding: 10px 20px;
  border-radius: 4px;
  cursor: pointer;
  margin-top: 15px;
}

.error-details button:hover {
  background: #5568d3;
}
</style>

