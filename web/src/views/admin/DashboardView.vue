<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>数据看板</h2>
          <span>S09 · 需 admin 角色 · F10 流程待开发</span>
        </div>
        <p style="font-size: 13.5px; line-height: 1.9; color: #55645e">
          身份校验已生效：只有 <strong>admin</strong> 角色可进入本页，其他角色会被路由守卫拦到 403。
          四个指标卡与三张图（月度双线、交割方式与时长、货架治理）将在 F10 中按接口
          <code>GET /api/admin/dashboard/*</code> 接入。
        </p>
      </section>
    </main>
  </div>
</template>

<script setup>
import AppHeader from '../../components/AppHeader.vue';
</script>
