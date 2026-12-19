<!-- [AI-GENERATED] 卖家“管理商品”入口及 isOwner 判断由 AI 生成。 -->
<template>
  <div class="app-shell">
    <AppHeader />

    <main class="app-main">
      <div class="back-row">
        <el-button text @click="$router.back()">← 返回</el-button>
      </div>

      <section v-if="loading" class="panel">
        <el-skeleton :rows="6" animated />
      </section>

      <el-result v-else-if="error" icon="error" title="商品加载失败" :sub-title="error">
        <template #extra>
          <el-button type="primary" @click="load">重试</el-button>
          <el-button @click="$router.push('/')">回到首页</el-button>
        </template>
      </el-result>

      <template v-else-if="item">
        <section class="panel detail">
          <div class="gallery">
            <div class="main-image">
              <img v-if="activeImage" :src="activeImage" :alt="item.title" />
              <div v-else class="no-image">暂无图片</div>
            </div>
            <div v-if="item.images.length > 1" class="thumbs">
              <button
                v-for="(img, idx) in item.images"
                :key="img + idx"
                class="thumb"
                :class="{ active: activeImage === img }"
                @click="activeImage = img"
              >
                <img :src="img" :alt="`图 ${idx + 1}`" />
              </button>
            </div>
          </div>

          <div class="info">
            <h1 class="title">{{ item.title }}</h1>

            <div class="price-row">
              <strong>¥{{ item.price.toFixed(2) }}</strong>
              <span v-if="item.originalPrice" class="origin">原价 ¥{{ item.originalPrice.toFixed(2) }}</span>
              <el-tag v-if="item.saleType !== 'normal'" size="small" type="warning" effect="plain">
                {{ SALE_TYPE_LABELS[item.saleType] }}
              </el-tag>
            </div>

            <div class="meta-row">
              <span>{{ CONDITION_LABELS[item.conditionLevel] }}</span>
              <span>·</span>
              <span>{{ item.building }}</span>
              <span>·</span>
              <span>浏览 {{ item.viewCount }}</span>
              <span>·</span>
              <span>{{ item.categoryName }}</span>
            </div>

            <div class="tag-row">
              <el-tag v-for="tag in item.tags" :key="tag.id" size="small" effect="plain">{{ tag.name }}</el-tag>
              <el-tag v-if="item.isBulky" size="small" type="warning" effect="plain">大件·需搬运</el-tag>
            </div>

            <el-divider />

            <div class="seller">
              <div class="avatar">{{ (item.seller.nickname || '?').slice(0, 1) }}</div>
              <div class="seller-info">
                <div class="seller-name">
                  {{ item.seller.nickname }}
                  <span class="student-no">{{ item.seller.studentNo }}</span>
                </div>
                <div class="seller-meta">
                  信用 {{ item.seller.creditScore }} · 口碑 {{ item.seller.rating.toFixed(2) }}
                  （{{ item.seller.ratingCount }} 条）· 成交 {{ item.seller.completedOrders }} 单
                  <span v-if="item.seller.inactiveDays !== null"> · {{ activeLabel }}</span>
                </div>
              </div>
            </div>

            <div class="delivery">
              <div class="delivery-title">交割方式</div>
              <div class="delivery-body">
                <el-tag v-if="item.deliveryMode.includes('pickup')" effect="plain">自提点（卖家投递，凭码自取）</el-tag>
                <el-tag v-if="item.deliveryMode.includes('meet')" type="success" effect="plain">
                  当面交付（{{ slotLabel }}）
                </el-tag>
              </div>
            </div>

            <div class="actions">
              <el-button
                type="primary"
                size="large"
                :disabled="!item.canBook"
                @click="onBook"
              >{{ item.canBook ? '预约交割' : item.blockReason }}</el-button>
              <!-- [AI-GENERATED] 卖家管理商品入口 -->
              <el-button v-if="isOwner" size="large" @click="$router.push('/me/items')">管理商品</el-button>
              <el-button size="large" @click="onFavorite">收藏（F4 实现）</el-button>
            </div>
            <p v-if="item.canBook" class="hint">下单后 15 分钟内完成支付，商品会为你保留</p>
            <p class="report-hint">
              <el-button text size="small" type="danger" @click="reportVisible = true">举报该商品</el-button>
            </p>
          </div>
        </section>

        <section class="panel">
          <div class="panel-title">
            <h2>商品描述</h2>
          </div>
          <p class="description">{{ item.description || '卖家没有填写描述' }}</p>
        </section>

        <section class="panel">
          <div class="panel-title">
            <h2>卖家评价</h2>
            <span>{{ item.seller.rating.toFixed(2) }} 分 · {{ item.seller.ratingCount }} 条</span>
          </div>

          <el-empty v-if="!reviews.length" description="还没有评价" :image-size="80" />

          <div v-else class="review-list">
            <div v-for="review in reviews" :key="review.id" class="review-item">
              <div class="review-head">
                <el-rate :model-value="review.rating" disabled size="small" />
                <span class="muted">{{ formatTime(review.createdAt) }}</span>
              </div>
              <p class="review-content" v-if="review.content">{{ review.content }}</p>
              <div class="review-tags">
                <el-tag v-for="tag in review.tags" :key="tag" size="small" type="info" effect="plain">{{ tag }}</el-tag>
              </div>
              <p class="muted">— {{ review.reviewer.nickname }}</p>
            </div>
          </div>
        </section>
      </template>
    </main>

    <BookingDialog v-if="item" v-model="bookVisible" :item="item" @created="onCreated" />

    <ReportDialog
      v-if="item"
      v-model="reportVisible"
      target-type="item"
      :target-id="item.id"
      :target-title="item.title"
      @submitted="onReported"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AppHeader from '../components/AppHeader.vue';
import BookingDialog from '../components/BookingDialog.vue';
import ReportDialog from '../components/ReportDialog.vue';
import { CONDITION_LABELS, SALE_TYPE_LABELS, getItem } from '../api/item.js';
import { listUserReviews } from '../api/review.js';
// [AI-GENERATED] 用于判断当前用户是否为商品卖家
import { useAuthStore } from '../stores/auth.js';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const item = ref(null);
const loading = ref(true);
const error = ref('');
const activeImage = ref('');
const bookVisible = ref(false);
const reviews = ref([]);
const reportVisible = ref(false);

const SLOT_LABELS = {
  weekday_pm: '工作日晚上',
  weekend_day: '周末白天',
  weekend_pm: '周末晚上'
};

const slotLabel = computed(() =>
  (item.value?.meetSlots || []).map((slot) => SLOT_LABELS[slot] || slot).join(' / ') || '时段待定'
);

const activeLabel = computed(() => {
  const days = item.value?.seller?.inactiveDays;
  if (days === null || days === undefined) return '';
  return days === 0 ? '今天活跃' : `${days} 天前活跃`;
});

// [AI-GENERATED] 卖家本人判断
const isOwner = computed(() => !!item.value && item.value.sellerId === auth.user?.id);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const data = await getItem(route.params.id);
    item.value = data;
    activeImage.value = data.images?.[0] || '';

    try {
      const reviewData = await listUserReviews(data.sellerId, { pageSize: 3 });
      reviews.value = reviewData.list || [];
    } catch {
      reviews.value = [];
    }
  } catch (e) {
    error.value = e?.message || '商品不存在或已删除';
  } finally {
    loading.value = false;
  }
}

function formatTime(value) {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())}`;
}

function onBook() {
  bookVisible.value = true;
}

function onReported() {
  ElMessage.success('举报已提交，审核员会尽快处理');
}

function onCreated(data) {
  router.push(`/pay/${data.orderId}`);
}

function onFavorite() {
  ElMessage.info('收藏在 F4 后续实现');
}

onMounted(load);
</script>

<style scoped>
.back-row {
  margin-bottom: 10px;
}

.detail {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 28px;
}

@media (max-width: 900px) {
  .detail {
    grid-template-columns: 1fr;
  }
}

.gallery {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.main-image {
  aspect-ratio: 4 / 3;
  background: #eef0ec;
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.main-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.no-image {
  color: #9aa39e;
  font-size: 14px;
}

.thumbs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.thumb {
  width: 64px;
  height: 64px;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  background: none;
}

.thumb.active {
  border-color: var(--lq-primary);
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.info {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.title {
  font-size: 20px;
  line-height: 1.4;
  font-weight: 700;
}

.price-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.price-row strong {
  color: var(--lq-danger);
  font-size: 26px;
}

.origin {
  color: #9aa39e;
  font-size: 13px;
  text-decoration: line-through;
}

.meta-row {
  display: flex;
  gap: 8px;
  color: var(--lq-ink-2);
  font-size: 13px;
  flex-wrap: wrap;
}

.tag-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.seller {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: #faf9f5;
  border-radius: 10px;
}

.avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: var(--lq-primary-soft);
  color: var(--lq-primary-dark);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}

.seller-name {
  font-weight: 600;
  font-size: 14px;
}

.student-no {
  color: var(--lq-ink-2);
  font-weight: 400;
  font-size: 12px;
  margin-left: 6px;
}

.seller-meta {
  color: var(--lq-ink-2);
  font-size: 12px;
  margin-top: 2px;
}

.delivery-title {
  font-size: 13px;
  color: var(--lq-ink-2);
  margin-bottom: 6px;
}

.delivery-body {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.actions {
  display: flex;
  gap: 10px;
  margin-top: 8px;
}

.hint {
  color: var(--lq-ink-2);
  font-size: 12px;
}

.report-hint {
  margin-top: 4px;
}

.description {
  white-space: pre-wrap;
  line-height: 1.8;
  color: var(--lq-ink);
}
</style>
