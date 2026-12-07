<template>
  <el-dialog v-model="visible" title="预约交割" width="520px" @closed="reset">
    <p class="dialog-sub">
      {{ item.title }} · <strong>¥{{ item.price.toFixed(2) }}</strong>
    </p>

    <el-form label-width="88px">
      <el-form-item label="交割方式" required>
        <el-radio-group v-model="form.deliveryMode" @change="onModeChange">
          <el-radio v-if="supportsPickup" value="pickup" :disabled="item.isBulky">自提点交付</el-radio>
          <el-radio v-if="supportsMeet" value="meet">当面交付</el-radio>
        </el-radio-group>
        <div v-if="!supportsPickup && !supportsMeet" class="tip warn">
          该商品未声明可用的交割方式，请联系卖家
        </div>
        <div v-else-if="item.isBulky" class="tip warn">大件商品不支持自提点，只能当面交付</div>
      </el-form-item>

      <el-form-item :label="form.deliveryMode === 'pickup' ? '自提点' : '面交地点'" required>
        <el-select v-model="form.locationId" placeholder="请选择" style="width: 100%" :loading="loadingLocations">
          <el-option
            v-for="loc in locationOptions"
            :key="loc.id"
            :label="loc.openHours ? `${loc.name}（${loc.openHours}）` : loc.name"
            :value="loc.id"
          />
        </el-select>
        <div class="tip">
          {{ form.deliveryMode === 'pickup'
            ? '卖家投递后你会收到 6 位取件码，48 小时内到点自取'
            : '双方按所选时段到约定地点见面，卖家输入交割码完成' }}
        </div>
      </el-form-item>

      <el-form-item v-if="form.deliveryMode === 'meet'" label="面交时段">
        <el-select v-model="form.meetSlot" placeholder="卖家声明的可面交时段" style="width: 100%">
          <el-option
            v-for="slot in item.meetSlots"
            :key="slot"
            :label="MEET_SLOT_LABELS[slot] || slot"
            :value="slot"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="备注">
        <el-input
          v-model="form.remark"
          type="textarea"
          :rows="2"
          maxlength="200"
          show-word-limit
          placeholder="例如：周六下午来取"
        />
      </el-form-item>
    </el-form>

    <div class="notice">
      提交后请在 <strong>15 分钟</strong> 内完成支付，否则订单自动关闭、商品释放给其他人。
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">提交并去支付</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { listLocations } from '../api/item.js';
import { MEET_SLOT_LABELS, createOrder } from '../api/order.js';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  item: { type: Object, required: true }
});
const emit = defineEmits(['update:modelValue', 'created']);

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
});

const supportsPickup = computed(() => (props.item.deliveryMode || []).includes('pickup'));
const supportsMeet = computed(() => (props.item.deliveryMode || []).includes('meet'));

const form = ref({ deliveryMode: '', locationId: null, meetSlot: '', remark: '' });
const locations = ref({ pickup: [], meet: [] });
const loadingLocations = ref(false);
const submitting = ref(false);

const locationOptions = computed(() => locations.value[form.value.deliveryMode] || []);

async function loadLocations() {
  loadingLocations.value = true;
  try {
    const [pickup, meet] = await Promise.all([listLocations('pickup'), listLocations('meet')]);
    locations.value = { pickup: pickup.list || [], meet: meet.list || [] };
  } catch (e) {
    ElMessage.error(e?.message || '地点加载失败');
  } finally {
    loadingLocations.value = false;
  }
}

function reset() {
  const defaultMode = supportsPickup.value && !props.item.isBulky ? 'pickup' : supportsMeet.value ? 'meet' : '';
  form.value = { deliveryMode: defaultMode, locationId: null, meetSlot: '', remark: '' };
}

function onModeChange() {
  form.value.locationId = null;
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      reset();
      loadLocations();
    }
  }
);

async function submit() {
  if (!form.value.deliveryMode) {
    ElMessage.warning('请选择交割方式');
    return;
  }
  if (!form.value.locationId) {
    ElMessage.warning('请选择地点');
    return;
  }

  submitting.value = true;
  try {
    // 面交时段合并进备注：trade_order 的 meet_time_* 是 DATETIME，这里只做演示占位
    const remark = [
      form.value.meetSlot ? `面交时段：${MEET_SLOT_LABELS[form.value.meetSlot] || form.value.meetSlot}` : '',
      form.value.remark
    ]
      .filter(Boolean)
      .join('；')
      .slice(0, 200);

    const data = await createOrder({
      itemId: props.item.id,
      deliveryMode: form.value.deliveryMode,
      locationId: form.value.locationId,
      remark
    });
    visible.value = false;
    emit('created', data);
  } catch (e) {
    ElMessage.error(e?.message || '预约失败');
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.dialog-sub {
  color: var(--lq-ink-2);
  font-size: 13px;
  margin-bottom: 14px;
}

.tip {
  color: var(--lq-ink-2);
  font-size: 12px;
  line-height: 1.6;
  margin-top: 4px;
}

.tip.warn {
  color: var(--lq-danger);
}

.notice {
  background: #faf9f5;
  border: 1px dashed var(--lq-line);
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 12.5px;
  color: var(--lq-ink-2);
}
</style>
