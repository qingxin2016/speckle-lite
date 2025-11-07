import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  
  server: {
    port: 3003,
    host: true,
    open: true,
    cors: true
  },
  
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  
  optimizeDeps: {
    include: ['@speckle/viewer', 'three']
  }
})
