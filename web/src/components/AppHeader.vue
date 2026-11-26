<template>
  <header class="app-header">
    <div class="brand">
      <span class="brand-mark">楼</span>
      <div>
        <p class="brand-name">楼里清</p>
        <p class="brand-sub">LOULIQING</p>
      </div>
    </div>

    <div class="user-area">
      <div class="user-meta">
        <strong>{{ auth.displayName }}</strong>
        <span>
          {{ auth.user?.studentNo }}
          <em class="role-badge">{{ auth.roleLabel }}</em>
        </span>
      </div>
      <el-button text type="primary" @click="handleLogout">退出登录</el-button>
    </div>
  </header>
</template>

<script setup>
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const router = useRouter();

async function handleLogout() {
  await auth.logout();
  ElMessage.success('已退出登录');
  router.replace('/login');
}
</script>
