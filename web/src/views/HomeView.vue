<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>你好，{{ auth.displayName }}</h2>
          <span>S03 首页 · 商品广场将在 F3 流程中实现</span>
        </div>

        <dl class="info-grid">
          <div>
            <dt>学号</dt>
            <dd>{{ auth.user?.studentNo }}</dd>
          </div>
          <div>
            <dt>角色</dt>
            <dd>{{ auth.roleLabel }}</dd>
          </div>
          <div>
            <dt>学院 / 班级</dt>
            <dd>{{ auth.user?.college || '—' }} / {{ auth.user?.className || '—' }}</dd>
          </div>
          <div>
            <dt>宿舍楼</dt>
            <dd>{{ auth.user?.building || '未填写' }}</dd>
          </div>
          <div>
            <dt>信用分</dt>
            <dd>{{ auth.user?.creditScore }}</dd>
          </div>
          <div>
            <dt>口碑分</dt>
            <dd>{{ auth.user?.ratingBayes?.toFixed(2) }}（{{ auth.user?.ratingCount }} 条）</dd>
          </div>
        </dl>
      </section>

      <section class="panel">
        <div class="panel-title">
          <h2>登录模块交付状态</h2>
          <span>F1 登录与身份</span>
        </div>

        <ul class="status-list">
          <li>
            <span class="tag tag--done">已完成</span>
            <span>学号 + 密码登录，bcrypt 校验，access 2 小时 / refresh 7 天</span>
          </li>
          <li>
            <span class="tag tag--done">已完成</span>
            <span>班级名单闸门注册，姓名不匹配则拒绝建号</span>
          </li>
          <li>
            <span class="tag tag--done">已完成</span>
            <span>连续失败 5 次锁定 15 分钟，禁用账号整卡替换提示</span>
          </li>
          <li>
            <span class="tag tag--done">已完成</span>
            <span>刷新页面凭 httpOnly Cookie 静默恢复，axios 单飞刷新</span>
          </li>
          <li>
            <span class="tag tag--done">已完成</span>
            <span>按角色分流：学生首页 / 审核员举报处置 / 管理员数据看板</span>
          </li>
          <li>
            <span class="tag tag--todo">待开发</span>
            <span class="desc">F2 发布与审核、F3 浏览搜索、F4–F7 交易与评价、F8–F10 后台</span>
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>

<script setup>
import AppHeader from '../components/AppHeader.vue';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
</script>
