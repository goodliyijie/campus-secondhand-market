<template>
  <article class="item-card" @click="$router.push(`/items/${item.id}`)">
    <div class="thumb">
      <img v-if="item.cover" :src="item.cover" :alt="item.title" />
      <div v-else class="thumb-empty">暂无图片</div>
      <span v-if="item.status !== 'on_sale'" class="status-mask">{{ STATUS_LABELS[item.status] || item.status }}</span>
    </div>

    <div class="body">
      <h3 class="title">{{ item.title }}</h3>
      <div class="price-row">
        <strong>¥{{ formatPrice(item.price) }}</strong>
        <span v-if="item.originalPrice" class="origin">¥{{ formatPrice(item.originalPrice) }}</span>
        <span v-if="item.saleType === 'giveaway'" class="giveaway">赠送</span>
      </div>
      <div class="meta">
        <span>{{ item.building }}</span>
        <span v-if="item.seller">信用 {{ item.seller.creditScore }}</span>
      </div>
      <div class="badges">
        <el-tag v-if="item.isBulky" size="small" type="warning" effect="plain">大件</el-tag>
        <el-tag v-if="hasPickup" size="small" effect="plain">自提</el-tag>
        <el-tag v-if="hasMeet" size="small" type="success" effect="plain">面交</el-tag>
        <el-tag
          v-for="tag in displayTags"
          :key="tag.id || tag"
          size="small"
          type="info"
          effect="plain"
        >{{ tag.name || tag }}</el-tag>
      </div>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue';
import { STATUS_LABELS } from '../api/item.js';

const props = defineProps({
  item: { type: Object, required: true }
});

const hasPickup = computed(() => (props.item.deliveryMode || []).includes('pickup'));
const hasMeet = computed(() => (props.item.deliveryMode || []).includes('meet'));
// 卡片最多展示 2 个标签（文档 5.5 信息层级）
const displayTags = computed(() => (props.item.tags || []).slice(0, 2));

function formatPrice(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}
</script>

<style scoped>
.item-card {
  background: var(--lq-surface);
  border: 1px solid var(--lq-line);
  border-radius: var(--lq-radius);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
  display: flex;
  flex-direction: column;
}

.item-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 22px rgba(29, 43, 38, 0.08);
}

.thumb {
  position: relative;
  aspect-ratio: 4 / 3;
  background: #eef0ec;
  overflow: hidden;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.thumb-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #9aa39e;
  font-size: 13px;
}

.status-mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(29, 43, 38, 0.55);
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 1px;
}

.body {
  padding: 12px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--lq-ink);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 39px;
}

.price-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.price-row strong {
  color: var(--lq-danger);
  font-size: 17px;
}

.origin {
  color: #9aa39e;
  font-size: 12px;
  text-decoration: line-through;
}

.giveaway {
  color: var(--lq-accent);
  font-size: 12px;
  font-weight: 600;
}

.meta {
  display: flex;
  justify-content: space-between;
  color: var(--lq-ink-2);
  font-size: 12px;
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}
</style>
