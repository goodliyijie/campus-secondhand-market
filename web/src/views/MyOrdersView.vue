<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section class="panel">
        <div class="panel-title">
          <h2>我的订单</h2>
          <span>买家与卖家的订单都在这里</span>
        </div>

        <el-tabs v-model="role" @tab-change="onRoleChange">
          <el-tab-pane label="我买到的" name="buyer" />
          <el-tab-pane label="我卖出的" name="seller" />
        </el-tabs>

        <div class="filters">
          <el-radio-group v-model="status" size="small" @change="onStatusChange">
            <el-radio-button value="all">全部</el-radio-button>
            <el-radio-button value="unpaid">待支付</el-radio-button>
            <el-radio-button value="paid">待确认</el-radio-button>
            <el-radio-button value="confirmed">待交割</el-radio-button>
            <el-radio-button value="delivered">待取件</el-radio-button>
            <el-radio-button value="completed">已完成</el-radio-button>
            <el-radio-button value="refunded">已退款</el-radio-button>
          </el-radio-group>
          <span class="muted">共 {{ total }} 笔</span>
        </div>

        <el-skeleton v-if="loading" :rows="4" animated />

        <el-result v-else-if="error" icon="error" title="订单加载失败" :sub-title="error">
          <template #extra>
            <el-button type="primary" @click="load">重试</el-button>
          </template>
        </el-result>

        <el-empty v-else-if="!list.length" description="还没有订单，去首页逛逛吧">
          <el-button type="primary" @click="$router.push('/')">去逛闲置</el-button>
        </el-empty>

        <div v-else class="order-list">
          <div v-for="order in list" :key="order.id" class="order-card">
            <div class="order-head">
              <span class="order-no">{{ order.orderNo }}</span>
              <span class="muted">{{ formatTime(order.createdAt) }}</span>
              <el-tag :type="statusType(order.status)" size="small">{{ ORDER_STATUS_LABELS[order.status] }}</el-tag>
            </div>

            <div class="order-body" @click="$router.push(`/orders/${order.id}`)">
              <img v-if="order.item.cover" :src="order.item.cover" class="cover" :alt="order.item.title" />
              <div class="info">
                <h3>{{ order.item.title }}</h3>
                <p class="muted">
                  {{ DELIVERY_LABELS[order.deliveryMode] }} · {{ order.locationName || '地点待定' }}
                </p>
                <p class="muted">
                  {{ role === 'buyer' ? '卖家' : '买家' }}：{{ role === 'buyer' ? order.seller.nickname : order.buyer.nickname }}
                </p>
              </div>
              <div class="amount">¥{{ order.amount.toFixed(2) }}</div>
            </div>

            <div class="order-actions">
              <el-button
                v-if="order.status === 'unpaid' && role === 'buyer'"
                type="primary"
                size="small"
                @click="$router.push(`/pay/${order.id}`)"
              >去支付</el-button>
              <el-button size="small" @click="$router.push(`/orders/${order.id}`)">
                {{ actionLabel(order) }}
              </el-button>
            </div>
          </div>
        </div>

        <div v-if="total > pageSize" class="pager">
          <el-pagination
            v-model:current-page="page"
            :page-size="pageSize"
            :total="total"
            layout="prev, pager, next"
            @current-change="load"
          />
        </div>
      </section>
    </main>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppHeader from '../components/AppHeader.vue';
import { DELIVERY_LABELS, ORDER_STATUS_LABELS, listMyOrders } from '../api/order.js';

const role = ref('buyer');
const status = ref('all');
const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const loading = ref(false);
const error = ref('');

function statusType(value) {
  const map = {
    unpaid: 'warning',
    paid: 'primary',
    confirmed: 'primary',
    delivered: 'success',
    completed: 'success',
    refunded: 'info',
    cancelled: 'info'
  };
  return map[value] || 'info';
}

function actionLabel(order) {
  if (order.status === 'unpaid') return '去支付';
  if (order.status === 'confirmed' || order.status === 'delivered') return '去交割';
  return '查看详情';
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await listMyOrders({ role: role.value, status: status.value, page: page.value, pageSize });
    list.value = data.list || [];
    total.value = data.total || 0;
  } catch (e) {
    error.value = e?.message || '加载失败';
  } finally {
    loading.value = false;
  }
}

function onRoleChange() {
  page.value = 1;
  load();
}

function onStatusChange() {
  page.value = 1;
  load();
}

onMounted(load);
</script>

<style scoped>
.filters {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  gap: 12px;
  flex-wrap: wrap;
}

.order-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.order-card {
  border: 1px solid var(--lq-line);
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
}

.order-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: #faf9f5;
  border-bottom: 1px solid var(--lq-line);
  font-size: 12.5px;
}

.order-no {
  font-family: Consolas, monospace;
  color: var(--lq-ink-2);
}

.order-body {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  cursor: pointer;
}

.cover {
  width: 64px;
  height: 64px;
  object-fit: cover;
  border-radius: 8px;
}

.info {
  flex: 1;
}

.info h3 {
  font-size: 14px;
  margin-bottom: 4px;
}

.amount {
  font-size: 17px;
  font-weight: 700;
  color: var(--lq-danger);
}

.order-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 14px 14px;
}

.muted {
  color: var(--lq-ink-2);
  font-size: 12.5px;
}

.pager {
  display: flex;
  justify-content: center;
  margin-top: 18px;
}
</style>
