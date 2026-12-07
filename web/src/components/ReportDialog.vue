<template>
  <el-dialog v-model="visible" title="举报" width="460px" @closed="reset">
    <p class="dialog-sub">
      举报对象：<strong>{{ targetTitle }}</strong>
    </p>

    <el-form label-width="72px">
      <el-form-item label="原因" required>
        <div class="reason-list">
          <label
            v-for="reason in REPORT_REASONS"
            :key="reason.value"
            class="reason-item"
            :class="{ active: form.reasonType === reason.value }"
          >
            <input v-model="form.reasonType" type="radio" :value="reason.value" />
            <div>
              <div class="reason-label">{{ reason.label }}</div>
              <div class="reason-hint">{{ reason.hint }}</div>
            </div>
          </label>
        </div>
      </el-form-item>

      <el-form-item label="说明">
        <el-input
          v-model="form.description"
          type="textarea"
          :rows="3"
          maxlength="300"
          show-word-limit
          placeholder="补充具体情况，便于审核员判断"
        />
      </el-form-item>

      <el-form-item label="截图">
        <el-input v-model="form.evidence" placeholder="图片 URL（选填）" />
      </el-form-item>

      <p v-if="error" class="error">{{ error }}</p>
    </el-form>

    <p class="notice">恶意举报会被记录；同一对象 24 小时内只能举报一次。</p>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">提交举报</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { REPORT_REASONS, createReport } from '../api/report.js';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  targetType: { type: String, default: 'item' },
  targetId: { type: [Number, String], default: null },
  targetTitle: { type: String, default: '' }
});
const emit = defineEmits(['update:modelValue', 'submitted']);

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
});

const form = ref({ reasonType: '', description: '', evidence: '' });
const submitting = ref(false);
const error = ref('');

function reset() {
  form.value = { reasonType: '', description: '', evidence: '' };
  error.value = '';
}

async function submit() {
  if (!form.value.reasonType) {
    error.value = '请选择举报原因';
    return;
  }
  submitting.value = true;
  error.value = '';
  try {
    await createReport({
      targetType: props.targetType,
      targetId: props.targetId,
      reasonType: form.value.reasonType,
      description: form.value.description,
      evidence: form.value.evidence
    });
    ElMessage.success('举报已提交，审核员会尽快处理');
    visible.value = false;
    emit('submitted');
  } catch (e) {
    error.value = e?.message || '提交失败';
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.dialog-sub {
  color: var(--lq-ink-2);
  font-size: 13px;
  margin-bottom: 12px;
}

.reason-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  width: 100%;
}

.reason-item {
  display: flex;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--lq-line);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.reason-item.active {
  border-color: var(--lq-primary);
  background: var(--lq-primary-soft);
}

.reason-item input {
  margin-top: 3px;
}

.reason-label {
  font-size: 13px;
  font-weight: 600;
}

.reason-hint {
  font-size: 11.5px;
  color: var(--lq-ink-2);
}

.notice {
  color: var(--lq-ink-2);
  font-size: 12px;
  margin-top: 8px;
}

.error {
  color: var(--lq-danger);
  font-size: 12.5px;
}
</style>
