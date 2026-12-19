<!-- [AI-GENERATED] “我的发布”导航入口由 AI 生成。 -->
<template>
  <header class="app-header">
    <div class="brand">
      <span class="brand-mark">楼</span>
      <div>
        <p class="brand-name">楼里清</p>
        <p class="brand-sub">LOULIQING</p>
      </div>
    </div>

    <nav class="app-nav">
      <router-link to="/">逛闲置</router-link>
      <!-- [AI-GENERATED] 我的发布导航入口 -->
      <router-link to="/me/items">我的发布</router-link>
      <router-link to="/me/orders">我的订单</router-link>
      <router-link to="/me/credit">我的信用</router-link>
      <router-link v-if="canAudit" to="/admin/items">商品审核</router-link>
      <router-link v-if="canAudit" to="/admin/reports">举报处置</router-link>
      <router-link v-if="isAdmin" to="/admin/dashboard">数据看板</router-link>
      <router-link v-if="isAdmin" to="/admin/users">用户管理</router-link>
      <router-link v-if="isAdmin" to="/admin/dict">字典维护</router-link>
      <router-link to="/publish">发布闲置</router-link>
    </nav>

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
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const router = useRouter();

const canAudit = computed(() => ['auditor', 'admin'].includes(auth.role));
const isAdmin = computed(() => auth.role === 'admin');

async function handleLogout() {
  await auth.logout();
  ElMessage.success('已退出登录');
  router.replace('/login');
}
</script>

<style scoped>
.app-nav {
  display: flex;
  gap: 18px;
  margin-left: 28px;
  flex: 1;
}

.app-nav a {
  color: var(--lq-ink-2);
  font-size: 14px;
  font-weight: 500;
  padding: 4px 0;
  border-bottom: 2px solid transparent;
}

.app-nav a:hover {
  color: var(--lq-primary);
  text-decoration: none;
}

.app-nav a.router-link-active {
  color: var(--lq-primary);
  border-bottom-color: var(--lq-primary);
}
</style>
