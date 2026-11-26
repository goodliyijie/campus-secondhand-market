<template>
  <div class="auth-page">
    <aside class="auth-brand">
      <div class="brand-top">
        <span class="brand-mark">楼</span>
        <div>
          <p class="brand-name">楼里清</p>
          <p class="brand-sub">Campus Secondhand</p>
        </div>
      </div>

      <h1>把闲置留在楼里，<br />把麻烦清出去。</h1>

      <p class="brand-desc">
        宿舍区自提点投递、6 位取件码核销、48 小时自取窗口——买卖双方不必同时站在同一级台阶上。
      </p>

      <ul class="brand-points">
        <li><span>01</span>学号加班级名单双重校验，只对本校学生开放</li>
        <li><span>02</span>商品先审后发，来源与状态全程可追溯</li>
        <li><span>03</span>信用分与口碑分双轨记账，每一分都能解释</li>
      </ul>

      <p class="brand-foot">Web 前端开发技术 · 课程项目 · 第 12 周冻结版</p>
    </aside>

    <main class="auth-panel">
      <section class="auth-card">
        <slot />
      </section>
      <p class="auth-foot">© 2026 楼里清 · 课程演示环境，不接真实支付</p>
    </main>
  </div>
</template>
