<template>
  <router-view />
</template>

<script setup lang="ts">
// 应用主入口
</script>

<style>
/* 全局样式重置 */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body {
  width: 100%;
  height: 100%;
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

#app {
  width: 100%;
  height: 100%;
  overflow: hidden;
}
</style>
