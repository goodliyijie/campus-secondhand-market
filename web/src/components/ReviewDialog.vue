<template>
  <el-dialog v-model="visible" title="评价卖家" width="480px" @closed="reset">
    <p class="dialog-sub">交易已完成，你的评价会计入卖家口碑分（贝叶斯平滑）。</p>

    <div class="rating-row">
      <span class="label">本次交易</span>
      <el-rate v-model="form.rating" :max="5" show-score score-template="{value} 星" />
    </div>

    <div class="tag-block">
      <span class="label">印象标签</span>
      <div class="tags">
        <el-check-tag
          v-for="tag in tags"
          :key="tag.id"
          :checked="form.tagIds.includes(tag.id)"
          :disabled="form.tagIds.length >= 3 && !form.tagIds.includes(tag.id)"
          @change="toggleTag(tag.id)"
        >{{ tag.name }}</el-check-tag>
      </div>
      <p class="tip">最多 3 个，已选 {{ form.tagIds.length }} 个</p>
    </div>

    <el-input
      v-model="form.content"
      type="textarea"
      :rows="3"
      maxlength="200"
      show-word-limit
      placeholder="补充描述：成色是否一致、沟通是否顺畅、守时情况等"
    />
    <p v-if="error" class="error">{{ error }}</p>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">提交评价</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { listTags } from '../api/item.js';
import { createReview } from '../api/review.js';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  orderId: { type: [Number, String], default: null }
});
const emit = defineEmits(['update:modelValue', 'submitted']);

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
});

const tags = ref([]);
const submitting = ref(false);
const error = ref('');
const form = ref({ rating: 5, tagIds: [], content: '' });

function toggleTag(id) {
  const index = form.value.tagIds.indexOf(id);
  if (index >= 0) form.value.tagIds.splice(index, 1);
  else if (form.value.tagIds.length < 3) form.value.tagIds.push(id);
}

function reset() {
  form.value = { rating: 5, tagIds: [], content: '' };
  error.value = '';
}

async function loadTags() {
  try {
    const data = await listTags('review');
    tags.value = data.list || [];
  } catch {
    // 标签加载失败不阻断评价
  }
}

async function submit() {
  if (!form.value.rating) {
    error.value = '请选择评分';
    return;
  }
  submitting.value = true;
  error.value = '';
  try {
    await createReview(props.orderId, {
      rating: form.value.rating,
      tagIds: form.value.tagIds,
      content: form.value.content
    });
    ElMessage.success('评价已提交');
    visible.value = false;
    emit('submitted');
  } catch (e) {
    error.value = e?.message || '评价失败';
  } finally {
    submitting.value = false;
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      reset();
      loadTags();
    }
  }
);

onMounted(loadTags);
</script>

<style scoped>
.dialog-sub {
  color: var(--lq-ink-2);
  font-size: 13px;
  margin-bottom: 14px;
}

.rating-row {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
}

.label {
  color: var(--lq-ink-2);
  font-size: 13px;
  min-width: 60px;
}

.tags {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag-block {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 14px;
}

.tag-block .label {
  padding-top: 4px;
}

.tip {
  color: var(--lq-ink-2);
  font-size: 12px;
  margin-top: 6px;
}

.error {
  color: var(--lq-danger);
  font-size: 12.5px;
  margin-top: 8px;
}
</style>
