<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <section v-if="loading" class="panel">
        <el-skeleton :rows="5" animated />
      </section>

      <el-result v-else-if="error" icon="error" title="订单加载失败" :sub-title="error">
        <template #extra>
          <el-button type="primary" @click="load">重试</el-button>
          <el-button @click="$router.push('/')">回到首页</el-button>
        </template>
      </el-result>

      <template v-else-if="order">
        <section class="panel checkout">
          <div class="head">
            <div>
              <h2>确认支付</h2>
              <p class="muted">订单号 {{ order.orderNo }}</p>
            </div>
            <div class="countdown" :class="{ urgent: remaining <= 60 }">
              <span v-if="remaining > 0">剩余 {{ mmss }}</span>
              <span v-else>订单已超时</span>
            </div>
          </div>

          <div class="summary">
            <img v-if="order.item.cover" :src="order.item.cover" class="cover" :alt="order.item.title" />
            <div class="summary-body">
              <h3>{{ order.item.title }}</h3>
              <p class="muted">
                {{ DELIVERY_LABELS[order.deliveryMode] }} · {{ order.locationName || '地点待定' }}
              </p>
              <p class="muted" v-if="order.remark">备注：{{ order.remark }}</p>
            </div>
            <div class="amount">¥{{ order.amount.toFixed(2) }}</div>
          </div>

          <div class="pay-methods">
            <h4>支付方式</h4>
            <el-radio-group v-model="channel">
              <el-radio value="wechat">微信支付（模拟）</el-radio>
              <el-radio value="alipay">支付宝（模拟）</el-radio>
            </el-radio-group>
            <p class="muted">
              资金通道为模拟网关，不会产生真实扣款；验签与幂等逻辑按真实实现。
            </p>
          </div>

          <div class="actions">
            <el-button type="primary" size="large" :loading="paying" :disabled="remaining <= 0" @click="pay">
              确认支付 ¥{{ order.amount.toFixed(2) }}
            </el-button>
            <el-button size="large" :disabled="paying" @click="cancel">取消订单</el-button>
          </div>

          <p v-if="remaining <= 0" class="timeout-tip">
            订单已超过 15 分钟支付窗口，将自动关闭并释放商品。
          </p>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import AppHeader from '../components/AppHeader.vue';
import { DELIVERY_LABELS, cancelOrder, getOrder, mockPayCallback, payOrder } from '../api/order.js';

const route = useRoute();
const router = useRouter();

const order = ref(null);
const loading = ref(true);
const error = ref('');
const paying = ref(false);
const channel = ref('wechat');
const remaining = ref(0);
let timer = null;

const mmss = computed(() => {
  const total = Math.max(0, remaining.value);
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
});

function startCountdown(deadline) {
  const end = new Date(String(deadline).replace(' ', 'T')).getTime();
  const tick = () => {
    remaining.value = Math.max(0, Math.floor((end - Date.now()) / 1000));
    if (remaining.value <= 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
  tick();
  timer = setInterval(tick, 1000);
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await getOrder(route.params.id);
    order.value = data;
    if (data.status !== 'unpaid') {
      router.replace(`/orders/${data.id}`);
      return;
    }
    startCountdown(data.payDeadline);
  } catch (e) {
    error.value = e?.message || '订单不存在';
  } finally {
    loading.value = false;
  }
}

async function pay() {
  paying.value = true;
  try {
    const payData = await payOrder(order.value.id, channel.value);
    // 模拟网关回调（真实环境由网关服务端发起）
    await mockPayCallback({
      outTradeNo: order.value.orderNo,
      tradeNo: payData.payTradeNo,
      amount: order.value.amount,
      sign: 'mock-sign'
    });
    ElMessage.success('支付成功，等待卖家确认');
    router.replace(`/orders/${order.value.id}`);
  } catch (e) {
    ElMessage.error(e?.message || '支付失败');
  } finally {
    paying.value = false;
  }
}

async function cancel() {
  try {
    await ElMessageBox.confirm('取消后订单关闭，商品会释放给其他人。', '取消订单', {
      confirmButtonText: '取消订单',
      cancelButtonText: '再想想',
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    await cancelOrder(order.value.id, '买家在收银台取消');
    ElMessage.success('订单已关闭');
    router.replace('/');
  } catch (e) {
    ElMessage.error(e?.message || '取消失败');
  }
}

onMounted(load);
onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.checkout {
  max-width: 720px;
  margin: 0 auto;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}

.head h2 {
  font-size: 18px;
}

.countdown {
  font-family: Consolas, monospace;
  font-size: 16px;
  color: var(--lq-primary-dark);
  background: var(--lq-primary-soft);
  border-radius: 8px;
  padding: 6px 12px;
}

.countdown.urgent {
  color: #fff;
  background: var(--lq-danger);
}

.summary {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--lq-line);
  border-radius: 12px;
  margin-bottom: 18px;
}

.cover {
  width: 72px;
  height: 72px;
  object-fit: cover;
  border-radius: 8px;
}

.summary-body {
  flex: 1;
}

.summary-body h3 {
  font-size: 15px;
  margin-bottom: 4px;
}

.amount {
  font-size: 20px;
  font-weight: 700;
  color: var(--lq-danger);
}

.pay-methods {
  border: 1px solid var(--lq-line);
  border-radius: 12px;
  padding: 14px;
  margin-bottom: 18px;
}

.pay-methods h4 {
  font-size: 13px;
  margin-bottom: 10px;
  color: var(--lq-ink-2);
}

.actions {
  display: flex;
  gap: 10px;
}

.muted {
  color: var(--lq-ink-2);
  font-size: 12.5px;
}

.timeout-tip {
  margin-top: 12px;
  color: var(--lq-danger);
  font-size: 12.5px;
}
</style>
