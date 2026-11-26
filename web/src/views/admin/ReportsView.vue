<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>举报处置</h2>
          <span>S11 · 需 auditor / admin 角色 · F8 流程待开发</span>
        </div>
        <p style="font-size: 13.5px; line-height: 1.9; color: #55645e">
          审核员登录后默认落在此页。队列、证据预览与处置动作（下架 / 扣分 / 驳回）将在 F8 中按
          <code>GET /api/admin/reports</code>、<code>PATCH /api/admin/reports/:id/handle</code> 接入。
          审核员回避规则（不处理与自己相关的记录）由接口层校验。
        </p>
      </section>
    </main>
  </div>
</template>

<script setup>
import AppHeader from '../../components/AppHeader.vue';
</script>
