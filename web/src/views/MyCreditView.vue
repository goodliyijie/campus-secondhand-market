<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section v-if="loading" class="panel">
        <el-skeleton :rows="4" animated />
      </section>

      <el-result v-else-if="error" icon="error" title="信用分加载失败" :sub-title="error">
        <template #extra>
          <el-button type="primary" @click="load">重试</el-button>
        </template>
      </el-result>

      <template v-else>
        <section class="panel score-panel">
          <div class="score-main">
            <div class="score-value">{{ data.score }}</div>
            <div class="score-meta">
              <el-tag :type="levelStyle.type" size="large">{{ levelStyle.label }}</el-tag>
              <p class="muted">信用分 0–120，满分 120</p>
            </div>
          </div>

          <div class="bar">
            <div class="bar-fill" :style="{ width: `${(data.score / 120) * 100}%` }"></div>
          </div>

          <div class="stats">
            <div class="stat">
              <span class="stat-value">{{ data.rating.toFixed(2) }}</span>
              <span class="stat-label">口碑分（贝叶斯）</span>
            </div>
            <div class="stat">
              <span class="stat-value">{{ data.ratingCount }}</span>
              <span class="stat-label">收到评价</span>
            </div>
            <div class="stat">
              <span class="stat-value">{{ data.completedOrders }}</span>
              <span class="stat-label">完成订单</span>
            </div>
          </div>

          <div class="rules">
            <p>加分：完成交易 +2，满 10 单额外 +5</p>
            <p>扣分：自提爽约 −5，卖家取消 −5，买家取消 −3，举报成立 −10</p>
            <p v-if="data.level.restricted" class="warn">当前分数低于 40：禁止预约交割，只能浏览</p>
          </div>
        </section>

        <section class="panel">
          <div class="panel-title">
            <h2>信用流水</h2>
            <span>每笔变动都可追溯</span>
          </div>

          <el-empty v-if="!data.list.length" description="还没有信用记录，完成一单就会产生" />

          <el-timeline v-else>
            <el-timeline-item
              v-for="log in data.list"
              :key="log.id"
              :timestamp="formatTime(log.createdAt)"
              :type="log.delta > 0 ? 'success' : 'danger'"
              :hollow="log.delta < 0"
            >
              <div class="log-row">
                <span class="log-reason">{{ CREDIT_REASON_LABELS[log.reason] || log.reason }}</span>
                <span class="log-delta" :class="log.delta > 0 ? 'up' : 'down'">
                  {{ log.delta > 0 ? '+' : '' }}{{ log.delta }}
                </span>
                <span class="muted">余额 {{ log.balance }}</span>
              </div>
              <p v-if="log.remark" class="muted">{{ log.remark }}</p>
            </el-timeline-item>
          </el-timeline>

          <div v-if="data.total > pageSize" class="pager">
            <el-pagination
              v-model:current-page="page"
              :page-size="pageSize"
              :total="data.total"
              layout="prev, pager, next"
              @current-change="load"
            />
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import AppHeader from '../components/AppHeader.vue';
import { CREDIT_LEVEL_STYLES, CREDIT_REASON_LABELS, getMyCredit } from '../api/review.js';

const data = ref(null);
const loading = ref(true);
const error = ref('');
const page = ref(1);
const pageSize = 20;

const levelStyle = computed(() => CREDIT_LEVEL_STYLES[data.value?.level?.level] || CREDIT_LEVEL_STYLES.normal);

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    data.value = await getMyCredit({ page: page.value, pageSize });
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.score-panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.score-main {
  display: flex;
  align-items: flex-end;
  gap: 20px;
}

.score-value {
  font-size: 56px;
  font-weight: 800;
  line-height: 1;
  color: var(--lq-primary-dark);
}

.score-meta .muted {
  margin-top: 6px;
}

.bar {
  height: 10px;
  background: #eef0ec;
  border-radius: 999px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--lq-primary), var(--lq-accent));
  border-radius: 999px;
  transition: width 0.4s ease;
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  background: #faf9f5;
  border-radius: 10px;
}

.stat-value {
  font-size: 20px;
  font-weight: 700;
}

.stat-label {
  color: var(--lq-ink-2);
  font-size: 12.5px;
}

.rules {
  font-size: 12.5px;
  color: var(--lq-ink-2);
  line-height: 1.9;
}

.rules .warn {
  color: var(--lq-danger);
}

.log-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13.5px;
}

.log-reason {
  font-weight: 600;
}

.log-delta.up {
  color: var(--lq-primary);
  font-weight: 700;
}

.log-delta.down {
  color: var(--lq-danger);
  font-weight: 700;
}

.muted {
  color: var(--lq-ink-2);
  font-size: 12.5px;
}

.pager {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}
</style>
