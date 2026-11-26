<template>
  <div class="error-page">
    <div>
      <div class="error-code">404</div>
      <h1>页面不存在</h1>
      <p>链接可能已失效，或者商品已被卖家下架。回到首页重新找找。</p>
      <div class="error-actions" style="justify-content: center">
        <el-button type="primary" @click="router.replace('/')">回到首页</el-button>
        <el-button @click="router.back()">返回上一页</el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router';

const router = useRouter();
</script>
