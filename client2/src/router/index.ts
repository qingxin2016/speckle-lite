import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      redirect: '/upload'
    },
    {
      path: '/upload',
      name: 'upload',
      component: () => import('../views/Upload.vue')
    },
    {
      path: '/viewer',
      name: 'viewer',
      component: () => import('../views/Viewer.vue')
    },
    {
      path: '/example',
      name: 'example',
      component: () => import('../views/Example.vue')
    }
  ]
})

export default router

