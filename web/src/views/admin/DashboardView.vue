<!-- [AI-GENERATED] 图表颜色同步主色由 AI 修改。 -->
<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section v-if="loading" class="panel">
        <el-skeleton :rows="6" animated />
      </section>

      <el-result v-else-if="error" icon="error" title="看板加载失败" :sub-title="error">
        <template #extra>
          <el-button type="primary" @click="load">重试</el-button>
        </template>
      </el-result>

      <template v-else-if="data">
        <!-- 指标卡 -->
        <section class="metric-grid">
          <div class="metric">
            <span class="metric-label">今日新增商品</span>
            <strong class="metric-value">{{ data.summary.todayItems }}</strong>
            <span class="metric-sub">待审核 {{ data.summary.pendingItems }}</span>
          </div>
          <div class="metric">
            <span class="metric-label">进行中订单</span>
            <strong class="metric-value">{{ data.summary.activeOrders }}</strong>
            <span class="metric-sub">待确认 / 待交割 / 待取件</span>
          </div>
          <div class="metric">
            <span class="metric-label">今日成交额</span>
            <strong class="metric-value">¥{{ data.summary.todayGmv.toFixed(2) }}</strong>
            <span class="metric-sub">{{ data.summary.todayOrders }} 单完成</span>
          </div>
          <div class="metric">
            <span class="metric-label">待处理举报</span>
            <strong class="metric-value">{{ data.summary.pendingReports }}</strong>
            <span class="metric-sub">举报处置见 F8</span>
          </div>
        </section>

        <!-- 趋势 -->
        <section class="panel">
          <div class="panel-title">
            <h2>近 {{ data.trend.days }} 天成交趋势</h2>
            <span>实线为成交额，柱为订单数</span>
          </div>

          <!-- [AI-GENERATED] 图表面积、折线和数据点颜色同步新主色 -->
          <div class="chart">
            <svg :viewBox="`0 0 ${chart.w} ${chart.h}`" preserveAspectRatio="none" class="line-svg">
              <defs>
                <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#2f9e84" stop-opacity="0.28" />
                  <stop offset="100%" stop-color="#2f9e84" stop-opacity="0" />
                </linearGradient>
              </defs>
              <path :d="chart.areaPath" fill="url(#area)" />
              <path :d="chart.path" fill="none" stroke="#2f9e84" stroke-width="2" />
              <circle v-for="(p, i) in chart.points" :key="i" :cx="p.x" :cy="p.y" r="2.5" fill="#2f9e84">
                <title>{{ p.date }}：¥{{ p.amount.toFixed(2) }} / {{ p.orders }} 单</title>
              </circle>
            </svg>

            <div class="axis">
              <span>{{ data.trend.list[0]?.date }}</span>
              <span>峰值 ¥{{ chart.maxAmount.toFixed(0) }}</span>
              <span>{{ data.trend.list[data.trend.list.length - 1]?.date }}</span>
            </div>
          </div>
        </section>

        <div class="two-col">
          <!-- 交割方式 -->
          <section class="panel">
            <div class="panel-title">
              <h2>交割方式分布</h2>
            </div>

            <el-empty v-if="!data.delivery.modes.length" description="还没有完成的订单" :image-size="70" />

            <template v-else>
              <div v-for="mode in data.delivery.modes" :key="mode.mode" class="bar-row">
                <span class="bar-label">{{ DELIVERY_LABELS[mode.mode] || mode.mode }}</span>
                <div class="bar-track">
                  <div class="bar-fill" :style="{ width: `${mode.ratio * 100}%` }"></div>
                </div>
                <span class="bar-value">{{ mode.total }} 单 · {{ (mode.ratio * 100).toFixed(0) }}%</span>
              </div>

              <div class="mini-stats">
                <div class="mini">
                  <span class="mini-value">{{ data.delivery.avgPickupHours ?? '—' }}</span>
                  <span class="mini-label">平均投递时长（小时）</span>
                </div>
                <div class="mini">
                  <span class="mini-value">{{ data.delivery.avgTotalHours ?? '—' }}</span>
                  <span class="mini-label">平均完成时长（小时）</span>
                </div>
                <div class="mini">
                  <span class="mini-value">{{ (data.delivery.refundRatio * 100).toFixed(0) }}%</span>
                  <span class="mini-label">退款率</span>
                </div>
              </div>
            </template>
          </section>

          <!-- 货架治理 -->
          <section class="panel">
            <div class="panel-title">
              <h2>货架治理</h2>
              <span>共 {{ data.shelf.total }} 件</span>
            </div>

            <div class="status-grid">
              <div v-for="row in data.shelf.byStatus" :key="row.status" class="status-cell">
                <span class="status-value">{{ row.total }}</span>
                <span class="status-label">{{ ITEM_STATUS_LABELS[row.status] || row.status }}</span>
              </div>
            </div>

            <div class="alert-row">
              <span class="alert">寄存待处理 {{ data.shelf.stored }} 件</span>
              <span class="alert warn">僵尸商品 {{ data.shelf.zombie }} 件</span>
            </div>
            <p class="muted">僵尸商品 = 在售且卖家超过 14 天未上线，需下架或提醒。</p>
          </section>
        </div>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import AppHeader from '../../components/AppHeader.vue';
import { ITEM_STATUS_LABELS, getDashboard } from '../../api/admin.js';
import { DELIVERY_LABELS } from '../../api/order.js';

const data = ref(null);
const loading = ref(true);
const error = ref('');

const chart = computed(() => {
  const list = data.value?.trend?.list || [];
  const width = 600;
  const height = 160;
  const padX = 6;
  const padY = 12;
  const maxAmount = Math.max(...list.map((d) => d.amount), 1);
  const step = list.length > 1 ? (width - padX * 2) / (list.length - 1) : 0;

  const points = list.map((d, index) => ({
    ...d,
    x: padX + index * step,
    y: height - padY - (d.amount / maxAmount) * (height - padY * 2)
  }));

  const path = points.map((p, index) => `${index === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = points.length
    ? `${path} L${points[points.length - 1].x.toFixed(1)},${height} L${points[0].x.toFixed(1)},${height} Z`
    : '';

  return { points, path, areaPath, maxAmount, w: width, h: height };
});

async function load() {
  loading.value = true;
  error.value = '';
  try {
    data.value = await getDashboard(30);
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

@media (max-width: 980px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.metric {
  background: #fff;
  border: 1px solid var(--lq-line);
  border-radius: var(--lq-radius);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.metric-label {
  color: var(--lq-ink-2);
  font-size: 13px;
}

.metric-value {
  font-size: 28px;
  font-weight: 700;
  color: var(--lq-ink);
}

.metric-sub {
  color: var(--lq-ink-2);
  font-size: 12px;
}

.chart {
  margin-top: 8px;
}

.line-svg {
  width: 100%;
  height: 180px;
  display: block;
}

.axis {
  display: flex;
  justify-content: space-between;
  color: var(--lq-ink-2);
  font-size: 12px;
  margin-top: 6px;
}

.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

@media (max-width: 900px) {
  .two-col {
    grid-template-columns: 1fr;
  }
}

.bar-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.bar-label {
  width: 92px;
  font-size: 13px;
  color: var(--lq-ink-2);
}

.bar-track {
  flex: 1;
  height: 10px;
  background: #eef0ec;
  border-radius: 999px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  background: var(--lq-primary);
  border-radius: 999px;
}

.bar-value {
  font-size: 12.5px;
  color: var(--lq-ink-2);
  min-width: 96px;
  text-align: right;
}

.mini-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-top: 16px;
}

.mini {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  background: #faf9f5;
  border-radius: 10px;
}

.mini-value {
  font-size: 18px;
  font-weight: 700;
}

.mini-label {
  color: var(--lq-ink-2);
  font-size: 11.5px;
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 14px;
}

.status-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  background: #faf9f5;
  border-radius: 10px;
}

.status-value {
  font-size: 18px;
  font-weight: 700;
}

.status-label {
  color: var(--lq-ink-2);
  font-size: 12px;
}

.alert-row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.alert {
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--lq-primary-soft);
  color: var(--lq-primary-dark);
  font-size: 12.5px;
}

.alert.warn {
  background: #fdf3f1;
  color: var(--lq-danger);
}

.muted {
  color: var(--lq-ink-2);
  font-size: 12px;
}
</style>
