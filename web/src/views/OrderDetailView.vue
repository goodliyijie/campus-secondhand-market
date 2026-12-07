<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <div class="back-row">
        <el-button text @click="$router.push('/')">← 回到首页</el-button>
      </div>

      <section v-if="loading" class="panel">
        <el-skeleton :rows="5" animated />
      </section>

      <el-result v-else-if="error" icon="error" title="订单加载失败" :sub-title="error">
        <template #extra>
          <el-button type="primary" @click="load">重试</el-button>
        </template>
      </el-result>

      <template v-else-if="order">
        <section class="panel">
          <div class="head">
            <div>
              <h2>订单 {{ order.orderNo }}</h2>
              <p class="muted">{{ isBuyer ? '我是买家' : '我是卖家' }} · 创建于 {{ formatTime(order.createdAt) }}</p>
            </div>
            <el-tag :type="statusType" size="large">{{ ORDER_STATUS_LABELS[order.status] }}</el-tag>
          </div>

          <el-steps :active="stepIndex" finish-status="success" align-center class="steps">
            <el-step title="待支付" :description="fmt(order.payDeadline)" />
            <el-step title="已支付" :description="fmt(order.paidAt)" />
            <el-step title="交割" :description="fmt(order.deliveredAt)" />
            <el-step title="完成" :description="fmt(order.completedAt)" />
          </el-steps>

          <!-- 交割码 -->
          <div v-if="order.tradeCode" class="code-box">
            <p class="code-label">
              {{ order.status === 'completed' ? '交割码（已使用）' : order.deliveryMode === 'pickup' ? '取件码' : '交割码（出示给卖家）' }}
            </p>
            <div class="code">{{ order.tradeCode }}</div>
            <p class="code-tip" v-if="order.deliveryMode === 'pickup' && order.status === 'delivered'">
              商品已投递至 {{ order.locationName }}，请在 48 小时内到点自取
            </p>
          </div>

          <div v-else-if="order.status === 'confirmed' && order.deliveryMode === 'pickup'" class="hint-box">
            等待卖家投递，投递后你会看到 6 位取件码
          </div>

          <div class="divider"></div>

          <div class="row">
            <img v-if="order.item.cover" :src="order.item.cover" class="cover" :alt="order.item.title" />
            <div class="row-body">
              <router-link :to="`/items/${order.item.id}`" class="item-title">{{ order.item.title }}</router-link>
              <p class="muted">{{ DELIVERY_LABELS[order.deliveryMode] }} · {{ order.locationName || '地点待定' }}</p>
              <p class="muted" v-if="order.remark">备注：{{ order.remark }}</p>
            </div>
            <div class="amount">¥{{ order.amount.toFixed(2) }}</div>
          </div>

          <div class="divider"></div>

          <div class="parties">
            <div class="party">
              <span class="label">卖家</span>
              <span>{{ order.seller.nickname }}</span>
              <span class="muted">{{ order.seller.studentNo }} · 信用 {{ order.seller.creditScore }}</span>
            </div>
            <div class="party">
              <span class="label">买家</span>
              <span>{{ order.buyer.nickname }}</span>
              <span class="muted">{{ order.buyer.studentNo }} · 信用 {{ order.buyer.creditScore }}</span>
            </div>
          </div>

          <div v-if="order.refundReason" class="refund">
            退款原因：{{ REFUND_REASON_LABELS[order.refundReason] || order.refundReason }}
            <span v-if="order.cancelReason">（{{ order.cancelReason }}）</span>
          </div>

          <div class="actions">
            <el-button v-if="order.canPay" type="primary" @click="$router.push(`/pay/${order.id}`)">去支付</el-button>
            <el-button v-if="canConfirm" type="primary" :loading="acting" @click="onConfirm">确认接单</el-button>
            <el-button v-if="canDeliver" type="primary" :loading="acting" @click="deliverVisible = true">我已投递</el-button>
            <el-button v-if="canComplete" type="primary" :loading="acting" @click="openComplete">{{ completeLabel }}</el-button>
            <el-button v-if="order.canReview" type="primary" @click="reviewVisible = true">评价卖家</el-button>
            <el-tag v-else-if="order.reviewed" type="success" effect="plain" style="align-self: center">已评价</el-tag>
            <el-button v-if="order.canCancel" @click="cancel">取消订单</el-button>
            <el-button @click="$router.push('/')">继续逛</el-button>
          </div>
        </section>

        <section class="panel">
          <div class="panel-title">
            <h2>流程说明</h2>
          </div>
          <ul class="next-list">
            <li v-if="order.status === 'unpaid'">请在 15 分钟内完成支付，超时订单自动关闭。</li>
            <li v-if="order.status === 'paid'">等待卖家确认接单（24 小时内），确认后系统生成交割码。</li>
            <li v-if="order.status === 'confirmed' && order.deliveryMode === 'pickup'">卖家把商品投到自提点并拍照留证，之后你凭码自取。</li>
            <li v-if="order.status === 'confirmed' && order.deliveryMode === 'meet'">按约定时段地点见面，卖家输入你出示的交割码完成。</li>
            <li v-if="order.status === 'delivered'">请在 48 小时内取件，超时订单自动退款、商品退回在售。</li>
            <li v-if="order.status === 'completed'">交易完成，7 天内可评价卖家（F7 实现）。</li>
            <li v-if="order.status === 'refunded'">订单已退款，商品已释放回在售。</li>
          </ul>
        </section>
      </template>
    </main>

    <!-- 投递弹窗 -->
    <el-dialog v-model="deliverVisible" title="确认投递" width="460px">
      <p class="dialog-sub">请把商品放到 <strong>{{ order?.locationName }}</strong> 后拍照留证，买家凭码自取。</p>
      <el-form label-width="72px">
        <el-form-item label="照片 URL" required :error="deliverError">
          <el-input v-model="deliverPhoto" placeholder="/uploads/xxx.jpg" />
        </el-form-item>
      </el-form>
      <p class="muted">当前版本用图片 URL 占位，第 15 周接入上传接口。</p>
      <template #footer>
        <el-button @click="deliverVisible = false">取消</el-button>
        <el-button type="primary" :loading="acting" @click="onDeliver">确认投递</el-button>
      </template>
    </el-dialog>

    <!-- 核销弹窗 -->
    <el-dialog v-model="completeVisible" title="核销交割码" width="420px">
      <p class="dialog-sub">
        {{ isBuyer ? '请输入卖家告知的 6 位取件码' : '请输入买家出示的 6 位交割码' }}
      </p>
      <el-input
        v-model="codeInput"
        maxlength="6"
        placeholder="6 位数字"
        style="font-size: 20px; letter-spacing: 6px; text-align: center"
        @keyup.enter="onComplete"
      />
      <p v-if="completeError" class="error">{{ completeError }}</p>
      <template #footer>
        <el-button @click="completeVisible = false">取消</el-button>
        <el-button type="primary" :loading="acting" @click="onComplete">确认核销</el-button>
      </template>
    </el-dialog>

    <ReviewDialog v-model="reviewVisible" :order-id="order?.id" @submitted="load" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import AppHeader from '../components/AppHeader.vue';
import ReviewDialog from '../components/ReviewDialog.vue';
import {
  DELIVERY_LABELS,
  ORDER_STATUS_LABELS,
  REFUND_REASON_LABELS,
  cancelOrder,
  completeOrder,
  confirmOrder,
  deliverOrder,
  getOrder
} from '../api/order.js';
import { useAuthStore } from '../stores/auth.js';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const order = ref(null);
const loading = ref(true);
const error = ref('');
const acting = ref(false);

const deliverVisible = ref(false);
const deliverPhoto = ref('');
const deliverError = ref('');

const reviewVisible = ref(false);
const completeVisible = ref(false);
const codeInput = ref('');
const completeError = ref('');

const isBuyer = computed(() => order.value?.buyerId === auth.user?.id);
const isSeller = computed(() => order.value?.sellerId === auth.user?.id);

const canConfirm = computed(() => isSeller.value && order.value?.status === 'paid');
const canDeliver = computed(
  () => isSeller.value && order.value?.status === 'confirmed' && order.value?.deliveryMode === 'pickup'
);
const canComplete = computed(() => {
  if (!order.value) return false;
  if (order.value.deliveryMode === 'pickup') {
    return isBuyer.value && order.value.status === 'delivered';
  }
  return isSeller.value && order.value.status === 'confirmed';
});
const completeLabel = computed(() => (isBuyer.value ? '输入取件码' : '核销交割码'));

const stepIndex = computed(() => {
  const map = { unpaid: 0, paid: 1, confirmed: 2, delivered: 2, completed: 3 };
  return map[order.value?.status] ?? 0;
});

const statusType = computed(() => {
  const map = {
    unpaid: 'warning',
    paid: 'primary',
    confirmed: 'primary',
    delivered: 'success',
    completed: 'success',
    refunded: 'info',
    cancelled: 'info'
  };
  return map[order.value?.status] || 'info';
});

function fmt(value) {
  return value ? formatTime(value) : '';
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
    order.value = await getOrder(route.params.id);
  } catch (e) {
    error.value = e?.message || '订单不存在';
  } finally {
    loading.value = false;
  }
}

async function onConfirm() {
  acting.value = true;
  try {
    await confirmOrder(order.value.id);
    ElMessage.success('已确认接单，交割码已生成');
    await load();
  } catch (e) {
    ElMessage.error(e?.message || '确认失败');
  } finally {
    acting.value = false;
  }
}

async function onDeliver() {
  const photo = deliverPhoto.value.trim();
  if (!photo) {
    deliverError.value = '请填写照片 URL';
    return;
  }
  acting.value = true;
  try {
    await deliverOrder(order.value.id, { photoUrl: photo });
    ElMessage.success('已标记投递，买家可凭码取件');
    deliverVisible.value = false;
    deliverPhoto.value = '';
    await load();
  } catch (e) {
    deliverError.value = e?.message || '投递失败';
  } finally {
    acting.value = false;
  }
}

function openComplete() {
  codeInput.value = '';
  completeError.value = '';
  completeVisible.value = true;
}

async function onComplete() {
  const code = codeInput.value.trim();
  if (!/^\d{6}$/.test(code)) {
    completeError.value = '请输入 6 位数字';
    return;
  }
  acting.value = true;
  try {
    await completeOrder(order.value.id, code);
    ElMessage.success('交割完成');
    completeVisible.value = false;
    await load();
  } catch (e) {
    completeError.value = e?.message || '核销失败';
  } finally {
    acting.value = false;
  }
}

async function cancel() {
  try {
    await ElMessageBox.confirm('取消后商品会释放回在售，已支付的金额将模拟退款。', '取消订单', {
      confirmButtonText: '取消订单',
      cancelButtonText: '再想想',
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    await cancelOrder(order.value.id, '买家取消');
    ElMessage.success('订单已取消');
    load();
  } catch (e) {
    ElMessage.error(e?.message || '取消失败');
  }
}

onMounted(load);
</script>

<style scoped>
.back-row {
  margin-bottom: 10px;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}

.head h2 {
  font-size: 17px;
}

.steps {
  margin: 8px 0 4px;
}

.code-box {
  margin: 18px 0 4px;
  padding: 18px;
  border: 1px dashed var(--lq-primary);
  border-radius: 12px;
  background: var(--lq-primary-soft);
  text-align: center;
}

.code-label {
  color: var(--lq-ink-2);
  font-size: 13px;
  margin-bottom: 6px;
}

.code {
  font-family: Consolas, monospace;
  font-size: 34px;
  letter-spacing: 10px;
  font-weight: 700;
  color: var(--lq-primary-dark);
}

.code-tip {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--lq-ink-2);
}

.hint-box {
  margin: 18px 0 4px;
  padding: 12px;
  border-radius: 10px;
  background: #faf9f5;
  border: 1px solid var(--lq-line);
  color: var(--lq-ink-2);
  font-size: 13px;
}

.divider {
  height: 1px;
  background: var(--lq-line);
  margin: 18px 0;
}

.row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.cover {
  width: 72px;
  height: 72px;
  object-fit: cover;
  border-radius: 8px;
}

.row-body {
  flex: 1;
}

.item-title {
  font-size: 15px;
  font-weight: 600;
}

.amount {
  font-size: 20px;
  font-weight: 700;
  color: var(--lq-danger);
}

.parties {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.party {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px;
  background: #faf9f5;
  border-radius: 10px;
}

.party .label {
  font-size: 12px;
  color: var(--lq-ink-2);
}

.refund {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fdf3f1;
  color: var(--lq-danger);
  font-size: 13px;
}

.actions {
  display: flex;
  gap: 10px;
  margin-top: 18px;
  flex-wrap: wrap;
}

.next-list {
  margin: 0;
  padding-left: 18px;
  color: var(--lq-ink-2);
  font-size: 13px;
  line-height: 2;
}

.muted {
  color: var(--lq-ink-2);
  font-size: 12.5px;
}

.dialog-sub {
  color: var(--lq-ink-2);
  font-size: 13px;
  margin-bottom: 12px;
}

.error {
  color: var(--lq-danger);
  font-size: 12.5px;
  margin-top: 8px;
}
</style>
