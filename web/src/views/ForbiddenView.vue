<template>
  <div class="error-page">
    <div>
      <div class="error-code">403</div>
      <h1>没有访问权限</h1>
      <p>当前账号的角色不允许访问该页面。审核员看举报处置，管理员看数据看板。</p>
      <div class="error-actions" style="justify-content: center">
        <el-button type="primary" @click="goHome">回到我的首页</el-button>
        <el-button @click="goLogin">切换账号</el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const router = useRouter();

const goHome = () => router.replace(auth.isAuthenticated ? auth.homePath : '/login');
const goLogin = async () => {
  await auth.logout();
  router.replace('/login');
};
</script>
